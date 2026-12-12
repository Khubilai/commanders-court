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
});
