import { getEntityProfile } from '../creatureProfile.js';
import { addMemory, addTempTrait } from '../mutations.js';
import { getEffectiveStats } from '../opinion.js';
import { clamp } from '../utils.js';
import type { Entity, EventChoice, GameState, ManaColor, SpellCard } from '../types.js';
import {
  assignItemCustody,
  getSpellWing,
  hasTrait,
  setCastleFlag,
  stressDeltaFor,
} from './helpers.js';

export type BonusChoiceKind = 'synergy' | 'trait' | 'ability' | 'color' | 'stat';

export interface BonusChoiceContext {
  state: GameState;
  spell: SpellCard;
  m1?: Entity;
  m2?: Entity;
  rng?: () => number;
}

export interface BonusChoiceCandidate {
  id: string;
  kind: BonusChoiceKind;
  weight: number;
  referencedCard?: string;
  choice: EventChoice;
}

function findDeckSynergySpell(
  state: GameState,
  currentSpell: SpellCard,
  usedIds: Set<string>,
  predicate: (candidate: SpellCard) => boolean,
): SpellCard | undefined {
  const currentKey = currentSpell.name.trim().toLowerCase();
  return state.spells.find(
    (s) =>
      s.id !== currentSpell.id &&
      !usedIds.has(s.id) &&
      s.name.trim().toLowerCase() !== currentKey &&
      getSpellWing(s) !== 'maybe_castle' &&
      predicate(s),
  );
}

function buildCrossCardSynergyCandidates(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  const { state, spell, m1, m2 } = ctx;
  const cmdr = state.commander;
  const m1Name = m1 ? m1.name : 'your nearest courtier';
  const m2Name = m2 ? m2.name : 'the loudest critic in the Great Hall';
  const out: BonusChoiceCandidate[] = [];
  const usedIds = new Set<string>();

  // 1. Grand Library Counterspell synergy
  const counterspell = findDeckSynergySpell(state, spell, usedIds, (s) =>
    Boolean(s.functionTags?.includes('counterspell')),
  );
  if (counterspell) {
    usedIds.add(counterspell.id);
    out.push({
      id: `synergy_counterspell_${counterspell.id}`,
      kind: 'synergy',
      weight: 3.0,
      referencedCard: counterspell.name,
      choice: {
        special: 'Library Synergy',
        label: `Pull ${counterspell.name} off the Grand Library shelf to shut this down`,
        sub: `Cross-card play! Gain Hexproof Ego (3t), +8 Authority, and ${m1Name} stares in stunned silence.`,
        tags: ['cautious', 'lawful'],
        stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 4,
        run: () => {
          addTempTrait(cmdr, 'hexproof_ego', 3);
          state.authority = clamp(state.authority + 8, 0, 100);
          if (m1) addMemory(m1, `Solved ${spell.name} with ${counterspell.name}`, 10, 4);
          return `You calmly slide ${counterspell.name} out of the Grand Library stacks and say "In response—no." ${spell.name} evaporates on the spot while ${m1Name} whispers, "Always two open blue."`;
        },
      },
    });
  }

  // 2. Armory Equipment synergy
  const equipment = findDeckSynergySpell(
    state,
    spell,
    usedIds,
    (s) => Boolean(s.functionTags?.includes('equipment')) || getSpellWing(s) === 'armory',
  );
  if (equipment) {
    usedIds.add(equipment.id);
    out.push({
      id: `synergy_equipment_${equipment.id}`,
      kind: 'synergy',
      weight: 2.8,
      referencedCard: equipment.name,
      choice: {
        special: 'Armory Synergy',
        label: `Hand ${m1Name} your ${equipment.name} from the Armory to handle ${spell.name}`,
        sub: `Cross-card play! ${m1Name} gets Main Character Aura (+18 Opinion) & item custody; +6 Authority.`,
        tags: ['bold', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'generous']) - 4,
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          if (m1) {
            addTempTrait(m1, 'inspiring_aura', 3);
            addMemory(m1, `Loaned me ${equipment.name} from the Armory!`, 18, 5);
            assignItemCustody(state, equipment.name, m1.id);
          }
          return `You unlock the Armory rack and toss ${equipment.name} straight to ${m1Name}. Geared up and glowing, ${m1Name} handles ${spell.name} before lunch.`;
        },
      },
    });
  }

  // 3. Treasury Mana Rock / Treasure synergy
  const manaRock = findDeckSynergySpell(
    state,
    spell,
    usedIds,
    (s) => Boolean(s.functionTags?.includes('mana_rock') || s.functionTags?.includes('treasure')),
  );
  if (manaRock) {
    usedIds.add(manaRock.id);
    out.push({
      id: `synergy_treasury_${manaRock.id}`,
      kind: 'synergy',
      weight: 2.6,
      referencedCard: manaRock.name,
      choice: {
        special: 'Treasury Synergy',
        label: `Tap ${manaRock.name} from the Treasury to bankroll a painless fix`,
        sub: `Cross-card play! Gain Drunk on Treasure (3t), -8 Stress, ${m1Name} cheers (+14 Opinion).`,
        tags: ['greedy', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['greedy', 'generous']) - 8,
        run: () => {
          addTempTrait(cmdr, 'drunk_on_treasure', 3);
          state.authority = clamp(state.authority + 5, 0, 100);
          if (m1) addMemory(m1, `Bankrolled ${spell.name} using ${manaRock.name}`, 14, 4);
          return `Why argue politics when ${manaRock.name} prints mana on demand? You throw shiny Treasury surplus at ${spell.name} until every problem politely vanishes.`;
        },
      },
    });
  }

  // 4. Sanctum Edict / Tax synergy
  const edict = findDeckSynergySpell(
    state,
    spell,
    usedIds,
    (s) => Boolean(s.functionTags?.includes('tax_stax')) || getSpellWing(s) === 'sanctum',
  );
  if (edict) {
    usedIds.add(edict.id);
    out.push({
      id: `synergy_sanctum_${edict.id}`,
      kind: 'synergy',
      weight: 2.4,
      referencedCard: edict.name,
      choice: {
        special: 'Sanctum Synergy',
        label: `Cite ${edict.name} from the Castle Edicts as binding house law`,
        sub: `Cross-card play! +7 Authority, -6 Stress, Cautious/Perfectionist minions applaud.`,
        tags: ['lawful', 'cautious'],
        stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']) - 6,
        run: () => {
          state.authority = clamp(state.authority + 7, 0, 100);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('cautious') || m.permTraits.includes('perfectionist')),
            )
            .forEach((m) => addMemory(m, `Cited ${edict.name} like a true sovereign`, 12, 4));
          return `You tap the glowing wall tapestry of ${edict.name} and point to Subsection 4B. Even ${m2Name} drops their complaint rather than pay the paperwork tax.`;
        },
      },
    });
  }

  // 5. Grand Library Tutor / Card Draw synergy (prefer Library spells first for LORE.md consistency)
  const archive =
    findDeckSynergySpell(
      state,
      spell,
      usedIds,
      (s) =>
        getSpellWing(s) === 'library' &&
        Boolean(s.functionTags?.includes('tutor') || s.functionTags?.includes('card_draw')),
    ) ??
    findDeckSynergySpell(
      state,
      spell,
      usedIds,
      (s) => Boolean(s.functionTags?.includes('tutor') || s.functionTags?.includes('card_draw')),
    );
  if (archive) {
    usedIds.add(archive.id);
    out.push({
      id: `synergy_archive_${archive.id}`,
      kind: 'synergy',
      weight: 2.3,
      referencedCard: archive.name,
      choice: {
        special: 'Archive Synergy',
        label: `Cross-reference ${archive.name} in the Grand Library for a clever loophole`,
        sub: `Cross-card play! +6 Authority, -10 Stress, ${m2Name} respects the homework (+12 Opinion).`,
        tags: ['scheming', 'cautious'],
        stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']) - 10,
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          if (m2) addMemory(m2, `Found a genius ${archive.name} loophole`, 12, 4);
          return `Buried in the footnotes of ${archive.name} is an obscure timing clause that lets ${spell.name} resolve without a single singed curtain.`;
        },
      },
    });
  }

  return out;
}

function buildCommanderTraitCandidates(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  const { state, spell, m1, m2 } = ctx;
  const cmdr = state.commander;
  const m1Name = m1 ? m1.name : 'your nearest courtier';
  const m2Name = m2 ? m2.name : 'the court skeptic';
  const out: BonusChoiceCandidate[] = [];

  if (hasTrait(cmdr, 'greedy')) {
    out.push({
      id: 'trait_greedy',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Greedy Trait',
        label: `Sell front-row tickets to watch ${spell.name} unfold`,
        sub: 'Peak hustle! Gain Drunk on Treasure (3t), +5 Authority, -10 Stress.',
        tags: ['greedy'],
        stressDelta: -10,
        run: () => {
          addTempTrait(cmdr, 'drunk_on_treasure', 3);
          state.authority = clamp(state.authority + 5, 0, 100);
          return `You set up a velvet rope and charge two Treasure tokens for front-row seats to ${spell.name}. Capitalism wins again.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'perfectionist')) {
    out.push({
      id: 'trait_perfectionist',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Perfectionist Trait',
        label: `Pause ${spell.name} to color-code the stack and align every trigger to 90°`,
        sub: 'Immaculate sequencing! +8 Authority, -10 Stress, Stoic/Cautious minions nod (+10 Opinion).',
        tags: ['lawful', 'cautious'],
        stressDelta: -10,
        run: () => {
          state.authority = clamp(state.authority + 8, 0, 100);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('stoic') ||
                  m.permTraits.includes('cautious') ||
                  m.permTraits.includes('perfectionist')),
            )
            .forEach((m) => addMemory(m, `Color-coded ${spell.name} flawlessly`, 10, 4));
          return `You whip out a brass protractor and arrange every trigger of ${spell.name} in alphabetical order. Not a single missed trigger in the entire castle.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'pious')) {
    out.push({
      id: 'trait_pious',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Pious Trait',
        label: `Turn ${spell.name} into a solemn sermon on the sacred mana curve`,
        sub: '+7 Authority, -10 Stress, Honest/Loyal/Pious minions feel uplifted (+14 Opinion).',
        tags: ['lawful', 'honest'],
        stressDelta: -10,
        run: () => {
          state.authority = clamp(state.authority + 7, 0, 100);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('honest') ||
                  m.permTraits.includes('loyal') ||
                  m.permTraits.includes('pious')),
            )
            .forEach((m) => addMemory(m, `Inspired by ${spell.name} sermon`, 14, 5));
          return `You clasp your hands and preach the virtues of hitting land drops on time. Half the Great Hall gets misty-eyed while ${m2Name} quietly hides their mana rock.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'bloodthirsty')) {
    out.push({
      id: 'trait_bloodthirsty',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Bloodthirsty Trait',
        label: `Declare a surprise Combat Phase right in the middle of ${spell.name}`,
        sub: '+9 Authority, -10 Stress, Bloodthirsty/Reckless minions roar (+14 Opinion), Pacifists flinch.',
        tags: ['bold', 'cruel'],
        stressDelta: -10,
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          addTempTrait(cmdr, 'goaded', 2);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('bloodthirsty') || m.permTraits.includes('reckless')),
            )
            .forEach((m) => addMemory(m, `Surprise Combat Phase during ${spell.name}!`, 14, 4));
          state.minions
            .filter((m) => !m.sideboarded && m.permTraits.includes('pacifist'))
            .forEach((m) => addMemory(m, 'Turned a spell into a brawl', -10, 3));
          return `"Who cares what ${spell.name} says—DECLARE ATTACKERS!" Chairs fly, shields clash, and somehow the stack resolves in sheer terror of your battle cry.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'pacifist')) {
    out.push({
      id: 'trait_pacifist',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Pacifist Trait',
        label: `Host a cozy ceasefire tea over ${spell.name} ("Can't we all just ramp?")`,
        sub: 'Peak diplomacy! -14 Stress, all active minions gain +10 Opinion, you gain Unbothered & Vibing.',
        tags: ['generous', 'cautious'],
        stressDelta: -14,
        run: () => {
          addTempTrait(cmdr, 'vibing', 3);
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Peaceful ${spell.name} tea party`, 10, 4));
          return `You pour chamomile into mismatched goblets and hold up a tiny "Can't We All Just Ramp?" banner. Even ${m1Name} puts away their sharp objects.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'sadistic')) {
    out.push({
      id: 'trait_sadistic',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Sadistic Trait',
        label: `Resolve ${spell.name} one agonizing trigger at a time to watch ${m1Name} sweat`,
        sub: '+10 Authority, -12 Stress, Sadistic minions cackle, but ${m1Name} is rattled (-16 Opinion).',
        tags: ['cruel'],
        stressDelta: -12,
        run: () => {
          state.authority = clamp(state.authority + 10, 0, 100);
          if (m1) {
            addMemory(m1, `Tortured me with slow ${spell.name} triggers`, -16, 5);
            addTempTrait(m1, 'boardwipe_paranoid', 3);
          }
          return `You tap each mana source with theatrical slowness while maintaining unbroken eye contact with ${m1Name}. Deliciously cruel—and strangely relaxing for you.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'scheming')) {
    out.push({
      id: 'trait_scheming',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Scheming Trait',
        label: `Slip a secret rider clause into ${spell.name} while everyone argues`,
        sub: 'Mastermind move! +8 Authority, -10 Stress, gain Hexproof Ego (3t), slows active plots.',
        tags: ['scheming'],
        stressDelta: -10,
        run: () => {
          addTempTrait(cmdr, 'hexproof_ego', 3);
          state.authority = clamp(state.authority + 8, 0, 100);
          state.plots.forEach((p) => {
            p.progress = Math.max(0, p.progress - 18);
          });
          setCastleFlag(state, 'secret_rider_passed', true);
          return `While ${m1Name} and ${m2Name} bicker over ${spell.name}, you quietly slip a clause underneath granting yourself veto power over every secret meeting in the keep.`;
        },
      },
    });
  }

  if (hasTrait(cmdr, 'chaotic')) {
    out.push({
      id: 'trait_chaotic',
      kind: 'trait',
      weight: 2.4,
      choice: {
        special: 'Chaotic Trait',
        label: `Flip a coin to decide how ${spell.name} resolves—and ignore whichever side loses`,
        sub: 'Pure Rakdos/Izzet energy! -12 Stress, gain Greaves Zoomies or Main Character Aura, +6 Authority.',
        tags: ['chaotic', 'bold'],
        stressDelta: -12,
        run: () => {
          const heads = (ctx.rng ? ctx.rng() : Math.random()) < 0.5;
          addTempTrait(cmdr, heads ? 'inspiring_aura' : 'greaves_zoomies', 3);
          state.authority = clamp(state.authority + 6, 0, 100);
          if (m1) addMemory(m1, `Wild coin-flip ruling on ${spell.name}`, heads ? 14 : 6, 4);
          return heads
            ? `Heads! The coin bounces off a suit of armor, lands upright on a goblet, and ${spell.name} resolves with dazzling fireworks.`
            : `Tails! You shout "BEST TWO OUT OF THREE!" and sprint out of the hall before anyone can call a judge.`;
        },
      },
    });
  }

  return out;
}

function buildColorIdentityCandidate(
  color: ManaColor,
  ctx: BonusChoiceContext,
): BonusChoiceCandidate {
  const { state, spell, m1 } = ctx;
  const cmdr = state.commander;
  const m1Name = m1 ? m1.name : 'your courtier';

  switch (color) {
    case 'W':
      return {
        id: 'color_W',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{W} White Decree',
          label: `Invoke {W} Castle Charter to rally the 99 around ${spell.name}`,
          sub: 'White identity play! +6 Authority, all active minions gain +8 Opinion, -6 Stress.',
          tags: ['lawful', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'honest']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Unified the court with {W} order`, 8, 4));
            return `Sunlight pours through the stained glass as you invoke {W} law. Even the rowdiest minions straighten their collars while ${spell.name} resolves cleanly.`;
          },
        },
      };
    case 'U':
      return {
        id: 'color_U',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{U} Blue Mastery',
          label: `Leave {U}{U} mana conspicuously untapped while ${spell.name} sits on the stack`,
          sub: 'Blue identity play! Gain Hexproof Ego (3t), +7 Authority, -6 Stress.',
          tags: ['cautious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'scheming']) - 6,
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 7, 0, 100);
            return `You don't even cast anything—you just tap your fingers beside two gleaming {U} islands and ask, "Are you SURE you want to test that?" Nobody dares move.`;
          },
        },
      };
    case 'B':
      return {
        id: 'color_B',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{B} Black Ambition',
          label: `Pay a ruthless {B} toll to bend ${spell.name} entirely to your will`,
          sub: 'Black identity play! +10 Authority, gain Main Character Aura (3t), +6 Stress.',
          tags: ['ambitious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'scheming']) + 6,
          run: () => {
            addTempTrait(cmdr, 'inspiring_aura', 3);
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) addMemory(m1, `Chilled by your {B} ambition`, -6, 3);
            return `Greatness at any cost. Dark {B} runes flare around the throne, forcing ${spell.name} to obey your exact wording without a squeak of dissent.`;
          },
        },
      };
    case 'R':
      return {
        id: 'color_R',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{R} Red Impulse',
          label: `Channel pure {R} chaos and jam ${spell.name} at full speed`,
          sub: 'Red identity play! -10 Stress, +7 Authority, ${m1Name} cheers (+12 Opinion), risk Mildly On Fire.',
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Loved the {R} full-send energy!`, 12, 4);
            if ((ctx.rng ? ctx.rng() : Math.random()) < 0.35) {
              addTempTrait(cmdr, 'on_fire', 2);
              return `Zero hesitation, maximum {R} fireworks! ${spell.name} slams down with earth-shaking swagger—and your cape only catches fire a little bit.`;
            }
            addTempTrait(cmdr, 'greaves_zoomies', 2);
            return `No reading, no math, just pure {R} instinct! ${spell.name} resolves in a blaze of glory while ${m1Name} pumps both fists.`;
          },
        },
      };
    case 'G':
      return {
        id: 'color_G',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{G} Green Growth',
          label: `Pour {G} primal abundance into the Grounds until ${spell.name} feels tiny`,
          sub: 'Green identity play! Gain Unbothered & Vibing (3t), -10 Stress, ${m1Name} warms up (+12 Opinion).',
          tags: ['generous', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'bold']) - 10,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) addMemory(m1, `Shared {G} bounty during ${spell.name}`, 12, 4);
            return `Vines burst through the banquet floor bearing fresh fruit and absurd amounts of {G} mana. Every petty squabble over ${spell.name} melts away.`;
          },
        },
      };
    case 'C':
    default:
      return {
        id: 'color_C',
        kind: 'color',
        weight: 1.7,
        choice: {
          special: '{C} Colorless Logic',
          label: `Invoke cold {C} Eldrazi-grade logic—colored-mana drama is beneath you`,
          sub: 'Colorless identity play! Gain Hexproof Ego (3t), +8 Authority, -8 Stress.',
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 8,
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 8, 0, 100);
            return `You gaze through ${spell.name} with serene {C} geometric detachment. The court immediately stops arguing out of mild existential dread.`;
          },
        },
      };
  }
}

function buildColorIdentityCandidates(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  const colors = ctx.state.commander.colors.length > 0 ? ctx.state.commander.colors : (['C'] as ManaColor[]);
  const unique = [...new Set(colors)];
  return unique.map((c) => buildColorIdentityCandidate(c, ctx));
}

function buildCommanderStatCandidates(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  const { state, spell } = ctx;
  const cmdr = state.commander;
  const cStats = getEffectiveStats(cmdr);
  if (cStats.power.total < 5) return [];

  return [
    {
      id: 'stat_high_power',
      kind: 'stat',
      weight: 2.0,
      choice: {
        special: `Power ${cStats.power.total}`,
        label: `Flex your ${cStats.power.total}/${cStats.toughness.total} frame until ${spell.name} resolves in your favor`,
        sub: 'Pure combat clout! +9 Authority, Bloodthirsty/Reckless minions cheer.',
        tags: ['bold'],
        stressDelta: stressDeltaFor(cmdr, ['bold']),
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('bloodthirsty') || m.permTraits.includes('reckless')),
            )
            .forEach((m) => addMemory(m, 'Solved a spell by flexing!', 12, 4));
          return `The stack trembles under the sheer weight of your ${cStats.power.total}/${cStats.toughness.total} stat line and quietly resolves exactly the way you wanted.`;
        },
      },
    },
  ];
}

function buildCommanderAbilityCandidates(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  const { state, spell, m1 } = ctx;
  const cmdr = state.commander;
  const profile = getEntityProfile(cmdr);
  const hasAb = (tag: (typeof profile.abilityTags)[number]) => profile.abilityTags.includes(tag);
  const m1Name = m1 ? m1.name : 'your nearest courtier';
  const out: BonusChoiceCandidate[] = [];

  if (hasAb('flying')) {
    out.push({
      id: 'ability_flying',
      kind: 'ability',
      weight: 2.3,
      choice: {
        special: 'Flying',
        label: `Swoop down from the castle battlements to resolve ${spell.name} from high ground`,
        sub: 'Aerial clout! +8 Authority, -8 Stress, Flying minions cheer (+12 Opinion).',
        tags: ['bold'],
        stressDelta: stressDeltaFor(cmdr, ['bold']) - 8,
        run: () => {
          state.authority = clamp(state.authority + 8, 0, 100);
          state.minions
            .filter((m) => !m.sideboarded && getEntityProfile(m).abilityTags.includes('flying'))
            .forEach((m) => addMemory(m, `Dazzling Flying entrance during ${spell.name}!`, 12, 4));
          return `You glide cleanly over the bickering groundbound crowd, settle ${spell.name} with effortless altitude, and perch dramatically on the chandelier.`;
        },
      },
    });
  }

  if (hasAb('deathtouch')) {
    out.push({
      id: 'ability_deathtouch',
      kind: 'ability',
      weight: 2.3,
      choice: {
        special: 'Deathtouch',
        label: `Rest one lethal Deathtouch finger on ${spell.name} until everyone backs down`,
        sub: 'Instant intimidation! +9 Authority, gain Hexproof Ego (2t), slows active plots.',
        tags: ['cruel', 'cautious'],
        stressDelta: stressDeltaFor(cmdr, ['cruel', 'cautious']),
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          addTempTrait(cmdr, 'hexproof_ego', 2);
          state.plots.forEach((p) => {
            p.progress = Math.max(0, p.progress - 12);
          });
          return `You don't even raise your voice—just tap one venomous fingertip beside ${spell.name}. ${m1Name} immediately decides they have zero objections.`;
        },
      },
    });
  }

  if (hasAb('mana_dork')) {
    out.push({
      id: 'ability_mana_dork',
      kind: 'ability',
      weight: 2.3,
      choice: {
        special: 'Mana Dork',
        label: `Tap yourself early to bankroll ${spell.name} with spare {2} mana`,
        sub: 'Pure ramp work ethic! -8 Stress, +6 Authority, all active minions respect the hustle (+8 Opinion).',
        tags: ['humble', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 8,
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Sovereign tapped for mana themselves!`, 8, 4));
          return `You roll up your sleeves, tap sideways for pure mana, and pay ${spell.name} out of pocket. The entire 99 applauds your blue-collar leadership.`;
        },
      },
    });
  }

  if (hasAb('sac_outlet')) {
    out.push({
      id: 'ability_sac_outlet',
      kind: 'ability',
      weight: 2.3,
      choice: {
        special: 'Sac Outlet',
        label: `Casually glance toward your Sac Outlet until ${spell.name} resolves cleanly`,
        sub: 'Aristocrats energy! +9 Authority, Sadistic/Death-Trigger minions grin (+12 Opinion).',
        tags: ['cruel', 'scheming'],
        stressDelta: stressDeltaFor(cmdr, ['cruel', 'scheming']),
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          state.minions
            .filter(
              (m) =>
                !m.sideboarded &&
                (m.permTraits.includes('sadistic') ||
                  getEntityProfile(m).abilityTags.includes('death_trigger')),
            )
            .forEach((m) => addMemory(m, `Peak Aristocrats leverage on ${spell.name}`, 12, 4));
          return `Nobody wants to be sacrificed at instant speed. ${spell.name} settles in record time with zero backtalk.`;
        },
      },
    });
  }

  if (hasAb('indestructible')) {
    out.push({
      id: 'ability_indestructible',
      kind: 'ability',
      weight: 2.3,
      choice: {
        special: 'Indestructible',
        label: `Walk straight through ${spell.name} completely unbothered`,
        sub: 'Unshakeable! -12 Stress, +8 Authority, gain Unbothered & Vibing (3t).',
        tags: ['bold', 'cautious'],
        stressDelta: -12,
        run: () => {
          addTempTrait(cmdr, 'vibing', 3);
          state.authority = clamp(state.authority + 8, 0, 100);
          return `Sparks, explosions, and court drama bounce harmlessly off your Indestructible frame. ${m1Name} stares in jealous awe.`;
        },
      },
    });
  }

  if (hasAb('token_maker')) {
    out.push({
      id: 'ability_token_maker',
      kind: 'ability',
      weight: 2.2,
      choice: {
        special: 'Token Maker',
        label: `Summon a helpful swarm of 1/1 tokens to clean up ${spell.name}`,
        sub: 'Go wide! -10 Stress, +6 Authority, ${m1Name} laughs (+12 Opinion).',
        tags: ['chaotic', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['chaotic', 'generous']) - 10,
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          if (m1) addMemory(m1, `Swarmed ${spell.name} with tiny helpers!`, 12, 4);
          return `Twenty tiny tokens burst out of the cupboards carrying mops and clipboards, solving ${spell.name} in under a minute.`;
        },
      },
    });
  }

  if (hasAb('card_draw')) {
    out.push({
      id: 'ability_card_draw',
      kind: 'ability',
      weight: 2.2,
      choice: {
        special: 'Card Draw',
        label: `Out-value ${spell.name} by pulling three fresh scrolls from the Grand Library`,
        sub: 'Pure card advantage! +7 Authority, -8 Stress, gain Main Character Aura (2t).',
        tags: ['cautious', 'ambitious'],
        stressDelta: stressDeltaFor(cmdr, ['cautious', 'ambitious']) - 8,
        run: () => {
          addTempTrait(cmdr, 'inspiring_aura', 2);
          state.authority = clamp(state.authority + 7, 0, 100);
          return `Why panic over ${spell.name} when your hand is overflowing with answers from the Grand Library?`;
        },
      },
    });
  }

  return out;
}

export function collectBonusChoices(ctx: BonusChoiceContext): BonusChoiceCandidate[] {
  return [
    ...buildCrossCardSynergyCandidates(ctx),
    ...buildCommanderTraitCandidates(ctx),
    ...buildCommanderAbilityCandidates(ctx),
    ...buildColorIdentityCandidates(ctx),
    ...buildCommanderStatCandidates(ctx),
  ];
}

function pickWeightedCandidate(
  candidates: BonusChoiceCandidate[],
  rng: () => number,
): BonusChoiceCandidate | null {
  if (candidates.length === 0) return null;
  const total = candidates.reduce((sum, c) => sum + Math.max(0.01, c.weight), 0);
  let roll = rng() * total;
  for (const candidate of candidates) {
    roll -= Math.max(0.01, candidate.weight);
    if (roll <= 0) return candidate;
  }
  return candidates[candidates.length - 1];
}

export interface BonusChoiceInjectOptions {
  m1?: Entity;
  m2?: Entity;
  rng?: () => number;
  preferredKind?: BonusChoiceKind;
}

/**
 * Modular deck-, trait-, and color-aware bonus choice injector.
 * Enforces max 1 bonus choice per event and max 4 total choices.
 */
export function injectBonusChoice(
  state: GameState,
  spell: SpellCard,
  choices: EventChoice[],
  options: BonusChoiceInjectOptions = {},
): EventChoice[] {
  if (choices.length >= 4) return choices;
  if (choices.some((c) => Boolean(c.special))) return choices;

  const rng = options.rng ?? Math.random;
  const candidates = collectBonusChoices({
    state,
    spell,
    m1: options.m1,
    m2: options.m2,
    rng,
  });

  if (candidates.length === 0) return choices;

  const pool = options.preferredKind
    ? candidates.filter((c) => c.kind === options.preferredKind)
    : candidates;
  const effectivePool = pool.length > 0 ? pool : candidates;
  const picked = pickWeightedCandidate(effectivePool, rng);

  if (picked) {
    choices.push(picked.choice);
  }
  return choices;
}

export const injectCommanderBonusChoice = injectBonusChoice;
