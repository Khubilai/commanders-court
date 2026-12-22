import { describe, expect, it } from 'vitest';
import {
  addTempTrait,
  advanceTurn,
  checkZeroToughnessDeaths,
  classifyCard,
  computeOpinion,
  createInitialState,
  getRawEffectiveToughness,
  isInGraveyard,
  loadPresetDeckState,
  performMinionAction,
  resolveEventChoice,
  togglePermanentTrait,
} from '../src/index.js';

function makeCleanState() {
  const cmdr = classifyCard('Atraxa, Praetors\' Voice', 'Commander');
  const creatures = [
    classifyCard('Llanowar Elves', 'Creatures'),
    classifyCard('Blood Artist', 'Creatures'),
    classifyCard('Skirk Prospector', 'Creatures'),
    classifyCard('Sakashima\'s Student', 'Creatures'),
  ];
  const spells = [
    classifyCard('Skullclamp'),
    classifyCard('Sol Ring'),
    classifyCard('Lightning Greaves'),
  ];
  const state = createInitialState('Crypts Test Deck', cmdr, creatures, spells);
  // Clear turn-1 starter temp traits for deterministic assertions
  state.commander.tempTraits = [];
  for (const m of state.minions) {
    m.tempTraits = [];
  }
  return state;
}

describe('zero-toughness Graveyard state-based actions', () => {
  it('sends a 0-toughness minion to the Graveyard on event choice, clears active temp modifiers, and drops item custody', () => {
    const state = makeCleanState();
    const elf = state.minions.find((m) => m.name === 'Llanowar Elves')!;
    elf.baseStats = { power: 1, toughness: 1 };
    elf.permTraits = ['humble']; // +0 toughness
    addTempTrait(elf, 'greaves_zoomies', 4); // +2/+0
    state.itemCustody['Lightning Greaves'] = elf.id;

    state.currentEvent = {
      spell: state.spells[0],
      title: 'Skullclamp Fitting',
      flavor: 'Time to try on the metal hat.',
      choices: [
        {
          label: 'Clamp the Elf',
          sub: '+1/-1 for card draw',
          run: () => {
            addTempTrait(elf, 'skullclamped', 3);
            return `${elf.name} put on Skullclamp.`;
          },
        },
      ],
    };
    state.eventResolved = false;

    const res = resolveEventChoice(state, 0);
    expect(res).not.toBeNull();
    expect(isInGraveyard(elf)).toBe(true);
    expect(elf.tempTraits.map((t) => t.id)).toEqual(['in_the_graveyard']);
    expect(elf.tempTraits[0].turns).toBe(3);
    expect(state.itemCustody['Lightning Greaves']).toBeUndefined();
    expect(res!.outcome).toMatch(/Graveyard|Crypts/i);
    expect(
      state.chronicle.some(
        (entry) => entry.text.includes(elf.name) && /Graveyard|Crypts/i.test(entry.text),
      ),
    ).toBe(true);
  });

  it('lowers Commander opinion while In the Graveyard (with a gentler penalty for Crypts-friendly creatures)', () => {
    const state = makeCleanState();
    const elf = state.minions.find((m) => m.name === 'Llanowar Elves')!;
    const artist = state.minions.find((m) => m.name === 'Blood Artist')!;

    elf.baseStats = { power: 1, toughness: 1 };
    elf.permTraits = ['humble'];
    const elfBefore = computeOpinion(elf, state.commander, state).score;

    addTempTrait(elf, 'skullclamped', 2);
    checkZeroToughnessDeaths(state);
    const elfAfterOp = computeOpinion(elf, state.commander, state);
    const elfGyEntry = elfAfterOp.breakdown.find((b) => b.label.includes('In the Graveyard'));
    expect(elfGyEntry).toBeDefined();
    expect(elfGyEntry!.delta).toBe(-26);
    expect(elfAfterOp.score).toBeLessThan(elfBefore);

    // Blood Artist has death_trigger ability tag -> gentler penalty (-12) & shorter stay (2 turns)
    artist.baseStats = { power: 0, toughness: 1 };
    artist.permTraits = ['humble'];
    addTempTrait(artist, 'skullclamped', 2);
    const transitions = checkZeroToughnessDeaths(state);
    expect(transitions).toHaveLength(1);
    expect(artist.tempTraits).toEqual([{ id: 'in_the_graveyard', turns: 2 }]);

    const artistAfterOp = computeOpinion(artist, state.commander, state);
    const artistGyEntry = artistAfterOp.breakdown.find((b) =>
      b.label.includes('In the Graveyard'),
    );
    expect(artistGyEntry).toBeDefined();
    expect(artistGyEntry!.delta).toBe(-12);
  });

  it('triggers a Graveyard transition when performMinionAction pushes toughness to 0', () => {
    const state = makeCleanState();
    const elf = state.minions.find((m) => m.name === 'Llanowar Elves')!;
    // 2/2 with feeble (-1/-1) = 1/1; sparring feeble applies tapped_out (-2/-1) -> 0 toughness
    elf.baseStats = { power: 2, toughness: 2 };
    elf.permTraits = ['feeble'];

    const res = performMinionAction(state, elf.id, 'flex');
    expect(res).not.toBeNull();
    expect(isInGraveyard(elf)).toBe(true);
    expect(elf.tempTraits.map((t) => t.id)).toEqual(['in_the_graveyard']);
    expect(res!.message).toMatch(/Graveyard|Crypts/i);
  });

  it('triggers a Graveyard transition when Custom Trait Editor drops toughness from >0 to <=0', () => {
    const state = makeCleanState();
    const elf = state.minions.find((m) => m.name === 'Llanowar Elves')!;
    elf.baseStats = { power: 1, toughness: 1 };
    elf.permTraits = ['humble'];
    addTempTrait(elf, 'greaves_zoomies', 3);

    // Adding bloodthirsty (+2/-1) drops toughness 1 -> 0
    const added = togglePermanentTrait(state, elf.id, 'bloodthirsty');
    expect(added.ok).toBe(true);
    expect(getRawEffectiveToughness(elf)).toBe(0);
    expect(isInGraveyard(elf)).toBe(true);
    expect(elf.tempTraits.map((t) => t.id)).toEqual(['in_the_graveyard']);

    // Removing a +toughness trait (stoic +0/+2) when toughness drops 2 -> 0 also triggers Graveyard
    const artist = state.minions.find((m) => m.name === 'Blood Artist')!;
    artist.baseStats = { power: 0, toughness: 1 };
    artist.permTraits = ['feeble', 'stoic']; // 1 - 1 + 2 = 2
    const removed = togglePermanentTrait(state, artist.id, 'stoic');
    expect(removed.ok).toBe(true);
    expect(getRawEffectiveToughness(artist)).toBe(0);
    expect(isInGraveyard(artist)).toBe(true);
  });

  it('guards against infinite death loops for 0/0 printed creatures, -1 perm-trait 1/1s, and Graveyard minions', () => {
    const state = makeCleanState();
    const prospector = state.minions.find((m) => m.name === 'Skirk Prospector')!;
    const student = state.minions.find((m) => m.name === 'Sakashima\'s Student')!;

    // Both start with raw effective toughness <= 0 before any temp modifier
    expect(getRawEffectiveToughness(prospector)).toBeLessThanOrEqual(0);
    expect(getRawEffectiveToughness(student)).toBeLessThanOrEqual(0);

    // State-based check without a temp debuff must NOT spuriously kill them
    expect(checkZeroToughnessDeaths(state)).toHaveLength(0);
    expect(isInGraveyard(prospector)).toBe(false);
    expect(isInGraveyard(student)).toBe(false);

    // Hitting Prospector with Skullclamp DOES send them to the Graveyard once
    addTempTrait(prospector, 'skullclamped', 3);
    const firstDeath = checkZeroToughnessDeaths(state);
    expect(firstDeath).toHaveLength(1);
    expect(isInGraveyard(prospector)).toBe(true);

    // Re-checking while already in the Graveyard (even with another debuff) must NOT loop-die
    addTempTrait(prospector, 'overworked', 2);
    expect(checkZeroToughnessDeaths(state)).toHaveLength(0);

    // Advance turn when in_the_graveyard has 1 turn left -> climbs back out of the Crypts
    prospector.tempTraits = [{ id: 'in_the_graveyard', turns: 1 }];
    state.eventResolved = true;
    advanceTurn(state);

    expect(isInGraveyard(prospector)).toBe(false);
    expect(
      state.chronicle.some((e) => e.text.includes(prospector.name) && e.text.includes('Crypts')),
    ).toBe(true);
    // After returning from the Crypts with no temp debuff, they must NOT loop-die!
    expect(checkZeroToughnessDeaths(state)).toHaveLength(0);
    expect(isInGraveyard(prospector)).toBe(false);
  });

  it('bounces a <= 0 toughness Commander back to the Command Zone, clears temp traits, and adds Tax Stress', () => {
    const state = loadPresetDeckState('krenko')!;
    state.commander.baseStats = { power: 1, toughness: 1 };
    state.commander.permTraits = ['ambitious']; // +1/+0
    state.commander.tempTraits = [];
    addTempTrait(state.commander, 'greaves_zoomies', 3); // +2/+0
    addTempTrait(state.commander, 'skullclamped', 2); // +1/-1 -> raw toughness 0

    const stressBefore = state.stress;
    const authBefore = state.authority;

    const transitions = checkZeroToughnessDeaths(state);
    expect(transitions).toHaveLength(1);
    expect(transitions[0].kind).toBe('commander_zone_bounce');
    expect(state.commander.tempTraits).toHaveLength(0);
    expect(isInGraveyard(state.commander)).toBe(false);
    expect(state.stress).toBe(Math.min(100, stressBefore + 12));
    expect(state.authority).toBe(Math.max(0, authBefore - 6));
    expect(state.chronicle[0].text).toContain('Command Zone');

    // Subsequent check does not loop-bounce
    expect(checkZeroToughnessDeaths(state)).toHaveLength(0);
  });
});
