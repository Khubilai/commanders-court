import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  deserializeGameState,
  parseDeckText,
  serializeGameState,
  tryEnrichWithScryfall,
} from '../src/index.js';

describe('Card Printing / Set Parsing, Enrichment & Persistence (#15)', () => {
  it('preserves set code and collector number from Moxfield/Archidekt/Arena text decklists', () => {
    const deckText = `
Commander
1 Krenko, Mob Boss (CMM) 238 *F*

Creatures
1 Dockside Extortionist (2X2) 107

Spells
1 Sol Ring (CMM) 976
1 Rhystic Study (WOT) 25
1 Arcane Signet (SLD) 123★
1 Lightning Greaves (C21)
`;
    const parsed = parseDeckText(deckText);
    const byName = new Map(parsed.map((c) => [c.name, c]));

    expect(byName.get('Krenko, Mob Boss')?.set).toBe('cmm');
    expect(byName.get('Krenko, Mob Boss')?.collectorNumber).toBe('238');
    expect(byName.get('Krenko, Mob Boss')?.explicitCmdr).toBe(true);

    expect(byName.get('Sol Ring')?.set).toBe('cmm');
    expect(byName.get('Sol Ring')?.collectorNumber).toBe('976');

    expect(byName.get('Rhystic Study')?.set).toBe('wot');
    expect(byName.get('Rhystic Study')?.collectorNumber).toBe('25');

    expect(byName.get('Arcane Signet')?.set).toBe('sld');
    expect(byName.get('Arcane Signet')?.collectorNumber).toBe('123★');

    expect(byName.get('Lightning Greaves')?.set).toBe('c21');
    expect(byName.get('Lightning Greaves')?.collectorNumber).toBeUndefined();
  });

  it('preserves Set, Collector Number, and Scryfall ID columns from CSV decklists', () => {
    const csv = [
      'Name,Type,Section,Set,Collector Number,Scryfall ID',
      'Krenko, Mob Boss,Legendary Creature,Commander,CMM,238,11111111-1111-1111-1111-111111111111',
      'Sol Ring,Artifact,Mainboard,WOT,72,22222222-2222-2222-2222-222222222222',
    ].join('\n');
    // Quote Krenko name with comma properly for CSV
    const validCsv = csv.replace('Krenko, Mob Boss,', '"Krenko, Mob Boss",');
    const parsed = parseDeckText(validCsv);
    const krenko = parsed.find((c) => c.name === 'Krenko, Mob Boss')!;
    const ring = parsed.find((c) => c.name === 'Sol Ring')!;

    expect(krenko.set).toBe('cmm');
    expect(krenko.collectorNumber).toBe('238');
    expect(krenko.scryfallId).toBe('11111111-1111-1111-1111-111111111111');
    expect(ring.set).toBe('wot');
    expect(ring.collectorNumber).toBe('72');
    expect(ring.scryfallId).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('enriches exact requested printings and gracefully falls back to card name for invalid sets', async () => {
    const parsed = parseDeckText(
      `1 Sol Ring (CMM) 976\n1 Rhystic Study (FAKE) 9999`,
    );

    const calls: Array<{ identifiers: Array<Record<string, string>> }> = [];
    const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as {
        identifiers: Array<Record<string, string>>;
      };
      calls.push(body);

      // First batch: CMM 976 found, FAKE 9999 not found
      if (calls.length === 1) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'sol-cmm-976',
                name: 'Sol Ring',
                set: 'cmm',
                set_name: 'Commander Masters',
                collector_number: '976',
                artist: 'Mike Bierek',
                type_line: 'Artifact',
                mana_cost: '{1}',
                color_identity: [],
                image_uris: {
                  art_crop: 'https://img.test/sol-cmm-art.jpg',
                  normal: 'https://img.test/sol-cmm-full.jpg',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      // Second fallback batch by name: returns default Rhystic Study
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 'rhystic-pcy-45',
              name: 'Rhystic Study',
              set: 'pcy',
              set_name: 'Prophecy',
              collector_number: '45',
              artist: 'Terese Nielsen',
              type_line: 'Enchantment',
              mana_cost: '{2}{U}',
              color_identity: ['U'],
              image_uris: {
                art_crop: 'https://img.test/rhystic-pcy-art.jpg',
                normal: 'https://img.test/rhystic-pcy-full.jpg',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const result = await tryEnrichWithScryfall(parsed, { fetchImpl: mockFetch });
    expect(result.source).toBe('scryfall');
    expect(calls).toHaveLength(2);
    expect(calls[0].identifiers).toEqual([
      { set: 'cmm', collector_number: '976' },
      { set: 'fake', collector_number: '9999' },
    ]);
    expect(calls[1].identifiers).toEqual([{ name: 'Rhystic Study' }]);

    const sol = result.cards.find((c) => c.name === 'Sol Ring')!;
    const rhystic = result.cards.find((c) => c.name === 'Rhystic Study')!;
    expect(sol.artUrl).toBe('https://img.test/sol-cmm-art.jpg');
    expect(sol.set).toBe('cmm');
    expect(sol.collectorNumber).toBe('976');
    expect(rhystic.artUrl).toBe('https://img.test/rhystic-pcy-art.jpg');
    expect(rhystic.set).toBe('pcy');
  });

  it('persists selected printings across campaign serialize/deserialize round trips', () => {
    const parsed = parseDeckText(`
Commander
1 Krenko, Mob Boss (CMM) 238
Creatures
1 Goblin Matron (MH1) 129
Spells
1 Sol Ring (WOT) 72
`);
    const cmdr = parsed.find((c) => c.name === 'Krenko, Mob Boss')!;
    cmdr.artUrl = 'https://img.test/krenko-cmm.jpg';
    cmdr.imageUrl = 'https://img.test/krenko-cmm-full.jpg';
    cmdr.scryfallId = 'krenko-cmm-id';
    cmdr.setName = 'Commander Masters';
    cmdr.artist = 'Karl Kopinski';

    const state = createInitialState(
      'Printings Persistence Test',
      cmdr,
      parsed.filter((c) => c.name === 'Goblin Matron'),
      parsed.filter((c) => c.name === 'Sol Ring'),
    );
    const saved = serializeGameState(state);
    const loaded = deserializeGameState(saved);
    expect(loaded).not.toBeNull();
    expect(loaded!.state.commander.set).toBe('cmm');
    expect(loaded!.state.commander.collectorNumber).toBe('238');
    expect(loaded!.state.commander.scryfallId).toBe('krenko-cmm-id');
    expect(loaded!.state.commander.artUrl).toBe('https://img.test/krenko-cmm.jpg');
    expect(loaded!.state.spells[0].set).toBe('wot');
    expect(loaded!.state.spells[0].collectorNumber).toBe('72');
  });
});
