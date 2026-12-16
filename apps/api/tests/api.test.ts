import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { CourtDatabase } from '../src/db.js';

describe('@commanders-court/api endpoints', () => {
  let db: CourtDatabase;

  afterEach(() => {
    db?.close();
  });

  it('serves /api/health with live database counts', async () => {
    db = new CourtDatabase(':memory:');
    const app = createApp({ db });
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.cachedCards).toBe(0);
  });

  it('caches Scryfall lookups in SQLite so repeat requests avoid upstream fetches', async () => {
    db = new CourtDatabase(':memory:');
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            name: 'Sol Ring',
            type_line: 'Artifact',
            mana_cost: '{1}',
            color_identity: [],
            image_uris: { art_crop: 'https://img/sol.jpg', normal: 'https://img/sol-full.jpg' },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const app = createApp({ db, fetchImpl: mockFetch });

    // First call hits upstream Scryfall and caches in SQLite
    const first = await app.request('/api/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: ['Sol Ring'] }),
    });
    expect(first.status).toBe(200);
    const firstJson = await first.json();
    expect(firstJson.fetchedCount).toBe(1);
    expect(firstJson.cachedCount).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second call is served entirely from SQLite cache
    const second = await app.request('/api/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: ['Sol Ring'] }),
    });
    expect(second.status).toBe(200);
    const secondJson = await second.json();
    expect(secondJson.cachedCount).toBe(1);
    expect(secondJson.fetchedCount).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('supports campaign save/list/load/delete and chronicle sharing', async () => {
    db = new CourtDatabase(':memory:');
    const app = createApp({ db });

    const createCamp = await app.request('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deckName: "Krenko's Goblin Workplace Violations",
        commanderName: 'Krenko, Mob Boss',
        turn: 4,
        state: { turn: 4, authority: 80 },
      }),
    });
    expect(createCamp.status).toBe(201);
    const { campaign } = await createCamp.json();

    const listCamp = await app.request('/api/campaigns');
    const { campaigns } = await listCamp.json();
    expect(campaigns).toHaveLength(1);
    expect(campaigns[0].id).toBe(campaign.id);

    const loadCamp = await app.request(`/api/campaigns/${campaign.id}`);
    expect(loadCamp.status).toBe(200);
    expect((await loadCamp.json()).campaign.state.authority).toBe(80);

    const delCamp = await app.request(`/api/campaigns/${campaign.id}`, { method: 'DELETE' });
    expect(delCamp.status).toBe(200);

    const createChron = await app.request('/api/chronicles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deckName: "Krenko's Goblin Workplace Violations",
        commanderName: 'Krenko, Mob Boss',
        turns: 5,
        entries: [{ turn: 1, text: 'Krenko ascended.', tone: 'good' }],
      }),
    });
    expect(createChron.status).toBe(201);
    const { chronicle } = await createChron.json();

    const fetchChron = await app.request(`/api/chronicles/${chronicle.id}`);
    expect(fetchChron.status).toBe(200);
    expect((await fetchChron.json()).chronicle.entries).toHaveLength(1);
  });

  it('proxies and caches card images via /api/cards/image using cached Scryfall URLs', async () => {
    db = new CourtDatabase(':memory:');
    db.upsertCachedCards([
      {
        name: 'Sol Ring',
        type_line: 'Artifact',
        mana_cost: '{1}',
        color_identity: [],
        image_uris: {
          art_crop: 'https://cards.scryfall.io/art_crop/sol-ring.jpg',
          normal: 'https://cards.scryfall.io/normal/sol-ring.jpg',
        },
      },
    ]);

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'image/jpeg' }),
      arrayBuffer: async () => fakeJpeg.buffer,
    }) as unknown as typeof fetch;

    const app = createApp({ db, fetchImpl: mockFetch });

    // Validation check
    const badReq = await app.request('/api/cards/image');
    expect(badReq.status).toBe(400);

    // First request fetches direct cached Scryfall CDN URL and stores in SQLite
    const first = await app.request('/api/cards/image?name=Sol%20Ring&version=art_crop');
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toBe('image/jpeg');
    expect(first.headers.get('x-card-image-cache')).toBe('MISS');
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(fakeJpeg);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe('https://cards.scryfall.io/art_crop/sol-ring.jpg');

    // Second request serves from SQLite image_cache without hitting upstream
    const second = await app.request('/api/cards/image?name=Sol%20Ring&version=art_crop');
    expect(second.status).toBe(200);
    expect(second.headers.get('x-card-image-cache')).toBe('HIT');
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(fakeJpeg);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Batch data-URI endpoint serves the same cached image over JSON fetch
    const batch = await app.request('/api/cards/images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: ['Sol Ring'], version: 'art_crop' }),
    });
    expect(batch.status).toBe(200);
    const batchJson = (await batch.json()) as { images: Record<string, string> };
    expect(batchJson.images['sol ring']).toBe(
      `data:image/jpeg;base64,${Buffer.from(fakeJpeg).toString('base64')}`,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('supports saving, listing, loading, updating, and deleting custom decks via /api/decks', async () => {
    db = new CourtDatabase(':memory:');
    const app = createApp({ db });

    const commander = {
      name: "Yuriko, the Tiger's Shadow",
      cat: 'creature' as const,
      colors: ['U' as const, 'B' as const],
      types: 'Legendary Creature — Human Ninja',
      cmdr: true,
      artUrl: null,
      stats: { power: 1, toughness: 3 },
      traits: ['scheming', 'cautious'],
    };
    const creatures = [
      {
        name: 'Baleful Strix',
        cat: 'creature' as const,
        colors: ['U' as const, 'B' as const],
        types: 'Artifact Creature — Bird',
        cmdr: false,
        artUrl: null,
        stats: { power: 1, toughness: 1 },
        traits: ['cautious'],
      },
    ];
    const spells = [
      {
        name: 'Sol Ring',
        cat: 'artifact' as const,
        colors: ['C' as const],
        types: 'Artifact',
        cmdr: false,
        artUrl: null,
        stats: null,
        traits: null,
      },
    ];

    const badRes = await app.request('/api/decks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', commander }),
    });
    expect(badRes.status).toBe(400);

    const createRes = await app.request('/api/decks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Yuriko Ninja Shenanigans',
        commander,
        creatures,
        spells,
      }),
    });
    expect(createRes.status).toBe(201);
    const { deck } = await createRes.json();
    expect(deck.id).toBeTruthy();
    expect(deck.name).toBe('Yuriko Ninja Shenanigans');
    expect(deck.creatures).toHaveLength(1);
    expect(deck.spells).toHaveLength(1);

    const listRes = await app.request('/api/decks');
    expect(listRes.status).toBe(200);
    const { decks } = await listRes.json();
    expect(decks).toHaveLength(1);
    expect(decks[0].id).toBe(deck.id);

    const getRes = await app.request(`/api/decks/${deck.id}`);
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).deck.commander.name).toBe("Yuriko, the Tiger's Shadow");

    const delRes = await app.request(`/api/decks/${deck.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);

    const missingRes = await app.request(`/api/decks/${deck.id}`);
    expect(missingRes.status).toBe(404);
  });

  it('fetches and caches card printings via /api/cards/printings and supports printing-aware /api/cards/collection', async () => {
    db = new CourtDatabase(':memory:');
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes('/cards/search')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'sol-cmm-976',
                name: 'Sol Ring',
                set: 'cmm',
                set_name: 'Commander Masters',
                collector_number: '976',
                released_at: '2023-08-04',
                artist: 'Mike Bierek',
                image_uris: {
                  art_crop: 'https://img/sol-cmm-art.jpg',
                  normal: 'https://img/sol-cmm-full.jpg',
                },
              },
              {
                id: 'sol-lea-270',
                name: 'Sol Ring',
                set: 'lea',
                set_name: 'Limited Edition Alpha',
                collector_number: '270',
                released_at: '1993-08-05',
                artist: 'Mark Tedin',
                image_uris: {
                  art_crop: 'https://img/sol-lea-art.jpg',
                  normal: 'https://img/sol-lea-full.jpg',
                },
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'sol-cmm-976',
              name: 'Sol Ring',
              set: 'cmm',
              set_name: 'Commander Masters',
              collector_number: '976',
              type_line: 'Artifact',
              mana_cost: '{1}',
              color_identity: [],
              image_uris: {
                art_crop: 'https://img/sol-cmm-art.jpg',
                normal: 'https://img/sol-cmm-full.jpg',
              },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const app = createApp({ db, fetchImpl: mockFetch });

    // 1. First printings lookup fetches from Scryfall and caches in SQLite
    const p1 = await app.request('/api/cards/printings?name=Sol%20Ring');
    expect(p1.status).toBe(200);
    const p1Json = await p1.json();
    expect(p1Json.cached).toBe(false);
    expect(p1Json.printings).toHaveLength(2);
    expect(p1Json.printings[0].set).toBe('cmm');
    expect(p1Json.printings[0].collectorNumber).toBe('976');

    // 2. Second lookup hits SQLite printings cache
    const p2 = await app.request('/api/cards/printings?name=Sol%20Ring');
    expect(p2.status).toBe(200);
    const p2Json = await p2.json();
    expect(p2Json.cached).toBe(true);
    expect(p2Json.printings).toHaveLength(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // 3. Printing-aware collection lookup caches by set+collectorNumber
    const col1 = await app.request('/api/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cards: [{ name: 'Sol Ring', set: 'cmm', collectorNumber: '976' }],
      }),
    });
    expect(col1.status).toBe(200);
    const col1Json = await col1.json();
    expect(col1Json.cards[0].set).toBe('cmm');
    expect(col1Json.cards[0].collector_number).toBe('976');
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // 4. Repeat lookup hits printing cache without calling Scryfall again
    const col2 = await app.request('/api/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cards: [{ name: 'Sol Ring', set: 'cmm', collectorNumber: '976' }],
      }),
    });
    expect(col2.status).toBe(200);
    const col2Json = await col2.json();
    expect(col2Json.cachedCount).toBe(1);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

