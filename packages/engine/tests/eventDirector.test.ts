import { describe, expect, it } from 'vitest';
import {
  CASTLE_WINGS,
  DEFAULT_EVENT_REGISTRY,
  advanceTurn,
  assignItemCustody,
  buildSpellEvent,
  classifyCard,
  createInitialState,
  deriveCardFunctionTags,
  deserializeGameState,
  directNextEvent,
  getCastleFlag,
  getItemCustodyHolder,
  isEventOnCooldown,
  loadPresetDeckState,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveCastleWing,
  serializeGameState,
  setCastleFlag,
  type EventDefinition,
  type SpellCard,
} from '../src/index.js';

describe('CastleWing & CardFunctionTag classification (#20)', () => {
  it('assigns canonical LORE.md CastleWings to every card type', () => {
    expect(classifyCard('Krenko, Mob Boss', 'Commander').wing).toBe('throne_room');
    expect(classifyCard('Goblin Matron', 'Creatures').wing).toBe('great_hall');
    expect(classifyCard('Counterspell').wing).toBe('library');
    expect(classifyCard('Cultivate').wing).toBe('library');
    expect(classifyCard('Sol Ring').wing).toBe('treasury');
    expect(classifyCard('Lightning Greaves').wing).toBe('armory');
    expect(classifyCard('Skullclamp').wing).toBe('armory');
    expect(classifyCard('Rhystic Study').wing).toBe('sanctum');
    expect(classifyCard('Oko, Thief of Crowns').wing).toBe('guest_wing');
    expect(classifyCard('Command Tower').wing).toBe('grounds');
    expect(classifyCard('Sol Ring', 'Maybeboard').wing).toBe('maybe_castle');

    const vehicle = classifyCard("Smuggler's Copter", null, {
      name: "Smuggler's Copter",
      type_line: 'Artifact — Vehicle',
      oracle_text: 'Flying\nWhenever Smuggler\'s Copter attacks or blocks, you may draw a card.\nCrew 1',
      color_identity: [],
    });
    expect(vehicle.wing).toBe('stables');
    expect(vehicle.functionTags).toContain('vehicle');
    expect(vehicle.functionTags).toContain('card_draw');
  });

  it('derives accurate CardFunctionTags from Scryfall oracle text and offline fallbacks', () => {
    expect(classifyCard('Sol Ring').functionTags).toEqual(expect.arrayContaining(['mana_rock', 'ramp']));
    expect(classifyCard('Smothering Tithe').functionTags).toEqual(
      expect.arrayContaining(['treasure', 'ramp', 'tax_stax']),
    );
    expect(classifyCard('Blasphemous Act').functionTags).toContain('boardwipe');
    expect(classifyCard('Swords to Plowshares').functionTags).toContain('removal');
    expect(classifyCard('Counterspell').functionTags).toContain('counterspell');
    expect(classifyCard('Demonic Tutor').functionTags).toContain('tutor');
    expect(classifyCard('Doubling Season').functionTags).toContain('tokens');
    expect(classifyCard('Skullclamp').functionTags).toEqual(
      expect.arrayContaining(['equipment', 'card_draw', 'sacrifice']),
    );
    expect(classifyCard('Command Tower').functionTags).toContain('utility_land');

    const sagaTags = deriveCardFunctionTags(
      'The Eldest Reborn',
      'enchantment',
      'Enchantment — Saga',
      'I — Each opponent sacrifices a creature or planeswalker. III — Put target creature or planeswalker card from a graveyard onto the battlefield under your control.',
    );
    expect(sagaTags).toContain('saga');
    expect(sagaTags).toContain('sacrifice');

    const reanimateTags = deriveCardFunctionTags(
      'Reanimate',
      'sorcery',
      'Sorcery',
      'Put target creature card from a graveyard onto the battlefield under your control.',
    );
    expect(reanimateTags).toContain('reanimate');

    expect(resolveCastleWing('artifact', 'Artifact — Equipment')).toBe('armory');
    expect(CASTLE_WINGS.armory.label).toBe('The Armory');
    expect(CASTLE_WINGS.library.label).toBe('The Grand Library');
  });
});

describe('Modular Event Registry & EventDirector (#20)', () => {
  it('preserves all 11 signature events with canonical wings and featuredCard metadata', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    const signatureSamples: Array<[string, string, string]> = [
      ['Sol Ring', 'sig_sol_ring_custody', 'treasury'],
      ['Rhystic Study', 'sig_rhystic_tax', 'sanctum'],
      ['Skullclamp', 'sig_skullclamp_wellness', 'armory'],
      ['Swords to Plowshares', 'sig_turnip_farm_exile', 'library'],
      ['Blasphemous Act', 'sig_boardwipe_drill', 'library'],
      ['Lightning Greaves', 'sig_greaves_zoomies', 'armory'],
      ['Oko, Thief of Crowns', 'sig_elk_transformation', 'guest_wing'],
      ['Doubling Season', 'sig_token_overcrowding', 'sanctum'],
      ['Demonic Tutor', 'sig_demonic_tutor_deal', 'library'],
      ['Counterspell', 'sig_counterspell_finger_wag', 'library'],
      ['Command Tower', 'sig_grounds_hoa_drama', 'grounds'],
    ];

    for (const [cardName, expectedId, expectedWing] of signatureSamples) {
      const classified = classifyCard(cardName);
      const spell: SpellCard = {
        id: `test_${cardName}`,
        name: classified.name,
        cat: classified.cat,
        colors: classified.colors,
        types: classified.types,
        artUrl: null,
        timesCast: 0,
        wing: classified.wing,
        functionTags: classified.functionTags,
      };
      const ev = buildSpellEvent(state, spell);
      expect(ev.id).toBe(expectedId);
      expect(ev.wing).toBe(expectedWing);
      expect(ev.source).toBe('spell');
      expect(ev.featuredCard.name).toBe(cardName);
      expect(ev.choices.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('enforces event cooldowns so templates do not repeat when other eligible candidates exist', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander');
    const creatures = [classifyCard('Goblin Matron', 'Creatures'), classifyCard('Skirk Prospector', 'Creatures')];
    const spells = [classifyCard('Sol Ring'), classifyCard('Lightning Greaves')];
    const state = createInitialState('Cooldown Test', cmdr, creatures, spells);

    // Clear initial history and force Sol Ring to fire on Turn 1
    state.eventHistory = {};
    state.spells.forEach((s) => {
      s.timesCast = 0;
    });

    const first = directNextEvent(state, { rng: () => 0 }); // picks first item (Sol Ring)
    expect(first?.id).toBe('sig_sol_ring_custody');
    expect(state.eventHistory.sig_sol_ring_custody).toBe(1);

    // On Turn 2 (within Sol Ring's 3-turn cooldown), even with rng() = 0, director MUST pick Lightning Greaves
    state.turn = 2;
    const solDef = DEFAULT_EVENT_REGISTRY.find((d) => d.id === 'sig_sol_ring_custody')!;
    expect(isEventOnCooldown(state, solDef)).toBe(true);

    const second = directNextEvent(state, { rng: () => 0 });
    expect(second?.id).toBe('sig_greaves_zoomies');

    // By Turn 4 (4 - 1 >= 3), Sol Ring is off cooldown again
    state.turn = 4;
    expect(isEventOnCooldown(state, solDef)).toBe(false);
  });

  it('dispatches due pendingFollowUps before normal turn draws', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    const followUpDef: EventDefinition = {
      id: 'fu_sol_ring_audit',
      wing: 'treasury',
      source: 'followup',
      cooldown: 4,
      baseWeight: 10,
      isFollowUpOnly: true,
      build: (ctx) => ({
        id: 'fu_sol_ring_audit',
        wing: 'treasury',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(ctx.spell!),
        spell: ctx.spell!,
        m1: ctx.m1,
        m2: ctx.m2,
        headline: 'Treasury Follow-Up: The Sol Ring Audit',
        body: 'The Royal Auditors arrived to inspect the Sol Ring custody ledger.',
        choices: [
          {
            label: 'Pass the audit',
            sub: 'All good.',
            run: () => 'Audit passed cleanly.',
          },
        ],
      }),
    };

    const customRegistry = [...DEFAULT_EVENT_REGISTRY, followUpDef];
    queueFollowUp(state, {
      eventId: 'fu_sol_ring_audit',
      dueTurn: state.turn + 2,
      spellId: state.spells[0].id,
      m1Id: state.minions[0].id,
      payload: { reason: 'audit' },
    });

    // Turn 2: not due yet (dueTurn is 3)
    state.turn = 2;
    const notYet = directNextEvent(state, { registry: customRegistry });
    expect(notYet?.id).not.toBe('fu_sol_ring_audit');
    expect(state.pendingFollowUps).toHaveLength(1);

    // Turn 3: due now!
    state.turn = 3;
    const dueEvent = directNextEvent(state, { registry: customRegistry });
    expect(dueEvent?.id).toBe('fu_sol_ring_audit');
    expect(dueEvent?.source).toBe('followup');
    expect(dueEvent?.m1?.id).toBe(state.minions[0].id);
    expect(state.pendingFollowUps).toHaveLength(0);
    expect(state.eventHistory.fu_sol_ring_audit).toBe(3);
  });

  it('persists castleFlags, itemCustody, eventHistory, and pendingFollowUps across save/load and prunes stale custody on advanceTurn', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    setCastleFlag(state, 'sol_ring_timeshare', true);
    assignItemCustody(state, 'Sol Ring', state.minions[0].id);
    queueFollowUp(state, {
      eventId: 'sig_sol_ring_custody',
      dueTurn: state.turn + 3,
      spellId: state.spells[0].id,
    });

    expect(getCastleFlag(state, 'sol_ring_timeshare')).toBe(true);
    expect(getItemCustodyHolder(state, 'Sol Ring')?.id).toBe(state.minions[0].id);

    const saved = serializeGameState(state, { presetKey: 'krenko' });
    const restored = deserializeGameState(saved);
    expect(restored).not.toBeNull();
    expect(restored!.state.castleFlags.sol_ring_timeshare).toBe(true);
    expect(restored!.state.itemCustody['sol ring']).toBe(state.minions[0].id);
    expect(restored!.state.pendingFollowUps).toHaveLength(1);
    expect(Object.keys(restored!.state.eventHistory).length).toBeGreaterThan(0);

    // Sideboard the holder and advanceTurn -> stale custody is pruned cleanly
    restored!.state.minions[0].sideboarded = true;
    advanceTurn(restored!.state);
    expect(getItemCustodyHolder(restored!.state, 'Sol Ring')).toBeNull();
  });
});
