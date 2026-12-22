import { describe, expect, it } from 'vitest';
import {
  areOppositeTraits,
  assignRole,
  buildProceduralStatsAndTraits,
  classifyCard,
  collectBonusChoices,
  computeCreatureProfile,
  computeOpinion,
  createEntityFromCard,
  createInitialState,
  deserializeGameState,
  getEntityProfile,
  parseCmcFromManaCost,
  performMinionAction,
  pickMinionsForEvent,
  serializeGameState,
  type ScryfallCardData,
} from '../src/index.js';

function makeCustomCreature(
  name: string,
  scryfall: Partial<ScryfallCardData>,
) {
  return classifyCard(name, 'Creatures', {
    name,
    type_line: scryfall.type_line ?? 'Creature — Warrior',
    mana_cost: scryfall.mana_cost ?? '{2}{G}',
    cmc: scryfall.cmc,
    keywords: scryfall.keywords,
    color_identity: scryfall.color_identity ?? ['G'],
    power: scryfall.power ?? '2',
    toughness: scryfall.toughness ?? '2',
    oracle_text: scryfall.oracle_text ?? '',
  });
}

describe('Creature Profile Extraction (Scryfall & Offline) (#25)', () => {
  it('parses mana value (cmc), keywords, oracle roles, and stat archetypes cleanly without reminder-text false positives', () => {
    expect(parseCmcFromManaCost('{2}{U}{U}')).toBe(4);
    expect(parseCmcFromManaCost('{X}{G}{G}')).toBe(2);
    expect(parseCmcFromManaCost('{0}')).toBe(0);

    // Reminder text mentioning "flying or reach" must NOT falsely grant Reach to a Flying bird
    const bird = makeCustomCreature('Zephyr Hawk', {
      type_line: 'Creature — Bird',
      mana_cost: '{1}{U}',
      cmc: 2,
      keywords: ['Flying'],
      color_identity: ['U'],
      power: '1',
      toughness: '1',
      oracle_text:
        "Flying (This creature can't be blocked except by creatures with flying or reach.)\nWhen Zephyr Hawk enters, scry 2 and draw a card.",
    });
    expect(bird.keywords).toContain('Flying');
    expect(bird.abilityTags).toContain('flying');
    expect(bird.abilityTags).not.toContain('reach');
    expect(bird.abilityTags).toEqual(expect.arrayContaining(['scry_surveil', 'card_draw', 'etb_value']));
    expect(bird.statArchetype).toBe('fragile_one_toughness');
    expect(bird.cmc).toBe(2);
    expect(bird.oracleText).toContain('scry 2');

    // Variable */* creature
    const goyf = makeCustomCreature('Tarmogoyf', {
      type_line: 'Creature — Lhurgoyf',
      mana_cost: '{1}{G}',
      power: '*',
      toughness: '1+*',
      oracle_text: "Tarmogoyf's power is equal to the number of card types among cards in all graveyards.",
    });
    expect(goyf.statArchetype).toBe('variable_pt');

    // Graveyard recursion
    const skeleton = makeCustomCreature('Reassembling Skeleton', {
      type_line: 'Creature — Skeleton Warrior',
      mana_cost: '{1}{B}',
      color_identity: ['B'],
      power: '1',
      toughness: '1',
      oracle_text: '{1}{B}: Return this card from your graveyard to the battlefield tapped.',
    });
    expect(skeleton.abilityTags).toContain('graveyard_recursion');

    // Wall / Defender
    const wall = makeCustomCreature('Wall of Omens', {
      type_line: 'Creature — Wall',
      mana_cost: '{1}{W}',
      keywords: ['Defender'],
      color_identity: ['W'],
      power: '0',
      toughness: '4',
      oracle_text: 'Defender\nWhen Wall of Omens enters, draw a card.',
    });
    expect(wall.statArchetype).toBe('wall_defender');
    expect(wall.abilityTags).toEqual(expect.arrayContaining(['defender', 'card_draw', 'etb_value']));

    // Glass cannon
    const cannon = makeCustomCreature('Ball Lightning', {
      type_line: 'Creature — Elemental',
      mana_cost: '{R}{R}{R}',
      keywords: ['Trample', 'Haste'],
      color_identity: ['R'],
      power: '6',
      toughness: '1',
      oracle_text: 'Trample, haste',
    });
    expect(cannon.abilityTags).toEqual(expect.arrayContaining(['trample', 'haste']));

    const glass = computeCreatureProfile({
      name: 'Glass Striker',
      types: 'Creature — Assassin',
      stats: { power: 4, toughness: 1 },
    });
    expect(glass.statArchetype).toBe('glass_cannon');

    // Offline CARD_DB staples retain keywords and functional roles without Scryfall
    const nighthawk = classifyCard('Vampire Nighthawk');
    expect(nighthawk.abilityTags).toEqual(
      expect.arrayContaining(['flying', 'deathtouch', 'lifelink', 'lifegain_drain']),
    );
    const birds = classifyCard('Birds of Paradise');
    expect(birds.abilityTags).toEqual(expect.arrayContaining(['flying', 'mana_dork']));
    expect(birds.statArchetype).toBe('fragile_one_toughness');

    // Non-creatures strictly NEVER receive creature abilityTags or statArchetype
    const solRing = classifyCard('Sol Ring');
    expect(solRing.abilityTags).toBeUndefined();
    expect(solRing.statArchetype).toBeNull();
  });

  it('derives procedural traits from creature stats & abilities without contradictory pairs', () => {
    // 1/1 Deathtouch Bird must NEVER get feeble
    const deadlyBird = buildProceduralStatsAndTraits(
      'Venomous Strix',
      'Creature — Bird',
      ['B'],
      '1',
      '1',
      'Flying, deathtouch',
      [],
      ['Flying', 'Deathtouch'],
      2,
    );
    expect(deadlyBird.traits).not.toContain('feeble');
    expect(deadlyBird.traits).toContain('sadistic');

    // 0/8 Defender Wall -> stoic + pacifist/cautious
    const fortress = buildProceduralStatsAndTraits(
      'Ivory Bastion',
      'Creature — Wall',
      ['W'],
      '0',
      '8',
      'Defender',
      [],
      ['Defender'],
      3,
    );
    expect(fortress.traits).toContain('stoic');
    expect(fortress.traits).toContain('pacifist');

    // White Lifelink -> pious/generous; Black Lifelink -> bloodthirsty/dramatic
    const whiteHealer = buildProceduralStatsAndTraits(
      'Sunlit Cleric',
      'Creature — Human Cleric',
      ['W'],
      '2',
      '2',
      'Lifelink',
      [],
      ['Lifelink'],
      2,
    );
    expect(whiteHealer.traits).toContain('pious');

    const blackDrainer = buildProceduralStatsAndTraits(
      'Dusk Leech',
      'Creature — Horror',
      ['B'],
      '2',
      '2',
      'Lifelink',
      [],
      ['Lifelink'],
      2,
    );
    expect(blackDrainer.traits).toContain('bloodthirsty');

    // Verify no contradictory opposite pairs in any generated trait set
    for (const traits of [deadlyBird.traits, fortress.traits, whiteHealer.traits, blackDrainer.traits]) {
      for (let i = 0; i < traits.length; i++) {
        for (let j = i + 1; j < traits.length; j++) {
          expect(areOppositeTraits(traits[i], traits[j])).toBe(false);
        }
      }
    }
  });
});

describe('Ability- & Stat-Aware Interactions, Offices, Casting & Bonus Choices (#25)', () => {
  it('produces distinct Spar, Scheme, Bribe, and Banter outcomes for MTG keywords & abilities', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander'); // 3/3 groundbound Goblin
    const deathtouchCard = makeCustomCreature('Typhoid Rats', {
      type_line: 'Creature — Rat',
      color_identity: ['B'],
      power: '1',
      toughness: '1',
      keywords: ['Deathtouch'],
      oracle_text: 'Deathtouch',
    });
    const flyerCard = makeCustomCreature('Cloud Sprite', {
      type_line: 'Creature — Faerie',
      color_identity: ['U'],
      power: '1',
      toughness: '1',
      keywords: ['Flying'],
      oracle_text: 'Flying',
    });
    const wallCard = makeCustomCreature('Aegis Wall', {
      type_line: 'Creature — Wall',
      color_identity: ['W'],
      power: '0',
      toughness: '7',
      keywords: ['Defender'],
      oracle_text: 'Defender',
    });
    const hexproofCard = makeCustomCreature('Slippery Bogle', {
      type_line: 'Creature — Beast',
      color_identity: ['G', 'U'],
      power: '1',
      toughness: '1',
      keywords: ['Hexproof'],
      oracle_text: 'Hexproof',
    });
    const wardCard = makeCustomCreature('Warded Knight', {
      type_line: 'Creature — Knight',
      color_identity: ['W'],
      power: '2',
      toughness: '2',
      keywords: ['Ward'],
      oracle_text: 'Ward {2}',
    });
    const hasteCard = makeCustomCreature('Swift Runner', {
      type_line: 'Creature — Human Warrior',
      color_identity: ['R'],
      power: '2',
      toughness: '2',
      keywords: ['Haste'],
      oracle_text: 'Haste',
    });
    const taxCard = makeCustomCreature('Thalia, Tax Inspector', {
      type_line: 'Legendary Creature — Human Soldier',
      color_identity: ['W'],
      power: '2',
      toughness: '1',
      oracle_text: 'Noncreature spells your opponents cast cost {1} more to cast.',
    });
    const indestructibleCard = makeCustomCreature('Darksteel Myr', {
      type_line: 'Artifact Creature — Myr',
      color_identity: ['C'],
      power: '0',
      toughness: '1',
      keywords: ['Indestructible'],
      oracle_text: 'Indestructible',
    });

    const state = createInitialState(
      'Abilities Lab',
      cmdr,
      [deathtouchCard, flyerCard, wallCard, hexproofCard, wardCard, hasteCard, taxCard, indestructibleCard],
      [classifyCard('Sol Ring')],
    );
    state.ap = 20;

    // Neutralize honesty/pious on taxCard so bribe tests the tax_stax reaction directly
    const taxEntity = state.minions.find((m) => m.name === 'Thalia, Tax Inspector')!;
    taxEntity.permTraits = ['ambitious'];

    const flexDeathtouch = performMinionAction(state, state.minions[0].id, 'flex')!;
    expect(flexDeathtouch.message).toContain('Deathtouch');

    const flexFlyer = performMinionAction(state, state.minions[1].id, 'flex')!;
    expect(flexFlyer.message).toContain('rafters');

    const flexWall = performMinionAction(state, state.minions[2].id, 'flex')!;
    expect(flexWall.message).toContain('Defender');

    const schemeHexproof = performMinionAction(state, state.minions[3].id, 'scheme')!;
    expect(schemeHexproof.message).toContain('Hexproof');

    const schemeWard = performMinionAction(state, state.minions[4].id, 'scheme')!;
    expect(schemeWard.message).toContain('Ward');

    const smoozeHaste = performMinionAction(state, state.minions[5].id, 'smooze')!;
    expect(smoozeHaste.message).toContain('Haste');

    const smoozeTax = performMinionAction(state, taxEntity.id, 'smooze')!;
    expect(smoozeTax.message).toContain('TOLL PAID');

    const flexIndestructible = performMinionAction(state, state.minions[7].id, 'flex')!;
    expect(flexIndestructible.message).toContain('Indestructible');
  });

  it('tailors Court Office reactions & opinion deltas for Skullclamp Volunteer, Lieutenant, and Jester', () => {
    const cmdr = classifyCard('Krenko, Mob Boss', 'Commander');
    const fragile = makeCustomCreature('Fragile Elf', {
      type_line: 'Creature — Elf',
      power: '1',
      toughness: '1',
    });
    const aristocrat = classifyCard('Blood Artist'); // death_trigger!
    const indestructible = classifyCard('Toski, Bearer of Secrets'); // indestructible!
    const lord = classifyCard('Goblin Chieftain'); // lord_buffer!

    const state = createInitialState(
      'Offices Lab',
      cmdr,
      [fragile, aristocrat, indestructible, lord],
      [classifyCard('Sol Ring')],
    );
    // Keep base traits clean so toughness math is exact
    state.minions[0].permTraits = ['humble'];
    state.minions[1].permTraits = ['humble'];
    state.minions[2].permTraits = ['humble'];

    const resFragile = assignRole(state, state.minions[0].id, 'clamp_volunteer')!;
    expect(resFragile.message).toContain('fragile 1-toughness');
    const fragileRoleItem = computeOpinion(state.minions[0], state.commander, state).breakdown.find(
      (b) => b.category === 'role',
    );
    expect(fragileRoleItem?.delta).toBe(-42);

    const resAristocrat = assignRole(state, state.minions[1].id, 'clamp_volunteer')!;
    expect(resAristocrat.message).toContain('Crypts');
    const aristocratRoleItem = computeOpinion(state.minions[1], state.commander, state).breakdown.find(
      (b) => b.category === 'role',
    );
    expect(aristocratRoleItem?.delta).toBe(-8);

    const resToski = assignRole(state, state.minions[2].id, 'clamp_volunteer')!;
    expect(resToski.message).toContain('jaunty hat');
    const toskiRoleItem = computeOpinion(state.minions[2], state.commander, state).breakdown.find(
      (b) => b.category === 'role',
    );
    expect(toskiRoleItem?.delta).toBe(-14);

    const resLord = assignRole(state, state.minions[3].id, 'lieutenant')!;
    expect(resLord.message).toContain('drilling the courtyard watch');
    const lordRoleItem = computeOpinion(state.minions[3], state.commander, state).breakdown.find(
      (b) => b.category === 'role',
    );
    expect(lordRoleItem?.delta).toBe(28);
  });

  it('casts ability-matching minions in pickMinionsForEvent, unlocks Commander ability bonus choices, and persists profiles across save/load', () => {
    const atraxa = classifyCard("Atraxa, Praetors' Voice", 'Commander');
    const manaDork = classifyCard('Birds of Paradise');
    const giant = classifyCard('Sun Titan');
    const state = createInitialState(
      'Casting & Persistence Lab',
      atraxa,
      [giant, manaDork],
      [classifyCard('Sol Ring')],
    );

    // pickMinionsForEvent prefers mana_dork when requested
    const picked = pickMinionsForEvent(state, 1, false, { preferAbilities: ['mana_dork'] });
    expect(picked[0]?.name).toBe('Birds of Paradise');

    // Commander Atraxa (Flying, Deathtouch) unlocks Flying & Deathtouch ability bonus choices
    const abilityChoices = collectBonusChoices({
      state,
      spell: state.spells[0],
      m1: state.minions[0],
      m2: state.minions[1],
    }).filter((c) => c.kind === 'ability');
    expect(abilityChoices.map((c) => c.id)).toEqual(
      expect.arrayContaining(['ability_flying', 'ability_deathtouch']),
    );
    for (const c of abilityChoices) {
      expect(c.choice.run().length).toBeGreaterThan(10);
    }

    // Persistence round-trip preserves creature profile fields
    const saved = serializeGameState(state);
    const restored = deserializeGameState(saved);
    expect(restored).not.toBeNull();
    const restoredCmdrProfile = getEntityProfile(restored!.state.commander);
    expect(restoredCmdrProfile.abilityTags).toEqual(
      expect.arrayContaining(['flying', 'vigilance', 'deathtouch', 'lifelink']),
    );
    const restoredBirds = restored!.state.minions.find((m) => m.name === 'Birds of Paradise')!;
    expect(getEntityProfile(restoredBirds).abilityTags).toContain('mana_dork');
    expect(createEntityFromCard(classifyCard('Birds of Paradise'), 9).statArchetype).toBe(
      'fragile_one_toughness',
    );
  });
});
