import { describe, expect, it, vi } from 'vitest';
import { parseDeckText, tryEnrichWithScryfall } from '../src/parser.js';

describe('parseDeckText', () => {
  it('parses Moxfield/Archidekt text format, skips basic lands and sideboard, and marks Commander', () => {
    const deckText = `
Commander:
1 Yuriko, the Tiger's Shadow (CMM) 410 *F* *CMDR*

Creatures:
1 Ornithopter
1 Baleful Strix [Draw]

Spells:
1 Sol Ring
1 Cyclonic Rift
12 Island
10 Swamp

Sideboard:
1 Negate
`;
    const cards = parseDeckText(deckText);
    const names = cards.map((c) => c.name);
    expect(names).toContain("Yuriko, the Tiger's Shadow");
    expect(names).toContain('Ornithopter');
    expect(names).toContain('Sol Ring');
    expect(names).not.toContain('Island');
    expect(names).not.toContain('Swamp');
    expect(names).not.toContain('Negate');

    const yuriko = cards.find((c) => c.name === "Yuriko, the Tiger's Shadow");
    expect(yuriko?.explicitCmdr).toBe(true);
    expect(yuriko?.cat).toBe('creature');
  });

  it('parses CSV deck exports', () => {
    const csv = [
      'Quantity,Name,Type,Section',
      '1,"Krenko, Mob Boss",Legendary Creature,Commander',
      '1,Dockside Extortionist,Creature,Mainboard',
      '1,Sol Ring,Artifact,Mainboard',
      '20,Mountain,Basic Land,Mainboard',
      '1,Chaos Warp,Instant,Sideboard',
    ].join('\n');

    const cards = parseDeckText(csv);
    expect(cards.map((c) => c.name)).toEqual([
      'Krenko, Mob Boss',
      'Dockside Extortionist',
      'Sol Ring',
    ]);
    expect(cards[0].explicitCmdr).toBe(true);
  });

  it('prefers the server API cache endpoint during enrichment', async () => {
    const cards = parseDeckText('1 Sol Ring\n1 Birds of Paradise');
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        cards: [
          {
            name: 'Sol Ring',
            type_line: 'Artifact',
            mana_cost: '{1}',
            color_identity: [],
            image_uris: { art_crop: 'https://img/sol-art.jpg', normal: 'https://img/sol.jpg' },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const result = await tryEnrichWithScryfall(cards, {
      apiEndpoint: '/api/cards/collection',
      fetchImpl: mockFetch,
    });

    expect(result.source).toBe('api');
    expect(result.enrichedCount).toBe(1);
    const sol = result.cards.find((c) => c.name === 'Sol Ring');
    expect(sol?.manaCost).toBe('{1}');
    expect(sol?.artUrl).toBe('https://img/sol-art.jpg');
  });
});
