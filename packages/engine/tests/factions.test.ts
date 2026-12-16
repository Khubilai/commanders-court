import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EVENT_REGISTRY,
  FACTION_WAR_EVENTS,
  addMemory,
  advanceTurn,
  classifyCard,
  computeOpinion,
  computePairOpinion,
  createInitialState,
  deserializeGameState,
  getAlliesForEntity,
  getCoalitionForEntity,
  getRivalsForEntity,
  mediateRivalry,
  pairKeyOf,
  resolveEventChoice,
  serializeGameState,
  stokeRivalry,
  syncFactionsAndRelations,
  toggleSideboard,
} from '../src/index.js';

function makeFactionState() {
  const cmdr = classifyCard('Atraxa, Praetors\' Voice', 'Commander');
  const creatures = [
    classifyCard('Llanowar Elves', 'Creatures'),
    classifyCard('Birds of Paradise', 'Creatures'),
    classifyCard('Dockside Extortionist', 'Creatures'),
    classifyCard('Blood Artist', 'Creatures'),
  ];
  const spells = [classifyCard('Sol Ring'), classifyCard('Lightning Greaves')];
  const state = createInitialState('Faction Wars Lab', cmdr, creatures, spells);
  state.turn = 3;
  state.eventHistory = {};
  state.pendingFollowUps = [];
  state.commander.permTraits = ['humble'];
  state.commander.tempTraits = [];
  state.relations = [];
  state.coalitions = [];
  state.pairMods = {};
  for (const m of state.minions) {
    m.permTraits = ['humble'];
    m.tempTraits = [];
    m.memories = [];
  }
  return state;
}

describe('minion-to-minion faction wars, alliances, rivalries & coalitions (#2)', () => {
  it('forms and tracks Alliances (>= +25) and Rivalries (<= -25), prunes on bench, and persists cleanly', () => {
    const state = makeFactionState();
    const [a, b, c, d] = state.minions;

    // Push A & B to >= +25 pair opinion -> Alliance
    state.pairMods[pairKeyOf(a.id, b.id)] = 35;
    // Push C & D to <= -25 pair opinion -> Rivalry
    c.permTraits = ['bloodthirsty'];
    d.permTraits = ['pacifist']; // bloodthirsty vs pacifist = -30 each way!

    const res = syncFactionsAndRelations(state);
    expect(res.formedRelations.some((r) => r.kind === 'alliance')).toBe(true);
    expect(res.formedRelations.some((r) => r.kind === 'rivalry')).toBe(true);
    expect(getAlliesForEntity(state, a.id).map((m) => m.id)).toContain(b.id);
    expect(getRivalsForEntity(state, c.id).map((m) => m.id)).toContain(d.id);

    // Round-trip persistence keeps relations intact
    const saved = serializeGameState(state);
    const loaded = deserializeGameState(saved);
    expect(loaded).not.toBeNull();
    expect(loaded!.state.relations.length).toBe(state.relations.length);

    // Benching a minion cleanly removes their active relations
    toggleSideboard(state, c.id);
    expect(getRivalsForEntity(state, d.id)).toHaveLength(0);
  });

  it('triggers Alliance Defense during Spell Events when an ally is hurt (and solidarity when rewarded)', () => {
    const state = makeFactionState();
    const [elf, bird] = state.minions;
    state.pairMods[pairKeyOf(elf.id, bird.id)] = 35;
    syncFactionsAndRelations(state, { silent: true });
    expect(getAlliesForEntity(state, elf.id).map((m) => m.id)).toContain(bird.id);

    const birdBefore = computeOpinion(bird, state.commander, state).score;

    state.currentEvent = {
      id: 'test_spell_hurts_ally',
      wing: 'library',
      source: 'spell',
      featuredCard: {
        name: state.spells[0].name,
        cat: state.spells[0].cat,
        colors: state.spells[0].colors,
        types: state.spells[0].types,
        artUrl: null,
      },
      spell: state.spells[0],
      m1: elf,
      m2: undefined,
      headline: 'Harsh Ruling',
      body: 'Test event targeting elf.',
      choices: [
        {
          label: 'Scold Elf',
          sub: '-15 opinion',
          run: () => {
            addMemory(elf, 'Scolded unfairly', -15, 4);
            return `${elf.name} looks crushed.`;
          },
        },
      ],
    };
    state.eventResolved = false;

    const outcome = resolveEventChoice(state, 0);
    expect(outcome).not.toBeNull();
    expect(outcome!.outcome).toContain('Alliance Defense');
    expect(outcome!.outcome).toContain(bird.name);
    expect(computeOpinion(bird, state.commander, state).score).toBeLessThan(birdBefore);
  });

  it('forms a Coalition Faction when 3+ hostile minions share a grudge, advances its mutiny bar, and dissolves under 3', () => {
    const state = makeFactionState();
    const [a, b, c] = state.minions;

    // 2 hostile minions -> no coalition yet
    addMemory(a, 'Grudge', -80, 6);
    addMemory(b, 'Grudge', -80, 6);
    syncFactionsAndRelations(state);
    expect(state.coalitions).toHaveLength(0);

    // 3rd hostile minion -> Coalition forms!
    addMemory(c, 'Grudge', -80, 6);
    const formed = syncFactionsAndRelations(state);
    expect(formed.formedCoalition).not.toBeNull();
    expect(state.coalitions).toHaveLength(1);
    expect(state.coalitions[0].memberIds).toHaveLength(3);
    expect(getCoalitionForEntity(state, a.id)?.id).toBe(state.coalitions[0].id);

    // Advancing turn progresses the shared mutiny bar
    const progressBefore = state.coalitions[0].progress;
    state.eventResolved = true;
    advanceTurn(state);
    expect(state.coalitions[0].progress).toBeGreaterThan(progressBefore);

    // Pushing progress to trigger point fires a Coalition Mutiny
    state.coalitions[0].progress = 92;
    const authBefore = state.authority;
    const trig = syncFactionsAndRelations(state, { advanceCoalitions: true });
    expect(trig.triggeredCoalition).not.toBeNull();
    expect(state.authority).toBeLessThan(authBefore);
    expect(state.coalitions).toHaveLength(0);

    // Re-form then calm 1 rebel so < 3 hostile -> dissolves cleanly
    syncFactionsAndRelations(state, { silent: true });
    expect(state.coalitions).toHaveLength(1);
    c.memories = [];
    syncFactionsAndRelations(state);
    expect(state.coalitions).toHaveLength(0);
  });

  it('registers at least 4 distinct faction/feud events that fire cleanly on rivalries, alliances, and coalitions', () => {
    expect(FACTION_WAR_EVENTS.length).toBeGreaterThanOrEqual(4);
    const regIds = new Set(DEFAULT_EVENT_REGISTRY.map((d) => d.id));
    for (const def of FACTION_WAR_EVENTS) {
      expect(regIds.has(def.id)).toBe(true);
    }

    for (const def of FACTION_WAR_EVENTS) {
      const state = makeFactionState();
      const [a, b, c, d] = state.minions;
      state.pairMods[pairKeyOf(a.id, b.id)] = 35;
      c.permTraits = ['bloodthirsty'];
      d.permTraits = ['pacifist'];
      addMemory(a, 'Grudge', -80, 6);
      addMemory(b, 'Grudge', -80, 6);
      addMemory(c, 'Grudge', -80, 6);
      syncFactionsAndRelations(state, { silent: true });

      expect(def.canTrigger!({ state })).toBe(true);
      const ev = def.build({ state });
      expect(ev.headline.length).toBeGreaterThan(5);
      expect(ev.choices.length).toBeGreaterThanOrEqual(3);
      expect(ev.choices[0].run().length).toBeGreaterThan(10);
    }
  });

  it('allows the Commander to mediate or stoke rivalries using Action Points', () => {
    const state = makeFactionState();
    const [a, b, c] = state.minions;
    state.ap = 2;

    // Form a coalition so we can verify stokeRivalry slows its mutiny bar!
    addMemory(a, 'Grudge', -80, 6);
    addMemory(b, 'Grudge', -80, 6);
    addMemory(c, 'Grudge', -80, 6);
    syncFactionsAndRelations(state, { silent: true });
    state.coalitions[0].progress = 55;

    // 1. Stoke rivalry between A and B (1 AP)
    const authBefore = state.authority;
    const stoked = stokeRivalry(state, a.id, b.id);
    expect(stoked).not.toBeNull();
    expect(state.ap).toBe(1);
    expect(state.authority).toBeGreaterThan(authBefore);
    expect(getRivalsForEntity(state, a.id).map((m) => m.id)).toContain(b.id);
    expect(state.coalitions[0].progress).toBe(35);

    // 2. Mediate rivalry between A and B (1 AP)
    const pairBeforeMediate = computePairOpinion(a, b, state.pairMods);
    const mediated = mediateRivalry(state, a.id, b.id);
    expect(mediated).not.toBeNull();
    expect(state.ap).toBe(0);
    expect(getRivalsForEntity(state, a.id)).toHaveLength(0);
    expect(computePairOpinion(a, b, state.pairMods)).toBeGreaterThan(pairBeforeMediate);

    // 3. Cannot mediate or stoke with 0 AP
    expect(stokeRivalry(state, a.id, b.id)).toBeNull();
    expect(mediateRivalry(state, a.id, b.id)).toBeNull();
  });
});
