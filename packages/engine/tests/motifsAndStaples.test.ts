import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EVENT_REGISTRY,
  STAPLE_SIGNATURE_EVENTS,
  THEME_MOTIF_EVENTS,
  buildSpellEvent,
  classifyCard,
  deriveCardThemeTags,
  loadPresetDeckState,
  type SpellCard,
} from '../src/index.js';

function toSpellCard(
  name: string,
  scryfallOverride?: Parameters<typeof classifyCard>[2],
): SpellCard {
  const c = classifyCard(name, null, scryfallOverride ?? null);
  return {
    id: `sp_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name: c.name,
    cat: c.cat,
    colors: c.colors,
    types: c.types,
    artUrl: c.artUrl,
    imageUrl: c.imageUrl ?? null,
    manaCost: c.manaCost ?? null,
    cmc: c.cmc ?? null,
    oracleText: c.oracleText ?? null,
    flavorText: c.flavorText ?? null,
    keywords: c.keywords,
    timesCast: 0,
    wing: c.wing,
    functionTags: c.functionTags,
    themeTags: c.themeTags,
  };
}

describe('Dynamic Thematic / Flavor Motif Tagging (#24)', () => {
  it('registers at least 8 distinct thematic motif event templates in the registry', () => {
    expect(THEME_MOTIF_EVENTS.length).toBeGreaterThanOrEqual(8);
    const ids = new Set(DEFAULT_EVENT_REGISTRY.map((d) => d.id));
    for (const def of THEME_MOTIF_EVENTS) {
      expect(ids.has(def.id)).toBe(true);
    }
    expect(THEME_MOTIF_EVENTS.some((d) => d.id === 'theme_feast')).toBe(true);
  });

  it('classifies custom cards deterministically both with Scryfall metadata and offline name-only fallback', () => {
    // Offline name-only fallback (not in CARD_DB)
    const offlineFeast = classifyCard('Feast of Blood');
    expect(offlineFeast.themeTags).toContain('feast');
    expect(offlineFeast.themeTags).toContain('blood_ritual');

    const offlinePie = classifyCard('Bake into a Pie');
    expect(offlinePie.themeTags).toContain('feast');

    const offlineWedding = classifyCard('Wedding Ring');
    expect(offlineWedding.themeTags).toContain('diplomacy_vow');

    // Live Scryfall metadata preserves flavorText, oracleText, keywords, and themeTags
    const enriched = classifyCard('Many Partings', null, {
      name: 'Many Partings',
      type_line: 'Sorcery',
      mana_cost: '{G}',
      cmc: 1,
      color_identity: ['G'],
      oracle_text: 'Search your library for a basic land card... Create a Food token.',
      flavor_text: 'There is nothing like a second breakfast before a long journey.',
      keywords: ['Food'],
    });
    expect(enriched.flavorText).toContain('second breakfast');
    expect(enriched.themeTags).toContain('feast');
  });

  it('modulates theme_feast prose by color identity (gothic Black vs harvest Green/White) and respects Tier 4 priority', () => {
    const state = loadPresetDeckState('krenko')!;
    state.eventHistory = {};

    const feastOfBlood = toSpellCard('Feast of Blood', {
      name: 'Feast of Blood',
      type_line: 'Sorcery',
      mana_cost: '{1}{B}',
      color_identity: ['B'],
      oracle_text: 'Cast this spell only if you control two or more Vampires. Destroy target creature. You gain 4 life.',
    });
    const gothicEv = buildSpellEvent(state, feastOfBlood, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(gothicEv.id).toBe('theme_feast');
    expect(gothicEv.wing).toBe('great_hall');
    expect(gothicEv.body).toMatch(/velvet|crimson|gothic|tapers/i);

    const harvestFeast = toSpellCard('Banquet Guests', {
      name: 'Banquet Guests',
      type_line: 'Sorcery',
      mana_cost: '{G}{W}',
      color_identity: ['G', 'W'],
      oracle_text: 'Create two Food tokens.',
    });
    const harvestEv = buildSpellEvent(state, harvestFeast, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(harvestEv.id).toBe('theme_feast');
    expect(harvestEv.body).toMatch(/harvest|pies|second breakfast/i);

    // Signature staples (Tier 5) always take priority over theme motifs (Tier 4)
    const solRing = toSpellCard('Sol Ring');
    const solRingEv = buildSpellEvent(state, solRing, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(solRingEv.id).toBe('sig_sol_ring_custody');

    // Equipment like Sword of Feast and Famine is excluded from feast motif
    expect(
      deriveCardThemeTags({
        name: 'Sword of Feast and Famine',
        cat: 'artifact',
        types: 'Artifact — Equipment',
      }),
    ).not.toContain('feast');
  });
});

describe('25+ Bespoke Funny Commander Staple Spell Events (#4)', () => {
  it('registers 25+ new bespoke staple events including all candidate staples from Issue #4', () => {
    expect(STAPLE_SIGNATURE_EVENTS.length).toBeGreaterThanOrEqual(25);

    const state = loadPresetDeckState('krenko')!;
    state.commander.permTraits = ['reckless', 'greedy', 'chaotic'];
    state.commander.baseStats = { power: 6, toughness: 6 };

    const requiredCandidates: Array<[string, string]> = [
      ['Necropotence', 'sig_necropotence'],
      ['Panharmonicon', 'sig_panharmonicon'],
      ['The One Ring', 'sig_the_one_ring'],
      ['Bitterblossom', 'sig_bitterblossom'],
      ['Ghostly Prison', 'sig_ghostly_prison_propaganda'],
      ['Propaganda', 'sig_ghostly_prison_propaganda'],
      ["Jeska's Will", 'sig_jeskas_will'],
      ['Vandalblast', 'sig_vandalblast'],
      ['Farewell', 'sig_farewell'],
    ];

    for (const [cardName, expectedId] of requiredCandidates) {
      state.eventHistory = {};
      const sp = toSpellCard(cardName);
      const ev = buildSpellEvent(state, sp, DEFAULT_EVENT_REGISTRY, () => 0);
      expect(ev.id).toBe(expectedId);
      expect(ev.m1).toBeDefined();
      expect(ev.choices.length).toBeGreaterThanOrEqual(3);
      expect(ev.choices.some((c) => Boolean(c.special))).toBe(true);
      expect(ev.choices[0].run().length).toBeGreaterThan(10);
    }

    // Exercise every single staple event definition cleanly
    for (const def of STAPLE_SIGNATURE_EVENTS) {
      const sampleName = def.spellNames![0];
      const sp = toSpellCard(sampleName);
      const ev = def.build({ state, spell: sp });
      expect(ev.m1).toBeDefined();
      expect(ev.choices.length).toBeGreaterThanOrEqual(3);
      expect(ev.choices[0].run().length).toBeGreaterThan(10);
    }
  });
});
