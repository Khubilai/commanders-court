import { describe, expect, it } from 'vitest';
import {
  CASTLE_CHAIN_EVENTS,
  COURT_AND_CRISIS_EVENTS,
  DEFAULT_EVENT_REGISTRY,
  addMemory,
  assignRole,
  buildSpellEvent,
  classifyCard,
  createInitialState,
  directNextEvent,
  getCastleFlag,
  getItemCustodyHolder,
  loadPresetDeckState,
  queueFollowUp,
  setCastleFlag,
  type EventDefinition,
  type SpellCard,
} from '../src/index.js';

function makeTestSpell(
  name: string,
  sectionHint: string | null = null,
  scryfallOverride?: Parameters<typeof classifyCard>[2],
): SpellCard {
  const c = classifyCard(name, sectionHint, scryfallOverride ?? null);
  return {
    id: `sp_test_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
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

describe('Multi-Turn Castle Event Chains (#22)', () => {
  it('registers all 6 multi-step chains (12 steps) and 14 Court/Crisis/Creature events with unique IDs', () => {
    expect(CASTLE_CHAIN_EVENTS.length).toBeGreaterThanOrEqual(12);
    expect(COURT_AND_CRISIS_EVENTS.length).toBeGreaterThanOrEqual(12);

    const ids = DEFAULT_EVENT_REGISTRY.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('progresses The Unreturned Equipment chain (Armory -> Great Hall -> Finale) with itemCustody', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    state.pendingFollowUps = [];

    const sword = makeTestSpell('Sword of Feast and Famine', null, {
      name: 'Sword of Feast and Famine',
      type_line: 'Artifact — Equipment',
      oracle_text: 'Equip {2}',
      color_identity: [],
    });
    state.spells.push(sword);

    // Step 1: Loan equipment in Armory
    const step1 = buildSpellEvent(state, sword, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(step1.id).toBe('wing_armory_stolen_gear');
    step1.choices[0].run(); // loan equipment -> queues chain_unreturned_equipment_rental for turn + 2
    expect(getItemCustodyHolder(state, sword.name)).not.toBeNull();
    expect(state.pendingFollowUps.some((f) => f.eventId === 'chain_unreturned_equipment_rental')).toBe(
      true,
    );

    // Step 2: Turn + 2 -> Great Hall rental follow-up
    state.turn += 2;
    const step2 = directNextEvent(state, { rng: () => 0 });
    expect(step2?.id).toBe('chain_unreturned_equipment_rental');
    expect(step2?.source).toBe('followup');
    step2!.choices[1].run(); // partner in rental syndicate -> queues finale
    expect(getCastleFlag(state, 'armory_rental_syndicate')).toBe(true);
    expect(state.pendingFollowUps.some((f) => f.eventId === 'chain_unreturned_equipment_finale')).toBe(
      true,
    );

    // Step 3: Turn + 2 -> Armory Syndicate finale
    state.turn += 2;
    const step3 = directNextEvent(state, { rng: () => 0 });
    expect(step3?.id).toBe('chain_unreturned_equipment_finale');
    expect(step3?.source).toBe('followup');
    step3!.choices[0].run();
    expect(getItemCustodyHolder(state, sword.name)?.id).toBe(state.commander.id);
    expect(getCastleFlag(state, 'armory_rental_syndicate')).toBe(false);
  });

  it('progresses The Treasury Audit, Rooftop Hot Tub, Library Lockdown, Maybe Castle, and Skullclamp Union chains', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    // 1. Treasury Audit chain
    state.pendingFollowUps = [];
    const signet = makeTestSpell('Arcane Signet', null, {
      name: 'Arcane Signet',
      type_line: 'Artifact',
      oracle_text: '{T}: Add one mana of any color.',
      color_identity: [],
    });
    state.spells.push(signet);
    const t1 = buildSpellEvent(state, signet, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(t1.id).toBe('wing_treasury_vault_audit');
    t1.choices[2].run(); // cover up audit
    expect(getCastleFlag(state, 'treasury_audit_covered_up')).toBe(true);
    state.turn += 2;
    const t2 = directNextEvent(state, { rng: () => 0 });
    expect(t2?.id).toBe('chain_treasury_audit_inspection');
    expect(t2?.body).toContain('cover-up');
    t2!.choices[0].run(); // spin books -> queues verdict
    state.turn += 2;
    const t3 = directNextEvent(state, { rng: () => 0 });
    expect(t3?.id).toBe('chain_treasury_audit_verdict');
    t3!.choices[0].run();
    expect(getCastleFlag(state, 'treasury_certified_genius')).toBe(true);

    // 2. Rooftop Hot Tub Inspection chain
    state.pendingFollowUps = [];
    const tower = makeTestSpell('Command Tower');
    state.spells.push(tower);
    const g1 = buildSpellEvent(state, tower);
    expect(g1.id).toBe('sig_grounds_hoa_drama');
    g1.choices[0].run(); // approve hot tub
    state.turn += 2;
    const g2 = directNextEvent(state, { rng: () => 0 });
    expect(g2?.id).toBe('chain_hot_tub_ceiling_leak');
    g2!.choices[0].run(); // reinforce beams -> queues gala
    state.turn += 2;
    const g3 = directNextEvent(state, { rng: () => 0 });
    expect(g3?.id).toBe('chain_hot_tub_gala');
    g3!.choices[0].run();

    // 3. Library Lockdown heist chain
    state.pendingFollowUps = [];
    const wipe = makeTestSpell('Supreme Verdict', null, {
      name: 'Supreme Verdict',
      type_line: 'Sorcery',
      oracle_text: 'Destroy all creatures.',
      color_identity: ['W', 'U'],
    });
    state.spells.push(wipe);
    const l1 = buildSpellEvent(state, wipe, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(l1.id).toBe('wing_library_boardwipe_panic');
    l1.choices[0].run(); // lock away wipe
    state.turn += 2;
    const l2 = directNextEvent(state, { rng: () => 0 });
    expect(l2?.id).toBe('chain_library_heist');
    l2!.choices[1].run(); // pardon burglar -> queues aftermath
    state.turn += 2;
    const l3 = directNextEvent(state, { rng: () => 0 });
    expect(l3?.id).toBe('chain_library_heist_aftermath');
    l3!.choices[0].run();
    expect(getCastleFlag(state, 'library_amnesty_declared')).toBe(true);

    // 4. Maybe Castle Audition chain
    state.pendingFollowUps = [];
    const maybeCard = makeTestSpell('Rhystic Study', 'Maybeboard');
    state.spells.push(maybeCard);
    const m1Ev = buildSpellEvent(state, maybeCard, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(m1Ev.id).toBe('wing_maybe_castle_audition');
    m1Ev.choices[0].run(); // approve trial run
    state.turn += 2;
    const m2Ev = directNextEvent(state, { rng: () => 0 });
    expect(m2Ev?.id).toBe('chain_maybe_castle_incumbent_panic');
    m2Ev!.choices[0].run(); // schedule showdown
    state.turn += 2;
    const m3Ev = directNextEvent(state, { rng: () => 0 });
    expect(m3Ev?.id).toBe('chain_maybe_castle_verdict');
    m3Ev!.choices[0].run();

    // 5. Unionizing Skullclamp Volunteer chain
    state.pendingFollowUps = [];
    assignRole(state, state.minions[0].id, 'clamp_volunteer');
    const clampEv = directNextEvent(state, { preferSource: 'court', rng: () => 0 });
    expect(clampEv).not.toBeNull();
    // Explicitly fire court_office_clamp_volunteer to test the union chain deterministically
    const officeDef = DEFAULT_EVENT_REGISTRY.find((d) => d.id === 'court_office_clamp_volunteer')!;
    const o1 = officeDef.build({ state });
    o1.choices[0].run(); // dismiss hazard pay -> queues petition
    state.turn += 2;
    const o2 = directNextEvent(state, { rng: () => 0 });
    expect(o2?.id).toBe('chain_clamp_union_petition');
    o2!.choices[1].run(); // stall in subcommittee -> queues strike
    state.turn += 2;
    const o3 = directNextEvent(state, { rng: () => 0 });
    expect(o3?.id).toBe('chain_clamp_union_strike');
    o3!.choices[0].run();
    expect(getCastleFlag(state, 'clamp_union_charter')).toBe(true);
  });

  it('degrades follow-up chains gracefully when a referenced minion is benched (Dungeons) or removed', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    state.pendingFollowUps = [];

    const original = state.minions[0];
    const originalName = original.name;

    // Case A: Minion benched into the Dungeons before sequel fires
    queueFollowUp(state, {
      eventId: 'chain_unreturned_equipment_rental',
      dueTurn: state.turn + 1,
      spellId: state.spells[0].id,
      m1Id: original.id,
      m2Id: state.minions[1].id,
      payload: { originalM1Name: originalName },
    });
    original.sideboarded = true;
    state.turn += 1;

    const dungeonFallbackEv = directNextEvent(state, { rng: () => 0 });
    expect(dungeonFallbackEv?.id).toBe('chain_unreturned_equipment_rental');
    expect(dungeonFallbackEv?.m1?.id).not.toBe(original.id);
    expect(dungeonFallbackEv?.body).toContain('Dungeons');
    expect(dungeonFallbackEv?.body).toContain(originalName);
    expect(dungeonFallbackEv!.choices[0].run().length).toBeGreaterThan(10);

    // Case B: Minion completely removed from state.minions before sequel fires
    const gone = state.minions[1];
    const goneName = gone.name;
    queueFollowUp(state, {
      eventId: 'chain_library_heist',
      dueTurn: state.turn + 1,
      spellId: state.spells[0].id,
      m1Id: gone.id,
      payload: { originalM1Name: goneName },
    });
    state.minions = state.minions.filter((m) => m.id !== gone.id);
    state.turn += 1;

    const removedFallbackEv = directNextEvent(state, { rng: () => 0 });
    expect(removedFallbackEv?.id).toBe('chain_library_heist');
    expect(removedFallbackEv?.body).toContain(goneName);
    expect(removedFallbackEv!.choices[0].run().length).toBeGreaterThan(10);
  });

  it('reacts to persistent castleFlags in downstream event prose and requiredFlags gating', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');

    setCastleFlag(state, 'quiet_hours_enforced', true);
    setCastleFlag(state, 'taco_tuesday_declared', true);
    setCastleFlag(state, 'armory_rationed', true);

    const greavesEv = buildSpellEvent(state, makeTestSpell('Lightning Greaves'));
    expect(greavesEv.body).toContain('Quiet Hours');

    const rhysticEv = buildSpellEvent(state, makeTestSpell('Rhystic Study'));
    expect(rhysticEv.body).toContain('Tax-Free Taco Tuesday');

    const sword = makeTestSpell('Sword of Feast and Famine', null, {
      name: 'Sword of Feast and Famine',
      type_line: 'Artifact — Equipment',
      oracle_text: 'Equip {2}',
      color_identity: [],
    });
    const armoryEv = buildSpellEvent(state, sword, DEFAULT_EVENT_REGISTRY, () => 0);
    expect(armoryEv.body).toContain('Armory Rationing');

    // requiredFlags gating check
    const gatedDef: EventDefinition = {
      id: 'test_flag_gated_court',
      wing: 'throne_room',
      source: 'court',
      cooldown: 1,
      baseWeight: 50,
      requiredFlags: ['secret_flag_unlocked'],
      build: () => ({
        id: 'test_flag_gated_court',
        wing: 'throne_room',
        source: 'court',
        featuredCard: {
          name: state.commander.name,
          cat: 'creature',
          colors: state.commander.colors,
          types: state.commander.types,
          artUrl: null,
        },
        spell: state.spells[0],
        m1: state.minions[0],
        m2: undefined,
        headline: 'Flag Gated Event',
        body: 'Unlocked!',
        choices: [{ label: 'Nice', sub: 'Sub', run: () => 'Done.' }],
      }),
    };
    const reg = [gatedDef];
    expect(directNextEvent(state, { registry: reg, preferSource: 'court' })).toBeNull();
    setCastleFlag(state, 'secret_flag_unlocked', true);
    expect(directNextEvent(state, { registry: reg, preferSource: 'court' })?.id).toBe(
      'test_flag_gated_court',
    );
  });
});

describe('Court Drama, Offices, Crises & Creature Event Hooks (#22)', () => {
  it('triggers Trait Clash and Pair Drama Court events when matching minions exist', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander');
    const c1 = classifyCard('Goblin Matron', 'Creatures');
    const c2 = classifyCard('Skirk Prospector', 'Creatures');
    const state = createInitialState('Trait Clash Lab', cmdr, [c1, c2], [classifyCard('Sol Ring')]);
    state.turn = 2;
    state.eventHistory = {};

    // Greedy vs Generous clash
    state.minions[0].permTraits = ['greedy'];
    state.minions[1].permTraits = ['generous'];
    const clash1 = directNextEvent(state, { preferSource: 'court', rng: () => 0 });
    expect(clash1?.id).toBe('court_clash_greedy_generous');
    expect(clash1?.source).toBe('court');
    expect(clash1!.choices[2].run().length).toBeGreaterThan(10);

    // Chaotic vs Perfectionist clash
    state.minions[0].permTraits = ['chaotic'];
    state.minions[1].permTraits = ['perfectionist'];
    const clash2 = directNextEvent(state, { preferSource: 'court', rng: () => 0 });
    expect(clash2?.id).toBe('court_clash_chaotic_perfectionist');

    // Pair Rivalry Feud (same tribe/color Goblins need strong negative mod + rival trait to hit <= -20)
    state.minions[0].permTraits = ['arrogant'];
    state.minions[1].permTraits = ['arrogant'];
    const pairKey = [state.minions[0].id, state.minions[1].id].sort().join('::');
    state.pairMods[pairKey] = -60;
    const feud = directNextEvent(state, { preferSource: 'court', rng: () => 0 });
    expect(feud?.id).toBe('court_pair_rivalry_feud');
  });

  it('triggers urgent state-based Crisis events automatically when thresholds are breached', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    state.turn = 3;
    state.eventHistory = {};
    state.pendingFollowUps = [];

    // Low Authority crisis (< 35)
    state.authority = 25;
    const authCrisis = directNextEvent(state, { rng: () => 0 });
    expect(authCrisis?.id).toBe('crisis_low_authority');
    expect(authCrisis?.source).toBe('crisis');

    // High Stress crisis (> 65)
    state.authority = 70;
    state.stress = 75;
    const stressCrisis = directNextEvent(state, { rng: () => 0 });
    expect(stressCrisis?.id).toBe('crisis_high_stress');
    expect(stressCrisis?.source).toBe('crisis');

    // Imminent Plot crisis (>= 60%)
    state.stress = 20;
    state.plots = [
      { id: 'plt_1', leaderId: state.minions[0].id, title: 'Great Mana-Rock Strike', progress: 72 },
    ];
    const plotCrisis = directNextEvent(state, { rng: () => 0 });
    expect(plotCrisis?.id).toBe('crisis_imminent_plot');
    expect(plotCrisis?.source).toBe('crisis');

    // Dungeon unrest crisis (minion sideboarded)
    state.plots = [];
    state.minions[0].sideboarded = true;
    const dungeonCrisis = directNextEvent(state, { rng: () => 0 });
    expect(dungeonCrisis?.id).toBe('crisis_dungeon_unrest');
    expect(dungeonCrisis?.wing).toBe('dungeons');
  });

  it('supports Court Office events and Creature opinion hook events', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset');
    state.turn = 3;
    state.eventHistory = {};

    assignRole(state, state.minions[0].id, 'lieutenant');
    assignRole(state, state.minions[1].id, 'jester');

    const ltDef = DEFAULT_EVENT_REGISTRY.find((d) => d.id === 'court_office_lieutenant')!;
    expect(ltDef.canTrigger!({ state })).toBe(true);
    const ltEv = ltDef.build({ state });
    expect(ltEv.m1?.id).toBe(state.minions[0].id);
    expect(ltEv.choices[0].run().length).toBeGreaterThan(10);

    const jesterDef = DEFAULT_EVENT_REGISTRY.find((d) => d.id === 'court_office_jester')!;
    expect(jesterDef.canTrigger!({ state })).toBe(true);
    const jesterEv = jesterDef.build({ state });
    expect(jesterEv.m1?.id).toBe(state.minions[1].id);

    // Creature opinion hooks (high opinion fan, then low opinion critic while fan event is on cooldown)
    addMemory(state.minions[0], 'Absolute legend', 80, 5);
    const fanEv = directNextEvent(state, { preferSource: 'creature', rng: () => 0 });
    expect(fanEv?.id).toBe('creature_devoted_fan_tribute');
    expect(fanEv?.source).toBe('creature');

    addMemory(state.minions[1], 'Deep bitter grudge', -120, 5);
    const criticEv = directNextEvent(state, { preferSource: 'creature', rng: () => 0 });
    expect(criticEv?.id).toBe('creature_hostile_grievance');
    expect(criticEv?.source).toBe('creature');
  });
});
