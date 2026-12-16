import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CardPrinting,
  ChronicleEntry,
  ClassifiedCard,
  SavedDeck,
  ScryfallCardData,
} from '@commanders-court/engine';

export interface SavedCampaignSummary {
  id: string;
  deckName: string;
  commanderName: string;
  turn: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedCampaign extends SavedCampaignSummary {
  state: unknown;
}

export interface SharedChronicle {
  id: string;
  deckName: string;
  commanderName: string;
  turns: number;
  entries: ChronicleEntry[];
  createdAt: string;
}

export type CardImageVersion = 'art_crop' | 'normal';

export interface CachedCardImage {
  contentType: string;
  data: Uint8Array;
}

const CARD_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const IMAGE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export class CourtDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS card_cache (
        name_key TEXT PRIMARY KEY,
        card_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS card_printings_cache (
        name_key TEXT PRIMARY KEY,
        printings_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS image_cache (
        cache_key TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        data BLOB NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS campaigns (
        id TEXT PRIMARY KEY,
        deck_name TEXT NOT NULL,
        commander_name TEXT NOT NULL,
        turn INTEGER NOT NULL,
        state_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chronicles (
        id TEXT PRIMARY KEY,
        deck_name TEXT NOT NULL,
        commander_name TEXT NOT NULL,
        turns INTEGER NOT NULL,
        entries_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS decks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        commander_name TEXT NOT NULL,
        deck_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  getCachedCards(keys: string[]): Map<string, ScryfallCardData> {
    const result = new Map<string, ScryfallCardData>();
    if (keys.length === 0) return result;
    const cutoff = Date.now() - CARD_CACHE_TTL_MS;
    const stmt = this.db.prepare(
      'SELECT card_json, updated_at FROM card_cache WHERE name_key = ?',
    );
    for (const rawKey of keys) {
      const key = rawKey.trim().toLowerCase();
      if (!key) continue;
      const row = stmt.get(key) as { card_json: string; updated_at: number } | undefined;
      if (row && row.updated_at >= cutoff) {
        try {
          result.set(key, JSON.parse(row.card_json) as ScryfallCardData);
        } catch {
          // Ignore corrupted cache rows
        }
      }
    }
    return result;
  }

  upsertCachedCards(cards: ScryfallCardData[], options: { indexByName?: boolean } = {}): void {
    if (cards.length === 0) return;
    const indexByName = options.indexByName ?? true;
    const now = Date.now();
    const stmt = this.db.prepare(
      'INSERT INTO card_cache (name_key, card_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(name_key) DO UPDATE SET card_json = excluded.card_json, updated_at = excluded.updated_at',
    );
    for (const card of cards) {
      if (!card?.name) continue;
      const serialized = JSON.stringify(card);
      const fullKey = card.name.toLowerCase();
      if (indexByName) {
        stmt.run(fullKey, serialized, now);
        if (card.name.includes(' // ')) {
          const frontKey = card.name.split(' // ')[0].trim().toLowerCase();
          stmt.run(frontKey, serialized, now);
        }
      }
      if (card.id) {
        stmt.run(`id:${card.id.toLowerCase()}`, serialized, now);
      }
      if (card.set && card.collector_number) {
        stmt.run(
          `print:${card.set.toLowerCase()}:${card.collector_number.toLowerCase()}`,
          serialized,
          now,
        );
      }
      if (card.set) {
        stmt.run(`nameset:${fullKey}|${card.set.toLowerCase()}`, serialized, now);
      }
    }
  }

  getCachedPrintings(name: string): CardPrinting[] | null {
    const key = name.trim().toLowerCase();
    if (!key) return null;
    const cutoff = Date.now() - CARD_CACHE_TTL_MS;
    const row = this.db
      .prepare('SELECT printings_json, updated_at FROM card_printings_cache WHERE name_key = ?')
      .get(key) as { printings_json: string; updated_at: number } | undefined;
    if (!row || row.updated_at < cutoff) return null;
    try {
      const parsed = JSON.parse(row.printings_json);
      return Array.isArray(parsed) ? (parsed as CardPrinting[]) : null;
    } catch {
      return null;
    }
  }

  upsertCachedPrintings(name: string, printings: CardPrinting[]): void {
    const key = name.trim().toLowerCase();
    if (!key) return;
    this.db
      .prepare(
        `INSERT INTO card_printings_cache (name_key, printings_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(name_key) DO UPDATE SET
           printings_json = excluded.printings_json,
           updated_at = excluded.updated_at`,
      )
      .run(key, JSON.stringify(printings), Date.now());
  }

  getCachedImage(nameOrKey: string, version: CardImageVersion): CachedCardImage | null {
    const clean = nameOrKey.trim().toLowerCase();
    if (!clean) return null;
    const key = `${version}:${clean}`;
    const cutoff = Date.now() - IMAGE_CACHE_TTL_MS;
    const row = this.db
      .prepare('SELECT content_type, data, updated_at FROM image_cache WHERE cache_key = ?')
      .get(key) as { content_type: string; data: Uint8Array; updated_at: number } | undefined;
    if (!row || row.updated_at < cutoff) return null;
    const bytes = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
    if (bytes.byteLength === 0) return null;
    return { contentType: row.content_type, data: bytes };
  }

  upsertCachedImage(
    nameOrKey: string,
    version: CardImageVersion,
    contentType: string,
    data: Uint8Array,
  ): void {
    const clean = nameOrKey.trim().toLowerCase();
    if (!clean || data.byteLength === 0) return;
    const key = `${version}:${clean}`;
    this.db
      .prepare(
        `INSERT INTO image_cache (cache_key, content_type, data, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           content_type = excluded.content_type,
           data = excluded.data,
           updated_at = excluded.updated_at`,
      )
      .run(key, contentType, data, Date.now());
  }

  listCampaigns(limit = 30): SavedCampaignSummary[] {
    const stmt = this.db.prepare(
      'SELECT id, deck_name, commander_name, turn, created_at, updated_at FROM campaigns ORDER BY updated_at DESC LIMIT ?',
    );
    const rows = stmt.all(limit) as Array<{
      id: string;
      deck_name: string;
      commander_name: string;
      turn: number;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      deckName: r.deck_name,
      commanderName: r.commander_name,
      turn: r.turn,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  saveCampaign(input: {
    id: string;
    deckName: string;
    commanderName: string;
    turn: number;
    state: unknown;
  }): SavedCampaignSummary {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT created_at FROM campaigns WHERE id = ?')
      .get(input.id) as { created_at: string } | undefined;
    const createdAt = existing?.created_at ?? now;

    this.db
      .prepare(
        `INSERT INTO campaigns (id, deck_name, commander_name, turn, state_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           deck_name = excluded.deck_name,
           commander_name = excluded.commander_name,
           turn = excluded.turn,
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        input.id,
        input.deckName,
        input.commanderName,
        input.turn,
        JSON.stringify(input.state),
        createdAt,
        now,
      );

    return {
      id: input.id,
      deckName: input.deckName,
      commanderName: input.commanderName,
      turn: input.turn,
      createdAt,
      updatedAt: now,
    };
  }

  getCampaign(id: string): SavedCampaign | null {
    const row = this.db
      .prepare(
        'SELECT id, deck_name, commander_name, turn, state_json, created_at, updated_at FROM campaigns WHERE id = ?',
      )
      .get(id) as
      | {
          id: string;
          deck_name: string;
          commander_name: string;
          turn: number;
          state_json: string;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      deckName: row.deck_name,
      commanderName: row.commander_name,
      turn: row.turn,
      state: JSON.parse(row.state_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  deleteCampaign(id: string): boolean {
    const res = this.db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  saveChronicle(input: {
    id: string;
    deckName: string;
    commanderName: string;
    turns: number;
    entries: ChronicleEntry[];
  }): SharedChronicle {
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO chronicles (id, deck_name, commander_name, turns, entries_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        input.id,
        input.deckName,
        input.commanderName,
        input.turns,
        JSON.stringify(input.entries),
        createdAt,
      );
    return { ...input, createdAt };
  }

  getChronicle(id: string): SharedChronicle | null {
    const row = this.db
      .prepare(
        'SELECT id, deck_name, commander_name, turns, entries_json, created_at FROM chronicles WHERE id = ?',
      )
      .get(id) as
      | {
          id: string;
          deck_name: string;
          commander_name: string;
          turns: number;
          entries_json: string;
          created_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      deckName: row.deck_name,
      commanderName: row.commander_name,
      turns: row.turns,
      entries: JSON.parse(row.entries_json) as ChronicleEntry[],
      createdAt: row.created_at,
    };
  }

  listDecks(limit = 50): SavedDeck[] {
    const stmt = this.db.prepare(
      'SELECT id, name, commander_name, deck_json, created_at, updated_at FROM decks ORDER BY updated_at DESC LIMIT ?',
    );
    const rows = stmt.all(limit) as Array<{
      id: string;
      name: string;
      commander_name: string;
      deck_json: string;
      created_at: string;
      updated_at: string;
    }>;
    const result: SavedDeck[] = [];
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.deck_json) as {
          commander: ClassifiedCard;
          creatures: ClassifiedCard[];
          spells: ClassifiedCard[];
        };
        if (!parsed?.commander?.name) continue;
        result.push({
          id: r.id,
          name: r.name,
          commander: parsed.commander,
          creatures: Array.isArray(parsed.creatures) ? parsed.creatures : [],
          spells: Array.isArray(parsed.spells) ? parsed.spells : [],
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        });
      } catch {
        // Ignore malformed deck rows
      }
    }
    return result;
  }

  saveDeck(input: {
    id: string;
    name: string;
    commander: ClassifiedCard;
    creatures: ClassifiedCard[];
    spells: ClassifiedCard[];
  }): SavedDeck {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT created_at FROM decks WHERE id = ?')
      .get(input.id) as { created_at: string } | undefined;
    const createdAt = existing?.created_at ?? now;
    const payload = JSON.stringify({
      commander: input.commander,
      creatures: input.creatures,
      spells: input.spells,
    });

    this.db
      .prepare(
        `INSERT INTO decks (id, name, commander_name, deck_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           commander_name = excluded.commander_name,
           deck_json = excluded.deck_json,
           updated_at = excluded.updated_at`,
      )
      .run(input.id, input.name, input.commander.name, payload, createdAt, now);

    return {
      id: input.id,
      name: input.name,
      commander: input.commander,
      creatures: input.creatures,
      spells: input.spells,
      createdAt,
      updatedAt: now,
    };
  }

  getDeck(id: string): SavedDeck | null {
    const row = this.db
      .prepare(
        'SELECT id, name, commander_name, deck_json, created_at, updated_at FROM decks WHERE id = ?',
      )
      .get(id) as
      | {
          id: string;
          name: string;
          commander_name: string;
          deck_json: string;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.deck_json) as {
        commander: ClassifiedCard;
        creatures: ClassifiedCard[];
        spells: ClassifiedCard[];
      };
      return {
        id: row.id,
        name: row.name,
        commander: parsed.commander,
        creatures: Array.isArray(parsed.creatures) ? parsed.creatures : [],
        spells: Array.isArray(parsed.spells) ? parsed.spells : [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch {
      return null;
    }
  }

  deleteDeck(id: string): boolean {
    const res = this.db.prepare('DELETE FROM decks WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  getStats(): {
    cachedCards: number;
    savedCampaigns: number;
    sharedChronicles: number;
    savedDecks: number;
  } {
    const count = (table: 'card_cache' | 'campaigns' | 'chronicles' | 'decks'): number => {
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number };
      return Number(row?.cnt ?? 0);
    };
    return {
      cachedCards: count('card_cache'),
      savedCampaigns: count('campaigns'),
      sharedChronicles: count('chronicles'),
      savedDecks: count('decks'),
    };
  }

  close(): void {
    this.db.close();
  }
}
