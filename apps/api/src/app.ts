import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { z } from 'zod';
import type { ScryfallCardData } from '@commanders-court/engine';
import { CourtDatabase, type CardImageVersion } from './db.js';
import { fetchScryfallCardImage, fetchScryfallCollection } from './scryfall.js';

export interface CreateAppOptions {
  db: CourtDatabase;
  webDistDir?: string | null;
  fetchImpl?: typeof fetch;
}

const cardCollectionSchema = z.object({
  names: z.array(z.string().min(1).max(200)).min(1).max(150),
});

const cardImageQuerySchema = z.object({
  name: z.string().trim().min(1).max(200),
  version: z.enum(['art_crop', 'normal']).default('art_crop'),
});

const cardImagesBatchSchema = z.object({
  names: z.array(z.string().trim().min(1).max(200)).min(1).max(40),
  version: z.enum(['art_crop', 'normal']).default('art_crop'),
});

const saveCampaignSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  deckName: z.string().min(1).max(200),
  commanderName: z.string().min(1).max(200),
  turn: z.number().int().min(1),
  state: z.record(z.unknown()),
});

const chronicleEntrySchema = z.object({
  turn: z.number().int().min(1),
  text: z.string().min(1),
  tone: z.enum(['neutral', 'good', 'warn', 'bad']),
});

const saveChronicleSchema = z.object({
  deckName: z.string().min(1).max(200),
  commanderName: z.string().min(1).max(200),
  turns: z.number().int().min(1),
  entries: z.array(chronicleEntrySchema).min(1).max(200),
});

const manaColorSchema = z.enum(['W', 'U', 'B', 'R', 'G', 'C']);

const castleWingSchema = z.enum([
  'throne_room',
  'great_hall',
  'library',
  'treasury',
  'armory',
  'stables',
  'sanctum',
  'grounds',
  'guest_wing',
  'maybe_castle',
  'dungeons',
  'crypts',
]);

const cardFunctionTagSchema = z.enum([
  'equipment',
  'vehicle',
  'mana_rock',
  'treasure',
  'ramp',
  'card_draw',
  'removal',
  'boardwipe',
  'counterspell',
  'tutor',
  'tokens',
  'reanimate',
  'tax_stax',
  'aura_curse',
  'saga',
  'sacrifice',
  'planeswalker',
  'utility_land',
]);

const classifiedCardSchema = z.object({
  name: z.string().trim().min(1).max(200),
  cat: z.enum(['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land']),
  colors: z.array(manaColorSchema).max(6),
  types: z.string().max(200),
  cmdr: z.boolean(),
  explicitCmdr: z.boolean().optional(),
  isSelectedCommander: z.boolean().optional(),
  artUrl: z.string().max(500).nullable(),
  imageUrl: z.string().max(500).nullable().optional(),
  manaCost: z.string().max(100).nullable().optional(),
  stats: z
    .object({
      power: z.number(),
      toughness: z.number(),
    })
    .nullable(),
  printedPower: z.string().max(20).nullable().optional(),
  printedToughness: z.string().max(20).nullable().optional(),
  traits: z.array(z.string().max(64)).nullable(),
  wing: castleWingSchema.optional(),
  functionTags: z.array(cardFunctionTagSchema).max(20).optional(),
});

const saveDeckSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(200),
  commander: classifiedCardSchema,
  creatures: z.array(classifiedCardSchema).max(150),
  spells: z.array(classifiedCardSchema).max(150),
});

export function createApp({ db, webDistDir = null, fetchImpl = globalThis.fetch }: CreateAppOptions) {
  const app = new Hono();
  const inFlightImages = new Map<string, Promise<{ contentType: string; data: Uint8Array } | null>>();

  app.get('/api/health', (c) => {
    const stats = db.getStats();
    return c.json({
      status: 'ok',
      service: 'commanders-court-api',
      version: '0.2.0',
      ...stats,
    });
  });

  app.post('/api/cards/collection', async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = cardCollectionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Invalid request body', details: parsed.error.flatten() }, 400);
    }

    const uniqueNames = [...new Set(parsed.data.names.map((n) => n.trim()).filter(Boolean))];
    const cachedMap = db.getCachedCards(uniqueNames);
    const missingNames = uniqueNames.filter((name) => !cachedMap.has(name.toLowerCase()));

    let fetchedCards: ScryfallCardData[] = [];
    if (missingNames.length > 0) {
      fetchedCards = await fetchScryfallCollection(missingNames, fetchImpl);
      db.upsertCachedCards(fetchedCards);
    }

    const deduped = new Map<string, ScryfallCardData>();
    for (const card of cachedMap.values()) deduped.set(card.name.toLowerCase(), card);
    for (const card of fetchedCards) deduped.set(card.name.toLowerCase(), card);

    return c.json({
      cards: [...deduped.values()],
      cachedCount: cachedMap.size,
      fetchedCount: fetchedCards.length,
    });
  });

  async function resolveCardImage(
    name: string,
    version: CardImageVersion,
  ): Promise<{ contentType: string; data: Uint8Array; cacheStatus: 'HIT' | 'MISS' } | null> {
    const cached = db.getCachedImage(name, version);
    if (cached) {
      return { contentType: cached.contentType, data: cached.data, cacheStatus: 'HIT' };
    }

    const dedupeKey = `${version}:${name.toLowerCase()}`;
    let pending = inFlightImages.get(dedupeKey);
    if (!pending) {
      const cachedCard = db.getCachedCards([name]).get(name.toLowerCase()) ?? null;
      pending = fetchScryfallCardImage(name, version, cachedCard, fetchImpl)
        .then((img) => {
          if (img) {
            db.upsertCachedImage(name, version, img.contentType, img.data);
          }
          return img;
        })
        .finally(() => {
          inFlightImages.delete(dedupeKey);
        });
      inFlightImages.set(dedupeKey, pending);
    }

    const image = await pending;
    if (!image) return null;
    return { contentType: image.contentType, data: image.data, cacheStatus: 'MISS' };
  }

  app.get('/api/cards/image', async (c) => {
    const parsed = cardImageQuerySchema.safeParse({
      name: c.req.query('name'),
      version: c.req.query('version') ?? 'art_crop',
    });
    if (!parsed.success) {
      return c.json({ error: 'Invalid image query parameters', details: parsed.error.flatten() }, 400);
    }

    const { name, version } = parsed.data;
    const image = await resolveCardImage(name, version as CardImageVersion);
    if (!image) {
      return c.json({ error: 'Card image unavailable' }, 404);
    }

    return new Response(new Uint8Array(image.data), {
      status: 200,
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control':
          image.cacheStatus === 'HIT' ? 'public, max-age=604800, immutable' : 'public, max-age=604800',
        'X-Card-Image-Cache': image.cacheStatus,
      },
    });
  });

  app.post('/api/cards/images', async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = cardImagesBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Invalid image batch payload', details: parsed.error.flatten() }, 400);
    }

    const { version } = parsed.data;
    const uniqueNames = [...new Set(parsed.data.names.map((n) => n.trim()).filter(Boolean))];
    const images: Record<string, string> = {};

    // Process with bounded concurrency (6) to keep cold-cache fetches fast and polite
    const concurrency = 6;
    for (let i = 0; i < uniqueNames.length; i += concurrency) {
      const slice = uniqueNames.slice(i, i + concurrency);
      await Promise.all(
        slice.map(async (name) => {
          const img = await resolveCardImage(name, version as CardImageVersion);
          if (img) {
            const b64 = Buffer.from(img.data).toString('base64');
            images[name.toLowerCase()] = `data:${img.contentType};base64,${b64}`;
          }
        }),
      );
    }

    return c.json({ images, version });
  });

  app.get('/api/campaigns', (c) => {
    return c.json({ campaigns: db.listCampaigns() });
  });

  app.post('/api/campaigns', async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = saveCampaignSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Invalid campaign payload', details: parsed.error.flatten() }, 400);
    }
    const id = parsed.data.id ?? crypto.randomUUID();
    const saved = db.saveCampaign({
      id,
      deckName: parsed.data.deckName,
      commanderName: parsed.data.commanderName,
      turn: parsed.data.turn,
      state: parsed.data.state,
    });
    return c.json({ campaign: saved }, 201);
  });

  app.get('/api/campaigns/:id', (c) => {
    const campaign = db.getCampaign(c.req.param('id'));
    if (!campaign) return c.json({ error: 'Campaign not found' }, 404);
    return c.json({ campaign });
  });

  app.delete('/api/campaigns/:id', (c) => {
    const deleted = db.deleteCampaign(c.req.param('id'));
    if (!deleted) return c.json({ error: 'Campaign not found' }, 404);
    return c.json({ deleted: true });
  });

  app.post('/api/chronicles', async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = saveChronicleSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Invalid chronicle payload', details: parsed.error.flatten() }, 400);
    }
    const id = crypto.randomBytes(6).toString('base64url');
    const chronicle = db.saveChronicle({
      id,
      deckName: parsed.data.deckName,
      commanderName: parsed.data.commanderName,
      turns: parsed.data.turns,
      entries: parsed.data.entries,
    });
    return c.json({ chronicle }, 201);
  });

  app.get('/api/chronicles/:id', (c) => {
    const chronicle = db.getChronicle(c.req.param('id'));
    if (!chronicle) return c.json({ error: 'Chronicle not found' }, 404);
    return c.json({ chronicle });
  });

  app.get('/api/decks', (c) => {
    return c.json({ decks: db.listDecks() });
  });

  app.post('/api/decks', async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = saveDeckSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: 'Invalid deck payload', details: parsed.error.flatten() }, 400);
    }
    const id = parsed.data.id ?? crypto.randomUUID();
    const deck = db.saveDeck({
      id,
      name: parsed.data.name,
      commander: parsed.data.commander,
      creatures: parsed.data.creatures,
      spells: parsed.data.spells,
    });
    return c.json({ deck }, 201);
  });

  app.get('/api/decks/:id', (c) => {
    const deck = db.getDeck(c.req.param('id'));
    if (!deck) return c.json({ error: 'Deck not found' }, 404);
    return c.json({ deck });
  });

  app.delete('/api/decks/:id', (c) => {
    const deleted = db.deleteDeck(c.req.param('id'));
    if (!deleted) return c.json({ error: 'Deck not found' }, 404);
    return c.json({ deleted: true });
  });

  // Serve compiled Vite web frontend in production when WEB_DIST_DIR exists
  if (webDistDir && fs.existsSync(path.join(webDistDir, 'index.html'))) {
    const relativeRoot = path.relative(process.cwd(), webDistDir) || '.';
    const serveIndex = (c: {
      header: (k: string, v: string) => void;
      html: (body: string) => Response | Promise<Response>;
    }) => {
      c.header('Cache-Control', 'no-store');
      const html = fs.readFileSync(path.join(webDistDir, 'index.html'), 'utf8');
      return c.html(html);
    };
    app.get('/', (c) => serveIndex(c));
    app.use('/assets/*', serveStatic({ root: relativeRoot }));
    app.use('/*', serveStatic({ root: relativeRoot }));
    app.get('*', (c) => serveIndex(c));
  }

  return app;
}
