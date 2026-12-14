import { describe, expect, it } from 'vitest';
import {
  ARMORY_WING_EVENTS,
  DEFAULT_EVENT_REGISTRY,
  GROUNDS_WING_EVENTS,
  GUEST_WING_EVENTS,
  LIBRARY_WING_EVENTS,
  MAYBE_CASTLE_WING_EVENTS,
  SANCTUM_WING_EVENTS,
  STABLES_WING_EVENTS,
  TREASURY_WING_EVENTS,
  WING_PACK_EVENTS,
  buildSpellEvent,
  classifyCard,
  collectBonusChoices,
  createInitialState,
  directNextEvent,
  injectBonusChoice,
  loadPresetDeckState,
  type EventChoice,
  type ManaColor,
  type SpellCard,
} from '../src/index.js';

function makeSpellFromName(
  name: string,
  sectionHint: string | null = null,
  scryfallOverride?: Parameters<typeof classifyCard>[2],
): SpellCard {
  const c = classifyCard(name, sectionHint, scryfallOverride ?? null);
  return {
    id: `test_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name: c.name,
    cat: c.cat,
    colors: c.colors,
    types: c.types,
    artUrl: c.artUrl,
    imageUrl: c.imageUrl ?? null,
    manaCost: c.manaCost ?? null,
    timesCast: 0,
    wing: c.wing,
    functionTags: c.functionTags,
  };
}

describe('Castle Wing × MTG Function Event Pack (#21)', () => {
  it('registers at least 25 unique Wing × Function templates across all Castle wings', () => {
    expect(WING_PACK_EVENTS.length).toBeGreaterThanOrEqual(25);
    expect(ARMORY_WING_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(TREASURY_WING_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(STABLES_WING_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(LIBRARY_WING_EVENTS.length).toBeGreaterThanOrEqual(8);
    expect(SANCTUM_WING_EVENTS.length).toBeGreaterThanOrEqual(4);
    expect(GROUNDS_WING_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(GUEST_WING_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(MAYBE_CASTLE_WING_EVENTS.length).toBeGreaterThanOrEqual(2);

    const allIds = DEFAULT_EVENT_REGISTRY.map((d) => d.id);
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('routes non-signature cards accurately to their Wing × Function templates', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    state.eventHistory = {};

    // Armory Equipment
    const sword = makeSpellFromName('Sword of Feast and Famine', null, {
      name: 'Sword of Feast and Famine',
      type_line: 'Artifact — Equipment',
      oracle_text: 'Equipped creature gets +2/+2 and has protection from black and from green. Equip {2}',
      color_identity: [],
    });
    const swordEv = buildSpellEvent(state, sword, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(swordEv.wing).toBe('armory');
    expect(swordEv.id.startsWith('wing_armory_')).toBe(true);

    // Treasury Mana Rock vs general Relic
    const signet = makeSpellFromName('Arcane Signet', null, {
      name: 'Arcane Signet',
      type_line: 'Artifact',
      oracle_text: '{T}: Add one mana of any color in your commander\'s color identity.',
      color_identity: [],
    });
    const signetEv = buildSpellEvent(state, signet, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(signetEv.wing).toBe('treasury');
    expect(
      ['wing_treasury_vault_audit', 'wing_treasury_counterfeit_rock', 'wing_treasury_greed_feud'],
    ).toContain(signetEv.id);

    const relic = makeSpellFromName('Panharmonicon', null, {
      name: 'Panharmonicon',
      type_line: 'Artifact',
      oracle_text: 'If an artifact or creature entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.',
      color_identity: [],
    });
    const relicEv = buildSpellEvent(state, relic, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(relicEv.wing).toBe('treasury');
    expect(relicEv.id).toBe('wing_treasury_relic_exhibition');

    // Stables Vehicle
    const vehicle = makeSpellFromName("Smuggler's Copter", null, {
      name: "Smuggler's Copter",
      type_line: 'Artifact — Vehicle',
      oracle_text: 'Flying\nWhenever Smuggler\'s Copter attacks or blocks, you may draw a card. If you do, discard a card.\nCrew 1',
      color_identity: [],
    });
    const vehicleEv = buildSpellEvent(state, vehicle, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(vehicleEv.wing).toBe('stables');
    expect(vehicleEv.id.startsWith('wing_stables_')).toBe(true);

    // Grand Library functions
    const libraryCases: Array<[string, string, string]> = [
      ['Cultivate', 'Sorcery', 'wing_library_ramp_expedition'],
      ['Brainstorm', 'Instant', 'wing_library_draw_bookclub'],
      ['Murder', 'Instant', 'wing_library_removal_bounty'],
      ['Supreme Verdict', 'Sorcery', 'wing_library_boardwipe_panic'],
      ['Swan Song', 'Instant', 'wing_library_counterspell_veto'],
      ['Worldly Tutor', 'Instant', 'wing_library_tutor_blackmarket'],
      ['Reanimate', 'Sorcery', 'wing_library_reanimate_crypts'],
      ['Dragon Fodder', 'Sorcery', 'wing_library_tokens_printing'],
    ];

    for (const [cardName, typeLine, expectedId] of libraryCases) {
      const sp = makeSpellFromName(cardName, null, {
        name: cardName,
        type_line: typeLine,
        color_identity: ['U'],
      });
      const ev = buildSpellEvent(state, sp, DEFAULT_EVENT_REGISTRY, () => 0);
      expect(ev.wing).toBe('library');
      expect(ev.id).toBe(expectedId);
    }

    // Sanctum Enchantments: Saga, Tax/Stax, Aura/Curse, Anthem
    const saga = makeSpellFromName('The Eldest Reborn', null, {
      name: 'The Eldest Reborn',
      type_line: 'Enchantment — Saga',
      oracle_text: 'I — Each opponent discards a card.',
      color_identity: ['B'],
    });
    expect(buildSpellEvent(state, saga, DEFAULT_EVENT_REGISTRY, () => 0).id).toBe(
      'wing_sanctum_saga_tapestry',
    );

    const stax = makeSpellFromName('Propaganda', null, {
      name: 'Propaganda',
      type_line: 'Enchantment',
      oracle_text: "Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you.",
      color_identity: ['U'],
    });
    expect(buildSpellEvent(state, stax, DEFAULT_EVENT_REGISTRY, () => 0).id).toBe(
      'wing_sanctum_tax_protest',
    );

    const aura = makeSpellFromName('Darksteel Mutation', null, {
      name: 'Darksteel Mutation',
      type_line: 'Enchantment — Aura',
      oracle_text: 'Enchant creature',
      color_identity: ['W'],
    });
    expect(buildSpellEvent(state, aura, DEFAULT_EVENT_REGISTRY, () => 0).id).toBe(
      'wing_sanctum_aura_prank',
    );

    const anthem = makeSpellFromName('Fires of Yavimaya', null, {
      name: 'Fires of Yavimaya',
      type_line: 'Enchantment',
      oracle_text: 'Creatures you control have haste.',
      color_identity: ['R', 'G'],
    });
    expect(buildSpellEvent(state, anthem, DEFAULT_EVENT_REGISTRY, () => 0).id).toBe(
      'wing_sanctum_anthem_choir',
    );

    // Castle Grounds non-signature Utility Land
    const bog = makeSpellFromName('Bojuka Bog', null, {
      name: 'Bojuka Bog',
      type_line: 'Land',
      oracle_text: 'Bojuka Bog enters tapped.',
      color_identity: ['B'],
    });
    const bogEv = buildSpellEvent(state, bog, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(bogEv.wing).toBe('grounds');
    expect(bogEv.id.startsWith('wing_grounds_')).toBe(true);

    // Guest Wing non-signature Planeswalker
    const teferi = makeSpellFromName('Teferi, Time Raveler', null, {
      name: 'Teferi, Time Raveler',
      type_line: 'Legendary Planeswalker — Teferi',
      oracle_text: 'Each opponent can cast spells only any time they could cast a sorcery.',
      color_identity: ['W', 'U'],
    });
    const teferiEv = buildSpellEvent(state, teferi, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(teferiEv.wing).toBe('guest_wing');
    expect(teferiEv.id.startsWith('wing_guest_')).toBe(true);

    // Maybe Castle hook (even if the card is Sol Ring, Maybeboard routes to Maybe Castle!)
    const maybeSol = makeSpellFromName('Sol Ring', 'Maybeboard');
    const maybeEv = buildSpellEvent(state, maybeSol, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(maybeEv.wing).toBe('maybe_castle');
    expect(maybeEv.id.startsWith('wing_maybe_castle_')).toBe(true);
  });

  it('cycles across multiple distinct templates in the same wing before repeating', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander');
    const creatures = [classifyCard('Goblin Matron', 'Creatures'), classifyCard('Skirk Prospector', 'Creatures')];
    const vehicle = classifyCard("Smuggler's Copter", null, {
      name: "Smuggler's Copter",
      type_line: 'Artifact — Vehicle',
      oracle_text: 'Flying\nCrew 1',
      color_identity: [],
    });
    const state = createInitialState('Stables Variety', cmdr, creatures, [vehicle]);
    state.eventHistory = {};

    const seen = new Set<string>();
    for (let turn = 1; turn <= 3; turn++) {
      state.turn = turn;
      const ev = directNextEvent(state, { rng: () => 0 });
      expect(ev).not.toBeNull();
      expect(ev!.wing).toBe('stables');
      seen.add(ev!.id);
    }
    expect(seen.size).toBe(3);
  });

  it('builds and resolves every choice of every Wing Pack template cleanly', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    for (const def of WING_PACK_EVENTS) {
      const dummySpell: SpellCard = {
        id: `sp_${def.id}`,
        name: `Sample ${def.wing} Card`,
        cat: def.requiredCategories?.[0] ?? 'artifact',
        colors: ['R'],
        types: 'Artifact',
        artUrl: null,
        timesCast: 0,
        wing: def.wing,
        functionTags: def.requiredTags ? [...def.requiredTags] : [],
      };
      const ev = def.build({ state, spell: dummySpell });
      expect(ev.id).toBe(def.id);
      expect(ev.wing).toBe(def.wing);
      expect(ev.choices.length).toBeGreaterThanOrEqual(3);
      expect(ev.choices.length).toBeLessThanOrEqual(4);
      for (const ch of ev.choices) {
        const outcome = ch.run();
        expect(typeof outcome).toBe('string');
        expect(outcome.trim().length).toBeGreaterThan(10);
      }
    }
  });
});

describe('Deck- & Color-Aware Bonus Choice Injector (#21)', () => {
  it('supports all required Commander traits, all 6 color identities with authentic mana pips, and cross-card Castle synergies', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander');
    const creatures = [classifyCard('Goblin Matron', 'Creatures'), classifyCard('Skirk Prospector', 'Creatures')];
    const deckSpells = [
      classifyCard('Cultivate'),
      classifyCard('Counterspell'),
      classifyCard('Sol Ring'),
      classifyCard('Lightning Greaves'),
      classifyCard('Rhystic Study'),
      classifyCard('Demonic Tutor'),
    ];
    const state = createInitialState('Bonus Choice Lab', cmdr, creatures, deckSpells);
    const activeSpell = state.spells[0]; // Cultivate

    // 1. Cross-card synergies reference OTHER real cards in the deck (never the active spell itself)
    const synergyCandidates = collectBonusChoices({
      state,
      spell: activeSpell,
      m1: state.minions[0],
      m2: state.minions[1],
    }).filter((c) => c.kind === 'synergy');

    const referencedNames = synergyCandidates.map((c) => c.referencedCard);
    expect(referencedNames).toEqual(
      expect.arrayContaining(['Counterspell', 'Lightning Greaves', 'Sol Ring', 'Rhystic Study', 'Demonic Tutor']),
    );
    expect(referencedNames).not.toContain('Cultivate');
    for (const c of synergyCandidates) {
      expect(c.choice.label).toContain(c.referencedCard!);
      expect(c.choice.run().length).toBeGreaterThan(10);
    }

    // 2. All 8 Commander traits produce dedicated bonus choices
    const expectedTraits = [
      'greedy',
      'perfectionist',
      'pious',
      'bloodthirsty',
      'pacifist',
      'sadistic',
      'scheming',
      'chaotic',
    ];
    for (const traitId of expectedTraits) {
      state.commander.permTraits = [traitId];
      const traitCandidates = collectBonusChoices({
        state,
        spell: activeSpell,
        m1: state.minions[0],
        m2: state.minions[1],
      }).filter((c) => c.kind === 'trait');
      expect(traitCandidates.some((c) => c.id === `trait_${traitId}`)).toBe(true);
      expect(traitCandidates[0].choice.run().length).toBeGreaterThan(10);
    }

    // 3. All 6 color identities emit authentic {W}/{U}/{B}/{R}/{G}/{C} mana tokens
    const colors: ManaColor[] = ['W', 'U', 'B', 'R', 'G', 'C'];
    for (const color of colors) {
      state.commander.colors = [color];
      const colorCandidates = collectBonusChoices({
        state,
        spell: activeSpell,
        m1: state.minions[0],
        m2: state.minions[1],
      }).filter((c) => c.kind === 'color');
      expect(colorCandidates).toHaveLength(1);
      expect(colorCandidates[0].choice.special).toContain(`{${color}}`);
      expect(colorCandidates[0].choice.label).toContain(`{${color}}`);
      expect(colorCandidates[0].choice.run().length).toBeGreaterThan(10);
    }
  });

  it('enforces max 1 bonus choice per event and max 4 total choices', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    const spell = state.spells[0];

    const baseThree: EventChoice[] = [
      { label: 'Option 1', sub: 'Sub 1', run: () => 'One' },
      { label: 'Option 2', sub: 'Sub 2', run: () => 'Two' },
      { label: 'Option 3', sub: 'Sub 3', run: () => 'Three' },
    ];

    const injected = injectBonusChoice(state, spell, [...baseThree], {
      m1: state.minions[0],
      m2: state.minions[1],
      rng: () => 0,
    });
    expect(injected).toHaveLength(4);
    expect(injected.filter((c) => Boolean(c.special))).toHaveLength(1);

    // Calling again on 4 choices or when a special already exists does NOT add a 5th or 2nd special
    const again = injectBonusChoice(state, spell, injected, { rng: () => 0 });
    expect(again).toHaveLength(4);
    expect(again.filter((c) => Boolean(c.special))).toHaveLength(1);

    const alreadySpecial: EventChoice[] = [
      { label: 'Option 1', sub: 'Sub 1', run: () => 'One' },
      { label: 'Option 2', sub: 'Sub 2', special: 'Custom Special', run: () => 'Two' },
    ];
    const untouched = injectBonusChoice(state, spell, alreadySpecial, { rng: () => 0 });
    expect(untouched).toHaveLength(2);
  });
});
