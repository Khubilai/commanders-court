import { describe, expect, it } from 'vitest';
import {
  CREATURE_EVENTS,
  DEFAULT_EVENT_REGISTRY,
  NEGATIVE_CREATURE_EVENTS,
  POSITIVE_CREATURE_EVENTS,
  addMemory,
  addTempTrait,
  buildCreatureEvent,
  classifyCard,
  computeOpinion,
  createInitialState,
  directNextEvent,
  drawNextSpellEvent,
  getCreatureOpinionValence,
  resolveEventChoice,
  selectCreatureForEvent,
} from '../src/index.js';

function makeCourtState() {
  const cmdr = classifyCard('Atraxa, Praetors\' Voice', 'Commander');
  const creatures = [
    classifyCard('Llanowar Elves', 'Creatures'),
    classifyCard('Dockside Extortionist', 'Creatures'),
    classifyCard('Blood Artist', 'Creatures'),
  ];
  const spells = [
    classifyCard('Sol Ring'),
    classifyCard('Lightning Greaves'),
  ];
  const state = createInitialState('Creature Event Lab', cmdr, creatures, spells);
  state.turn = 3;
  state.eventHistory = {};
  state.pendingFollowUps = [];
  state.commander.permTraits = ['humble'];
  state.commander.tempTraits = [];
  for (const m of state.minions) {
    m.permTraits = ['humble'];
    m.tempTraits = [];
    m.memories = [];
  }
  return state;
}

describe('opinion-driven Creature Events (#17)', () => {
  it('registers distinct positive and negative Creature Event pools in the default registry', () => {
    expect(POSITIVE_CREATURE_EVENTS.length).toBeGreaterThanOrEqual(5);
    expect(NEGATIVE_CREATURE_EVENTS.length).toBeGreaterThanOrEqual(5);
    expect(CREATURE_EVENTS.length).toBe(
      POSITIVE_CREATURE_EVENTS.length + NEGATIVE_CREATURE_EVENTS.length,
    );

    const registryIds = new Set(DEFAULT_EVENT_REGISTRY.map((d) => d.id));
    for (const def of CREATURE_EVENTS) {
      expect(def.source).toBe('creature');
      expect(registryIds.has(def.id)).toBe(true);
    }
  });

  it('generates positive events for favorable creatures and negative events for unfavorable creatures', () => {
    const state = makeCourtState();
    const fan = state.minions[0];
    const rival = state.minions[1];
    const neutral = state.minions[2];

    // Push fan into Devoted Fanatic / Loyal Ally range and rival into Furious Rival range
    addMemory(fan, 'Heroic turn-3 play', 65, 5);
    addMemory(rival, 'Forgotten in combat', -75, 5);

    const fanScore = computeOpinion(fan, state.commander, state).score;
    const rivalScore = computeOpinion(rival, state.commander, state).score;
    const neutralScore = computeOpinion(neutral, state.commander, state).score;

    expect(getCreatureOpinionValence(fanScore)).toBe('positive');
    expect(getCreatureOpinionValence(rivalScore)).toBe('negative');

    const posIds = new Set(POSITIVE_CREATURE_EVENTS.map((d) => d.id));
    const negIds = new Set(NEGATIVE_CREATURE_EVENTS.map((d) => d.id));

    const posEv = buildCreatureEvent(state, fan, { rng: () => 0 });
    expect(posEv).not.toBeNull();
    expect(posEv!.source).toBe('creature');
    expect(posIds.has(posEv!.id)).toBe(true);
    expect(posEv!.featuredCard.cat).toBe('creature');
    expect(posEv!.featuredCard.name).toBe(fan.name);
    expect(posEv!.m1?.id).toBe(fan.id);
    expect(posEv!.creatureContext).toMatchObject({
      entityId: fan.id,
      entityName: fan.name,
      valence: 'positive',
    });

    const negEv = buildCreatureEvent(state, rival, { rng: () => 0 });
    expect(negEv).not.toBeNull();
    expect(negEv!.source).toBe('creature');
    expect(negIds.has(negEv!.id)).toBe(true);
    expect(negEv!.featuredCard.cat).toBe('creature');
    expect(negEv!.featuredCard.name).toBe(rival.name);
    expect(negEv!.m1?.id).toBe(rival.id);
    expect(negEv!.creatureContext).toMatchObject({
      entityId: rival.id,
      entityName: rival.name,
      valence: 'negative',
    });

    // Neutral creature (if opinion is inside (-15, 25)) should not trigger an opinion event
    if (getCreatureOpinionValence(neutralScore) === null) {
      expect(buildCreatureEvent(state, neutral)).toBeNull();
    }
  });

  it('never selects sideboarded creatures for Creature Events and weights stronger opinions higher', () => {
    const state = makeCourtState();
    const benchedFan = state.minions[0];
    const activeFan = state.minions[1];
    const neutral = state.minions[2];

    addMemory(benchedFan, 'Benched megafan', 90, 5);
    benchedFan.sideboarded = true;

    addMemory(activeFan, 'Devoted supporter', 55, 5);
    // Keep neutral strictly inside neutral band
    neutral.memories = [];
    const neutralOp = computeOpinion(neutral, state.commander, state).score;
    if (neutralOp >= 25) addMemory(neutral, 'Neutralize', -(neutralOp - 5), 5);

    // Sideboarded creature returns null even when requested directly
    expect(buildCreatureEvent(state, benchedFan)).toBeNull();

    const picked = selectCreatureForEvent(state, { rng: () => 0 });
    expect(picked).not.toBeNull();
    expect(picked!.entity.id).toBe(activeFan.id);
    expect(picked!.valence).toBe('positive');
  });

  it('integrates Creature Events into turn draws and resolves choices cleanly into the Chronicle', () => {
    const state = makeCourtState();
    const fan = state.minions[0];
    const rival = state.minions[1];
    addMemory(fan, 'Loves this mana curve', 75, 5);
    addMemory(rival, 'Hates being chump-blocked', -80, 5);

    // Targeted creature event via drawNextSpellEvent + resolveEventChoice
    drawNextSpellEvent(state, null, fan);
    expect(state.currentEvent?.source).toBe('creature');
    expect(state.currentEvent?.creatureContext?.valence).toBe('positive');
    expect(state.currentEvent?.featuredCard.name).toBe(fan.name);

    const posRes = resolveEventChoice(state, 0);
    expect(posRes).not.toBeNull();
    expect(state.eventResolved).toBe(true);
    expect(state.chronicle[0].text).toContain(fan.name);

    // Targeted hostile creature event + choice resolution
    drawNextSpellEvent(state, null, rival);
    expect(state.currentEvent?.source).toBe('creature');
    expect(state.currentEvent?.creatureContext?.valence).toBe('negative');
    expect(state.currentEvent?.featuredCard.name).toBe(rival.name);

    const negRes = resolveEventChoice(state, 0);
    expect(negRes).not.toBeNull();
    expect(state.chronicle[0].text).toContain(rival.name);

    // Natural mixed turn draws (without preferSource) include Creature Events alongside Spell Events
    state.eventHistory = {};
    const drawnSources = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const ev = directNextEvent(state, { rng: () => (i % 10) / 10 });
      if (ev) drawnSources.add(ev.source);
    }
    expect(drawnSources.has('spell')).toBe(true);
    expect(drawnSources.has('creature')).toBe(true);
  });

  it('surfaces Crypts-specific prose when an In the Graveyard minion triggers an ultimatum', () => {
    const state = makeCourtState();
    const fallen = state.minions[2];
    addTempTrait(fallen, 'in_the_graveyard', 3);
    addMemory(fallen, 'Left me in the Crypts', -60, 5);

    const ultimatumDef = NEGATIVE_CREATURE_EVENTS.find(
      (d) => d.id === 'creature_crypts_ultimatum',
    )!;
    expect(ultimatumDef.canTrigger!({ state })).toBe(true);
    const ev = ultimatumDef.build({ state, m1: fallen });
    expect(ev.wing).toBe('crypts');
    expect(ev.headline).toContain('Crypts');
    expect(ev.creatureContext?.valence).toBe('negative');
    expect(ev.choices[0].run().length).toBeGreaterThan(10);
  });
});
