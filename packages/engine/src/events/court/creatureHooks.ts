import { entityHasAbility } from '../../creatureProfile.js';
import { isInGraveyard } from '../../graveyard.js';
import { addMemory, addTempTrait } from '../../mutations.js';
import { computeOpinion, opinionMoodLabel } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type {
  CourtEvent,
  CreatureEventContext,
  CreatureEventValence,
  Entity,
  EventChoice,
  EventDefinition,
  GameState,
} from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  stressDeltaFor,
} from '../helpers.js';

export const POSITIVE_OPINION_THRESHOLD = 25;
export const NEGATIVE_OPINION_THRESHOLD = -15;

export function getCreatureOpinionValence(opinionScore: number): CreatureEventValence | null {
  if (opinionScore >= POSITIVE_OPINION_THRESHOLD) return 'positive';
  if (opinionScore <= NEGATIVE_OPINION_THRESHOLD) return 'negative';
  return null;
}

function makeCreatureContext(
  state: GameState,
  entity: Entity,
  valence: CreatureEventValence,
): CreatureEventContext {
  const opinionScore = computeOpinion(entity, state.commander, state).score;
  const moodLabel = opinionMoodLabel(opinionScore).label;
  return {
    entityId: entity.id,
    entityName: entity.name,
    opinionScore,
    moodLabel,
    valence,
  };
}

function findOpinionMinion(
  state: GameState,
  mode: 'high' | 'low',
  threshold: number,
  preferred?: Entity,
  preferGraveyard = false,
): Entity | undefined {
  if (preferred && !preferred.sideboarded) {
    return preferred;
  }
  const active = state.minions.filter((m) => !m.sideboarded);
  const eligible = active
    .map((entity) => ({ entity, score: computeOpinion(entity, state.commander, state).score }))
    .filter(({ entity, score }) => {
      if (mode === 'high') return score >= threshold;
      if (preferGraveyard && isInGraveyard(entity) && score <= NEGATIVE_OPINION_THRESHOLD) {
        return true;
      }
      return score <= threshold;
    });

  if (eligible.length === 0) return undefined;

  if (preferGraveyard) {
    const gyMatch = eligible
      .filter((e) => isInGraveyard(e.entity))
      .sort((a, b) => a.score - b.score)[0];
    if (gyMatch) return gyMatch.entity;
  }

  eligible.sort((a, b) => (mode === 'high' ? b.score - a.score : a.score - b.score));
  return eligible[0].entity;
}

function opinionIntensityMultiplier(
  state: GameState,
  mode: 'high' | 'low',
  threshold: number,
): number {
  const actor = findOpinionMinion(state, mode, threshold);
  if (!actor) return 1;
  const score = computeOpinion(actor, state.commander, state).score;
  const abs = Math.abs(score);
  if (abs >= 70) return 1.7;
  if (abs >= 45) return 1.35;
  return 1.05;
}

function pickOtherActiveMinion(
  state: GameState,
  excludeId?: string,
  preferHostile = false,
): Entity | undefined {
  const others = state.minions.filter((m) => !m.sideboarded && m.id !== excludeId);
  if (others.length === 0) return undefined;
  if (preferHostile) {
    const plotLeader = state.plots
      .map((p) => others.find((m) => m.id === p.leaderId))
      .find(Boolean);
    if (plotLeader) return plotLeader;
    return [...others].sort(
      (a, b) =>
        computeOpinion(a, state.commander, state).score -
        computeOpinion(b, state.commander, state).score,
    )[0];
  }
  return others[0];
}

// ============================================================================
// POSITIVE CREATURE EVENTS (Favorable Opinion: Loyal Ally / Devoted Fanatic)
// ============================================================================

const creatureDevotedFanTribute: EventDefinition = {
  id: 'creature_devoted_fan_tribute',
  wing: 'great_hall',
  source: 'creature',
  cooldown: 4,
  baseWeight: 12,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'high', 35)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'high', 35),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const fan =
      findOpinionMinion(state, 'high', 35, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, fan?.id);
    const fName = fan ? fan.name : 'a devoted minion';
    const spell = getFallbackSpellCard(state, 'great_hall');

    let giftFlavor = 'artisanal mana-espresso and a hand-calligraphed ode to your mana curve';
    if (fan) {
      if (entityHasAbility(fan, 'treasure_maker')) {
        giftFlavor = 'a gleaming Treasury satchel of freshly minted Treasure tokens';
      } else if (entityHasAbility(fan, 'card_draw')) {
        giftFlavor = 'a rare illuminated scroll pulled straight from the Grand Library';
      } else if (entityHasAbility(fan, 'flying')) {
        giftFlavor = 'aerial scouting charts drawn from atop the highest castle battlements';
      } else if (entityHasAbility(fan, 'mana_dork')) {
        giftFlavor = 'double-shot turn-one mana-espresso tapped fresh at dawn';
      }
    }

    const choices: EventChoice[] = [
      {
        label: `Accept ${fName}'s glowing tribute with genuine gratitude`,
        sub: `Authority +7, Stress -12, ${fName} beams (+14 Opinion) & gets Main Character Aura.`,
        tags: ['generous', 'humble'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
        run: () => {
          state.authority = clamp(state.authority + 7, 0, 100);
          if (fan) {
            addMemory(fan, `Treasured my handmade tribute!`, 14, 5);
            addTempTrait(fan, 'inspiring_aura', 3);
          }
          return `${fName} practically floats three inches off the stone floor after you hang their hand-stitched mana banner right beside the Throne.`;
        },
      },
      {
        label: `Share the tribute platter with the whole Great Hall in ${fName}'s honor`,
        sub: `All active minions gain +8 Opinion, Stress -8, Authority +4.`,
        tags: ['loyal', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['loyal', 'generous']) - 8,
        run: () => {
          state.authority = clamp(state.authority + 4, 0, 100);
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Shared ${fName}'s glorious tribute`, 8, 4));
          return `A spontaneous celebration breaks out across the Court! Nothing beats loyal vibes.`;
        },
      },
      {
        label: `Ask ${fName} to quietly keep an ear out for whispers in the hallways`,
        sub: `Authority +6, slows active plots by 20%, ${fName} feels like a trusted confidant (+10 Opinion).`,
        tags: ['scheming', 'cautious'],
        stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']),
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          state.plots.forEach((p) => {
            p.progress = Math.max(0, p.progress - 20);
          });
          if (fan) addMemory(fan, `Trusted me with castle secrets`, 10, 4);
          return `${fName} salutes solemnly and immediately brings you two juicy rumors before dessert.`;
        },
      },
    ];

    const actor = fan ?? cmdr;
    return {
      id: 'creature_devoted_fan_tribute',
      wing: 'great_hall',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: fan ? makeCreatureContext(state, fan, 'positive') : undefined,
      spell,
      m1: fan,
      m2: other,
      headline: `Devoted Tribute from ${fName}`,
      body: `Absolutely beaming with loyalty, ${fName} approaches the dais carrying a freshly polished tribute basket—complete with ${giftFlavor}.`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: fan, m2: other }),
    };
  },
};

const creatureMoraleRally: EventDefinition = {
  id: 'creature_morale_rally',
  wing: 'great_hall',
  source: 'creature',
  cooldown: 4,
  baseWeight: 10,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) ||
    Boolean(findOpinionMinion(state, 'high', POSITIVE_OPINION_THRESHOLD)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'high', POSITIVE_OPINION_THRESHOLD),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const fan =
      findOpinionMinion(state, 'high', POSITIVE_OPINION_THRESHOLD, ctx.m1) ??
      state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, fan?.id);
    const fName = fan ? fan.name : 'an enthusiastic minion';
    const spell = getFallbackSpellCard(state, 'great_hall');

    const hypeDetail =
      fan && (entityHasAbility(fan, 'haste') || entityHasAbility(fan, 'lord_buffer'))
        ? `leaping atop the Great Hall table to pump up the entire 99's battle spirit`
        : `clinking a Sol Ring goblet and leading a boisterous chant about your impeccable mana curve`;

    const choices: EventChoice[] = [
      {
        label: `Hop up beside ${fName} and lead the whole Court in a victory chant`,
        sub: `Authority +8, Stress -10, all active minions +8 Opinion, ${fName} gets Unbothered & Vibing.`,
        tags: ['bold', 'dramatic'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'dramatic']) - 10,
        run: () => {
          state.authority = clamp(state.authority + 8, 0, 100);
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Roused by ${fName}'s Great Hall rally`, 8, 4));
          if (fan) addTempTrait(fan, 'vibing', 3);
          return `The rafters shake with cheers as ${fName} drops a flawless mic-drop speech on why nobody else at the table stands a chance!`;
        },
      },
      {
        label: `Channel ${fName}'s enthusiasm into crisp courtyard drills`,
        sub: `Authority +11, ${fName} gains Main Character Aura (+10 Opinion).`,
        tags: ['lawful', 'cautious'],
        stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
        run: () => {
          state.authority = clamp(state.authority + 11, 0, 100);
          if (fan) {
            addMemory(fan, `Led official courtyard drills for Commander`, 10, 4);
            addTempTrait(fan, 'inspiring_aura', 3);
          }
          return `${fName} hands out matching combat-step clipboards and turns spontaneous hype into razor-sharp discipline.`;
        },
      },
      {
        label: `Stay humble and reward the crowd with Treasury pastries`,
        sub: `Stress -12, all active minions +10 Opinion, ${fName} gets Drunk on Treasure.`,
        tags: ['generous', 'humble'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
        run: () => {
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Commander bought pastries after ${fName}'s rally`, 10, 4));
          if (fan) addTempTrait(fan, 'drunk_on_treasure', 3);
          return `Golden-dusted croissants fly across the banquet tables while ${fName} toasts your generosity.`;
        },
      },
    ];

    const actor = fan ?? cmdr;
    return {
      id: 'creature_morale_rally',
      wing: 'great_hall',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: fan ? makeCreatureContext(state, fan, 'positive') : undefined,
      spell,
      m1: fan,
      m2: other,
      headline: `Morale Rally: ${fName} Hypes Up the 99`,
      body: `Overflowing with pride in your reign, ${fName} rallies the Great Hall by ${hypeDetail}. Half the minions are already cheering for an encore!`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: fan, m2: other }),
    };
  },
};

const creatureSecretPlotIntel: EventDefinition = {
  id: 'creature_secret_plot_intel',
  wing: 'throne_room',
  source: 'creature',
  cooldown: 5,
  baseWeight: 9,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'high', 35)),
  weight: ({ state }) => {
    const base = opinionIntensityMultiplier(state, 'high', 35);
    return state.plots.length > 0 ? base * 1.5 : base;
  },
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const informant =
      findOpinionMinion(state, 'high', 35, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const suspect = pickOtherActiveMinion(state, informant?.id, true);
    const iName = informant ? informant.name : 'a loyal scout';
    const sName = suspect ? suspect.name : 'a suspicious corner of the 99';
    const spell = getFallbackSpellCard(state, 'throne_room');
    const activePlot = state.plots[0];

    const intelSubject = activePlot
      ? `secret meeting notes for "${activePlot.title}" tucked behind a Grand Library bookshelf`
      : `unflattering doodles of your Command Zone chair left near ${sName}'s locker`;

    const choices: EventChoice[] = [
      {
        label: `Act on ${iName}'s tip immediately and tighten Throne Room security`,
        sub: `Authority +9, slows all active plots by 35%, ${iName} beams (+14 Opinion) & gets Hexproof Ego.`,
        tags: ['cautious', 'scheming'],
        stressDelta: stressDeltaFor(cmdr, ['cautious', 'scheming']) - 4,
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          state.plots.forEach((p) => {
            p.progress = Math.max(0, p.progress - 35);
          });
          if (informant) {
            addMemory(informant, `Commander acted on my secret intel`, 14, 5);
            addTempTrait(informant, 'hexproof_ego', 3);
          }
          return `Before anyone can even untap, your guards sweep the corridors and completely derail the scheming. ${iName} beams like a master spymaster.`;
        },
      },
      {
        label: `Invite ${sName} for quiet tea instead of staging a crackdown`,
        sub: `${sName} warms up (+14 Opinion), Stress -8, ${iName} appreciates the tact (+8 Opinion).`,
        tags: ['honest', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 8,
        run: () => {
          if (suspect) addMemory(suspect, `Commander chose calm tea over a crackdown`, 14, 4);
          if (informant) addMemory(informant, `Used my tip-off wisely`, 8, 4);
          return `Disarmed by fresh chamomile tea and genuine diplomacy, ${sName} sheepishly drops the grumbling.`;
        },
      },
      {
        label: `Slip ${iName} a golden badge as your unofficial Master of Whispers`,
        sub: `Authority +6, ${iName} adores the promotion (+16 Opinion) & gets Drunk on Treasure.`,
        tags: ['ambitious', 'scheming'],
        stressDelta: stressDeltaFor(cmdr, ['ambitious', 'scheming']),
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          if (informant) {
            addMemory(informant, `Named unofficial Master of Whispers`, 16, 5);
            addTempTrait(informant, 'drunk_on_treasure', 3);
          }
          return `${iName} immediately buys a dramatic velvet cloak and starts taking notes on everyone's combat steps.`;
        },
      },
    ];

    const actor = informant ?? cmdr;
    return {
      id: 'creature_secret_plot_intel',
      wing: 'throne_room',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: informant ? makeCreatureContext(state, informant, 'positive') : undefined,
      spell,
      m1: informant,
      m2: suspect,
      headline: `Whispered Tip-Off from ${iName}`,
      body: `Slipping quietly into the Throne Room with a hooded lantern, devoted ${iName} leans in: they just uncovered ${intelSubject} and wanted you to hear it first.`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: informant, m2: suspect }),
    };
  },
};

const creatureTreasureWindfall: EventDefinition = {
  id: 'creature_treasure_windfall',
  wing: 'treasury',
  source: 'creature',
  cooldown: 5,
  baseWeight: 10,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'high', 30)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'high', 30),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const finder =
      findOpinionMinion(state, 'high', 30, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, finder?.id);
    const fName = finder ? finder.name : 'a loyal minion';
    const spell = getFallbackSpellCard(state, 'treasury');

    const choices: EventChoice[] = [
      {
        label: `Throw a glittering Treasury toast for the entire 99`,
        sub: `Stress -14, all active minions +9 Opinion, ${fName} gets Drunk on Treasure.`,
        tags: ['generous', 'chaotic'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 14,
        run: () => {
          state.minions
            .filter((m) => !m.sideboarded)
            .forEach((m) => addMemory(m, `Celebrated ${fName}'s Treasure windfall`, 9, 4));
          if (finder) addTempTrait(finder, 'drunk_on_treasure', 3);
          return `Every goblet in the castle overflows with sparkling mana-cider as ${fName} basks in thunderous applause!`;
        },
      },
      {
        label: `Deposit the gleaming cache straight into the Command Vault`,
        sub: `Authority +10, Stress -4, ${fName} proudly logs the haul (+10 Opinion).`,
        tags: ['greedy', 'lawful'],
        stressDelta: stressDeltaFor(cmdr, ['greedy', 'lawful']) - 4,
        run: () => {
          state.authority = clamp(state.authority + 10, 0, 100);
          if (finder) addMemory(finder, `Boosted the Command Vault reserves`, 10, 4);
          return `The Treasury ledger gleams in the black, and your Authority radiates across the realm.`;
        },
      },
      {
        label: `Insist ${fName} keeps half the pouch as a well-earned bonus`,
        sub: `Authority +5, ${fName} is over the moon (+20 Opinion) & gets Unbothered & Vibing.`,
        tags: ['generous', 'loyal'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 6,
        run: () => {
          state.authority = clamp(state.authority + 5, 0, 100);
          if (finder) {
            addMemory(finder, `Commander split the Treasure cache with me!`, 20, 5);
            addTempTrait(finder, 'vibing', 3);
          }
          return `${fName} clutches the jingling pouch with starry eyes: "Best Commander in the Multiverse, hands down."`;
        },
      },
    ];

    const actor = finder ?? cmdr;
    return {
      id: 'creature_treasure_windfall',
      wing: 'treasury',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: finder ? makeCreatureContext(state, finder, 'positive') : undefined,
      spell,
      m1: finder,
      m2: other,
      headline: `Treasury Windfall: ${fName} Strikes Gold`,
      body: `Inspired by your leadership, ${fName} stayed late organizing the Treasury vaults and uncovered a forgotten satchel of gleaming Treasure tokens—bringing it straight to your desk without skimming a single {1}!`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: finder, m2: other }),
    };
  },
};

const creatureCourtyardSerenade: EventDefinition = {
  id: 'creature_courtyard_serenade',
  wing: 'grounds',
  source: 'creature',
  cooldown: 5,
  baseWeight: 9,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) ||
    Boolean(findOpinionMinion(state, 'high', POSITIVE_OPINION_THRESHOLD)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'high', POSITIVE_OPINION_THRESHOLD),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const bard =
      findOpinionMinion(state, 'high', POSITIVE_OPINION_THRESHOLD, ctx.m1) ??
      state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, bard?.id);
    const bName = bard ? bard.name : 'an admiring minion';
    const spell = getFallbackSpellCard(state, 'grounds');

    const choices: EventChoice[] = [
      {
        label: `Step onto the balcony and give ${bName} a standing ovation`,
        sub: `Stress -14, Authority +6, both you and ${bName} get Unbothered & Vibing (+14 Opinion).`,
        tags: ['generous', 'dramatic'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'dramatic']) - 14,
        run: () => {
          state.authority = clamp(state.authority + 6, 0, 100);
          addTempTrait(cmdr, 'vibing', 2);
          if (bard) {
            addMemory(bard, `Standing ovation for my courtyard ballad!`, 14, 5);
            addTempTrait(bard, 'vibing', 3);
          }
          return `Warm lantern light glows over the Castle Grounds while ${bName} takes three ecstatic bows.`;
        },
      },
      {
        label: `Call down for an encore verse roasting blue counterspell players`,
        sub: `Authority +9, Stress -8, ${bName} grins wildly (+12 Opinion).`,
        tags: ['bold', 'chaotic'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) - 8,
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          if (bard) addMemory(bard, `Commander loved my counterspell roast verse`, 12, 4);
          return `The entire courtyard erupts in laughter at the chorus about holding up two islands and passing turn!`;
        },
      },
      {
        label: `Send down a velvet double-sleeve gift box as a quiet thank-you`,
        sub: `Authority +4, ${bName} gains Main Character Aura (+16 Opinion).`,
        tags: ['humble', 'loyal'],
        stressDelta: stressDeltaFor(cmdr, ['humble', 'loyal']) - 6,
        run: () => {
          state.authority = clamp(state.authority + 4, 0, 100);
          if (bard) {
            addMemory(bard, `Gifted me deluxe foil sleeves for my ballad`, 16, 5);
            addTempTrait(bard, 'inspiring_aura', 3);
          }
          return `${bName} slides into fresh matte-gold sleeves and swears eternal devotion to your decklist.`;
        },
      },
    ];

    const actor = bard ?? cmdr;
    return {
      id: 'creature_courtyard_serenade',
      wing: 'grounds',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: bard ? makeCreatureContext(state, bard, 'positive') : undefined,
      spell,
      m1: bard,
      m2: other,
      headline: `Courtyard Ballad by ${bName}`,
      body: `Beneath the evening banners on the Castle Grounds, admiring ${bName} has tuned a battered lute to perform an earnest, delightfully off-key ballad celebrating ${cmdr.name}'s finest turn-four victories.`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: bard, m2: other }),
    };
  },
};

// ============================================================================
// NEGATIVE CREATURE EVENTS (Unfavorable Opinion: Grumbling / Furious / Mutinous)
// ============================================================================

const creatureHostileGrievance: EventDefinition = {
  id: 'creature_hostile_grievance',
  wing: 'great_hall',
  source: 'creature',
  cooldown: 4,
  baseWeight: 12,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'low', -20)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'low', -20),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const critic =
      findOpinionMinion(state, 'low', -20, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, critic?.id);
    const cName = critic ? critic.name : 'a furious minion';
    const spell = getFallbackSpellCard(state, 'great_hall');

    let complaintFlavor = 'doing all the heavy lifting in this 99';
    if (critic) {
      if (isInGraveyard(critic)) {
        complaintFlavor = 'getting sent straight down to the Crypts at 0 toughness while you just shrugged';
      } else if (entityHasAbility(critic, 'mana_dork')) {
        complaintFlavor = 'getting tapped sideways every single turn since Turn 1 with zero overtime pay';
      } else if (
        entityHasAbility(critic, 'death_trigger') ||
        entityHasAbility(critic, 'graveyard_recursion')
      ) {
        complaintFlavor = 'being treated like disposable Crypt fodder for your Aristocrats loops';
      } else if (entityHasAbility(critic, 'deathtouch')) {
        complaintFlavor = 'having to chump-block giant dragons just because they have Deathtouch';
      } else if (entityHasAbility(critic, 'defender')) {
        complaintFlavor = 'standing motionless at the drawbridge while everyone else goes on adventures';
      }
    }

    const choices: EventChoice[] = [
      {
        label: `Hear ${cName} out calmly and offer a genuine olive branch`,
        sub: `${cName} softens (+22 Opinion), Stress -6, Authority -2.`,
        tags: ['honest', 'humble'],
        stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 6,
        run: () => {
          state.authority = clamp(state.authority - 2, 0, 100);
          if (critic) addMemory(critic, `Actually listened to my grievance`, 22, 5);
          return `You pull up a chair and let ${cName} vent uninterrupted. Halfway through, their glare melts into a reluctant nod.`;
        },
      },
      {
        label: `Shut down the outburst in front of the whole Great Hall`,
        sub: `Authority +8, ${cName} seethes (-14 Opinion) & gets Goaded.`,
        tags: ['bold', 'cruel'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']),
        run: () => {
          state.authority = clamp(state.authority + 8, 0, 100);
          if (critic) {
            addMemory(critic, `Humiliated me during my grievance`, -14, 5);
            addTempTrait(critic, 'goaded', 2);
          }
          return `Your sharp gavel silences the hall immediately. Nobody interrupts the Sovereign—though ${cName}'s jaw clenches hard enough to crack marble.`;
        },
      },
      {
        label: `Toss ${cName} a shiny Treasure token and tell them to take the afternoon off`,
        sub: `${cName} grumbles less (+14 Opinion) & gets Vibing; Stress -8.`,
        tags: ['greedy', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['greedy', 'generous']) - 8,
        run: () => {
          if (critic) {
            addMemory(critic, `Paid off my grievance with Treasure`, 14, 4);
            addTempTrait(critic, 'vibing', 2);
          }
          return `${cName} catches the spinning gold coin mid-air, mutters "fine, whatever," and heads straight for the sunny courtyard.`;
        },
      },
    ];

    const actor = critic ?? cmdr;
    return {
      id: 'creature_hostile_grievance',
      wing: 'great_hall',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: critic ? makeCreatureContext(state, critic, 'negative') : undefined,
      spell,
      m1: critic,
      m2: other,
      headline: `Public Grievance: ${cName} Calls Out the Throne`,
      body: `Fed up with recent rulings, ${cName} slaps a crumpled list of complaints right onto the Great Hall banquet table and demands to know why they're ${complaintFlavor}.`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: critic, m2: other }),
    };
  },
};

const creatureManaBaseSlowdown: EventDefinition = {
  id: 'creature_mana_base_slowdown',
  wing: 'grounds',
  source: 'creature',
  cooldown: 4,
  baseWeight: 10,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) ||
    Boolean(findOpinionMinion(state, 'low', NEGATIVE_OPINION_THRESHOLD)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'low', NEGATIVE_OPINION_THRESHOLD),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const striker =
      findOpinionMinion(state, 'low', NEGATIVE_OPINION_THRESHOLD, ctx.m1) ??
      state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, striker?.id);
    const sName = striker ? striker.name : 'a disgruntled minion';
    const spell = getFallbackSpellCard(state, 'grounds');

    const choices: EventChoice[] = [
      {
        label: `Grant ${sName} a fair untap break and adjust courtyard shifts`,
        sub: `Authority -4, Stress -6, ${sName} cools down (+18 Opinion) & shakes off Overworked.`,
        tags: ['generous', 'honest'],
        stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 6,
        run: () => {
          state.authority = clamp(state.authority - 4, 0, 100);
          if (striker) {
            striker.tempTraits = striker.tempTraits.filter((t) => t.id !== 'overworked');
            addMemory(striker, `Granted fair untap shift breaks`, 18, 5);
          }
          return `${sName} puts away the tiny picket sign, stretches happily, and gets the mana-lines flowing smoothly again.`;
        },
      },
      {
        label: `Order ${sName} back to work immediately—no slacking on your watch`,
        sub: `Authority +8, Stress +10, ${sName} seethes (-12 Opinion) & feels Overworked.`,
        tags: ['bold', 'cruel'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']) + 10,
        run: () => {
          state.authority = clamp(state.authority + 8, 0, 100);
          if (striker) {
            addMemory(striker, `Forced me through a mana-base slowdown`, -12, 4);
            addTempTrait(striker, 'overworked', 3);
          }
          return `Your stern decree snaps everyone back into line, though ${sName} mutters dark curses under every single tap.`;
        },
      },
      {
        label: `Bring out hot spiced cider and defuse the slowdown with humor`,
        sub: `Authority +2, Stress -6, ${sName} lightens up (+10 Opinion) & gets Unbothered & Vibing.`,
        tags: ['humble', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 6,
        run: () => {
          state.authority = clamp(state.authority + 2, 0, 100);
          if (striker) {
            addMemory(striker, `Defused my slowdown with hot cider`, 10, 4);
            addTempTrait(striker, 'vibing', 2);
          }
          return `Nobody can keep a straight face while sipping cinnamon mana-cider. ${sName} reluctantly cracks a grin.`;
        },
      },
    ];

    const actor = striker ?? cmdr;
    return {
      id: 'creature_mana_base_slowdown',
      wing: 'grounds',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: striker ? makeCreatureContext(state, striker, 'negative') : undefined,
      spell,
      m1: striker,
      m2: other,
      headline: `Mana-Base Slowdown: ${sName} Works to Rule`,
      body: `Grumbling over your recent decisions, ${sName} has begun tapping agonizingly slowly on the Castle Grounds, alphabetizing basic lands mid-main-phase, and insisting on reading every piece of reminder text out loud.`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: striker, m2: other }),
    };
  },
};

const creaturePettySabotage: EventDefinition = {
  id: 'creature_petty_sabotage',
  wing: 'armory',
  source: 'creature',
  cooldown: 5,
  baseWeight: 10,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'low', -20)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'low', -20),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const prankster =
      findOpinionMinion(state, 'low', -20, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, prankster?.id);
    const pName = prankster ? prankster.name : 'a resentful minion';
    const spell = getFallbackSpellCard(state, 'armory');

    const choices: EventChoice[] = [
      {
        label: `Laugh off the prank and disarm ${pName} with good humor`,
        sub: `Authority -4, Stress -10, ${pName} is stunned & warms up (+16 Opinion); you get Vibing.`,
        tags: ['humble', 'chaotic'],
        stressDelta: stressDeltaFor(cmdr, ['humble', 'chaotic']) - 10,
        run: () => {
          state.authority = clamp(state.authority - 4, 0, 100);
          addTempTrait(cmdr, 'vibing', 2);
          if (prankster) addMemory(prankster, `Took my sabotage prank like a champ`, 16, 4);
          return `You peel the "Does Not Untap" sticky note off your throne, stick it on your mug, and wink. ${pName}'s whole grudge fizzles on the spot.`;
        },
      },
      {
        label: `March into the Armory and demand a public apology`,
        sub: `Authority +9, Stress +8, ${pName} fumes (-14 Opinion) & gets Tapped Out.`,
        tags: ['lawful', 'bold'],
        stressDelta: stressDeltaFor(cmdr, ['lawful', 'bold']) + 8,
        run: () => {
          state.authority = clamp(state.authority + 9, 0, 100);
          if (prankster) {
            addMemory(prankster, `Made me apologize publicly for my prank`, -14, 5);
            addTempTrait(prankster, 'tapped_out', 2);
          }
          return `${pName} mutters a painfully stiff apology while scrubbing decaf stains off the Armory shields.`;
        },
      },
      {
        label: `Prank ${pName} right back by swapping their boots for squeaky slippers`,
        sub: `Authority +4, ${pName} gets Goaded (+8 Opinion if Chaotic/Reckless, else -10).`,
        tags: ['chaotic', 'scheming'],
        stressDelta: stressDeltaFor(cmdr, ['chaotic', 'scheming']) - 4,
        run: () => {
          state.authority = clamp(state.authority + 4, 0, 100);
          const respectsPrank =
            prankster &&
            (prankster.permTraits.includes('chaotic') || prankster.permTraits.includes('reckless'));
          if (prankster) {
            addMemory(
              prankster,
              respectsPrank ? `Hilarious counter-prank!` : `Petty Commander retaliation`,
              respectsPrank ? 8 : -10,
              4,
            );
            addTempTrait(prankster, 'goaded', 2);
          }
          return respectsPrank
            ? `Every squeak down the hall makes ${pName} burst out laughing: "Okay, fair play, boss!"`
            : `${pName} squeaks furiously down three flights of stairs, swearing vengeance.`;
        },
      },
    ];

    const actor = prankster ?? cmdr;
    return {
      id: 'creature_petty_sabotage',
      wing: 'armory',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: prankster ? makeCreatureContext(state, prankster, 'negative') : undefined,
      spell,
      m1: prankster,
      m2: other,
      headline: `Petty Sabotage: ${pName} Strikes the Armory`,
      body: `Someone replaced the Command Zone espresso with decaf, tangled all the Armory straps into knots, and taped a "Does Not Untap" note onto your throne—and three witnesses saw grumpy ${pName} darting down the corridor!`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: prankster, m2: other }),
    };
  },
};

const creatureRumorMill: EventDefinition = {
  id: 'creature_rumor_mill',
  wing: 'library',
  source: 'creature',
  cooldown: 5,
  baseWeight: 10,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'low', -25)),
  weight: ({ state }) => opinionIntensityMultiplier(state, 'low', -25),
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const gossiper =
      findOpinionMinion(state, 'low', -25, ctx.m1) ?? state.minions.find((m) => !m.sideboarded);
    const listener = pickOtherActiveMinion(state, gossiper?.id);
    const gName = gossiper ? gossiper.name : 'a bitter minion';
    const lName = listener ? listener.name : 'half the Court';
    const spell = getFallbackSpellCard(state, 'library');

    const choices: EventChoice[] = [
      {
        label: `Host an open-door Grand Library Q&A to calm the 99`,
        sub: `Authority +4, Stress -8, ${lName} & ${gName} both relax (+12 Opinion each).`,
        tags: ['honest', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 8,
        run: () => {
          state.authority = clamp(state.authority + 4, 0, 100);
          if (listener) addMemory(listener, `Reassured by open-door decklist Q&A`, 12, 4);
          if (gossiper) addMemory(gossiper, `Commander addressed my deck-cut worries`, 12, 4);
          return `You lay out the sleeved decklist openly on the lectern, proving nobody is being cut for shiny Maybe Castle proxies. Even ${gName} looks relieved.`;
        },
      },
      {
        label: `Publicly denounce ${gName}'s rumor-mongering as baseless nonsense`,
        sub: `Authority +10, ${lName} trusts you (+8 Opinion), ${gName} seethes (-16 Opinion) & gets Combo Monologuing.`,
        tags: ['bold', 'lawful'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'lawful']) + 6,
        run: () => {
          state.authority = clamp(state.authority + 10, 0, 100);
          if (listener) addMemory(listener, `Commander shut down nasty rumors`, 8, 4);
          if (gossiper) {
            addMemory(gossiper, `Publicly called out as a rumor-monger`, -16, 5);
            addTempTrait(gossiper, 'monologuing', 3);
          }
          return `Your crisp rebuttal wins back the Grand Library crowd, leaving ${gName} muttering frantic conspiracy math in the corner.`;
        },
      },
      {
        label: `Cut a quiet backroom deal to get ${gName} back on your side`,
        sub: `Authority +2, Stress +6, ${gName} happily drops the gossip (+20 Opinion).`,
        tags: ['scheming', 'greedy'],
        stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']) + 6,
        run: () => {
          state.authority = clamp(state.authority + 2, 0, 100);
          if (gossiper) addMemory(gossiper, `Struck a private accord with Commander`, 20, 5);
          return `One discreet handshake and a guaranteed turn-three curve slot later, ${gName} becomes your loudest defender.`;
        },
      },
    ];

    const actor = gossiper ?? cmdr;
    return {
      id: 'creature_rumor_mill',
      wing: 'library',
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: gossiper ? makeCreatureContext(state, gossiper, 'negative') : undefined,
      spell,
      m1: gossiper,
      m2: listener,
      headline: `Grand Library Rumor Mill: ${gName} Spreads Panic`,
      body: `Bitter ${gName} has been cornering ${lName} between the Grand Library stacks, whispering loudly that you're secretly browsing upgrades in the Maybe Castle to cut half the roster!`,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: gossiper, m2: listener }),
    };
  },
};

const creatureCryptsUltimatum: EventDefinition = {
  id: 'creature_crypts_ultimatum',
  wing: 'crypts',
  source: 'creature',
  cooldown: 5,
  baseWeight: 11,
  canTrigger: ({ state, m1 }) =>
    Boolean(m1 && !m1.sideboarded) || Boolean(findOpinionMinion(state, 'low', -30, undefined, true)),
  weight: ({ state }) => {
    const actor = findOpinionMinion(state, 'low', -30, undefined, true);
    if (actor && isInGraveyard(actor)) return 1.9;
    return opinionIntensityMultiplier(state, 'low', -30);
  },
  build: (ctx) => {
    const { state } = ctx;
    const cmdr = state.commander;
    const rebel =
      findOpinionMinion(state, 'low', -30, ctx.m1, true) ??
      state.minions.find((m) => !m.sideboarded);
    const other = pickOtherActiveMinion(state, rebel?.id);
    const rName = rebel ? rebel.name : 'a mutinous minion';
    const inCrypts = Boolean(rebel && isInGraveyard(rebel));
    const wing = inCrypts ? 'crypts' : 'great_hall';
    const spell = getFallbackSpellCard(state, wing);

    const bodyText = inCrypts
      ? `Shouting straight up the stone staircase from the Crypts—still fuming about hitting 0 toughness—${rName} delivers a scorching ultimatum: guarantee better protection from the Throne, or they're rallying a full Crypts boycott!`
      : `Pushed past the breaking point, furious ${rName} storms into the Great Hall with a dramatic ultimatum: "Change how you run this 99 right now, ${cmdr.name}, or watch what happens next turn!"`;

    const choices: EventChoice[] = [
      {
        label: `Grant real concessions and promise to protect ${rName}`,
        sub: `Authority -6, Stress -10, ${rName} feels heard (+24 Opinion) & calms any personal plot (-30%).`,
        tags: ['humble', 'generous'],
        stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 10,
        run: () => {
          state.authority = clamp(state.authority - 6, 0, 100);
          if (rebel) {
            addMemory(rebel, `Commander honored my ultimatum`, 24, 5);
            state.plots.forEach((p) => {
              if (p.leaderId === rebel.id) {
                p.progress = Math.max(0, p.progress - 30);
              }
            });
          }
          return `Taking a deep breath, you meet ${rName} halfway. The tension snaps—and the threatened walkout dissolves on the spot.`;
        },
      },
      {
        label: `Refuse to blink—remind ${rName} who owns the Command Zone`,
        sub: `Authority +10, Stress +12, ${rName} rages (-16 Opinion) & gets Goaded.`,
        tags: ['bold', 'cruel'],
        stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']) + 12,
        run: () => {
          state.authority = clamp(state.authority + 10, 0, 100);
          if (rebel) {
            addMemory(rebel, `Rejected my ultimatum outright`, -16, 5);
            addTempTrait(rebel, 'goaded', 3);
          }
          return `"I am the Commander here," you thunder. The Court freezes in awe—while ${rName} storms off plotting payback.`;
        },
      },
      {
        label: `Offer a face-saving compromise and a gleaming Treasury retainer`,
        sub: `Authority -2, Stress -4, ${rName} accepts (+14 Opinion) & gets Drunk on Treasure.`,
        tags: ['scheming', 'greedy'],
        stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']) - 4,
        run: () => {
          state.authority = clamp(state.authority - 2, 0, 100);
          if (rebel) {
            addMemory(rebel, `Accepted a gleaming compromise`, 14, 4);
            addTempTrait(rebel, 'drunk_on_treasure', 3);
          }
          return `A crisp handshake and a hefty Treasure pouch turn a looming mutiny into an uneasy truce.`;
        },
      },
    ];

    const actor = rebel ?? cmdr;
    return {
      id: 'creature_crypts_ultimatum',
      wing,
      source: 'creature',
      featuredCard: makeFeaturedCardFromEntity(actor),
      creatureContext: rebel ? makeCreatureContext(state, rebel, 'negative') : undefined,
      spell,
      m1: rebel,
      m2: other,
      headline: inCrypts
        ? `Crypts Ultimatum: ${rName} Demands Justice`
        : `Court Ultimatum: ${rName} Threatens a Walkout`,
      body: bodyText,
      choices: injectCommanderBonusChoice(state, spell, choices, { m1: rebel, m2: other }),
    };
  },
};

export const POSITIVE_CREATURE_EVENTS: EventDefinition[] = [
  creatureDevotedFanTribute,
  creatureMoraleRally,
  creatureSecretPlotIntel,
  creatureTreasureWindfall,
  creatureCourtyardSerenade,
];

export const NEGATIVE_CREATURE_EVENTS: EventDefinition[] = [
  creatureHostileGrievance,
  creatureManaBaseSlowdown,
  creaturePettySabotage,
  creatureRumorMill,
  creatureCryptsUltimatum,
];

/**
 * Full pool of opinion-driven Creature Events.
 * Ordered with `creature_devoted_fan_tribute` and `creature_hostile_grievance` first
 * for deterministic compatibility, followed by the expanded positive and negative pools.
 */
export const CREATURE_HOOK_EVENTS: EventDefinition[] = [
  creatureDevotedFanTribute,
  creatureHostileGrievance,
  creatureMoraleRally,
  creatureSecretPlotIntel,
  creatureTreasureWindfall,
  creatureCourtyardSerenade,
  creatureManaBaseSlowdown,
  creaturePettySabotage,
  creatureRumorMill,
  creatureCryptsUltimatum,
];

export const CREATURE_EVENTS: EventDefinition[] = CREATURE_HOOK_EVENTS;

export interface SelectCreatureEventOptions {
  valence?: CreatureEventValence;
  rng?: () => number;
}

export interface SelectedCreatureCandidate {
  entity: Entity;
  opinionScore: number;
  valence: CreatureEventValence;
}

/**
 * Picks an active (non-sideboarded) creature with strong positive or negative opinion
 * toward the Commander, weighted by opinion intensity so devoted fans and furious rivals
 * naturally step into the spotlight.
 */
export function selectCreatureForEvent(
  state: GameState,
  options: SelectCreatureEventOptions = {},
): SelectedCreatureCandidate | null {
  const active = state.minions.filter((m) => !m.sideboarded);
  const candidates: Array<SelectedCreatureCandidate & { weight: number }> = [];

  for (const entity of active) {
    const opinionScore = computeOpinion(entity, state.commander, state).score;
    const valence = getCreatureOpinionValence(opinionScore);
    if (!valence) continue;
    if (options.valence && valence !== options.valence) continue;

    // Stronger feelings (Devoted Fanatic / Furious Rival / Crypts grudge) get higher spotlight weight
    const cryptsBoost = valence === 'negative' && isInGraveyard(entity) ? 20 : 0;
    const weight = 10 + Math.abs(opinionScore) + cryptsBoost;
    candidates.push({ entity, opinionScore, valence, weight });
  }

  if (candidates.length === 0) return null;

  const rng = options.rng ?? Math.random;
  const total = candidates.reduce((sum, c) => sum + c.weight, 0);
  let roll = rng() * total;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) {
      return { entity: c.entity, opinionScore: c.opinionScore, valence: c.valence };
    }
  }
  const last = candidates[candidates.length - 1];
  return { entity: last.entity, opinionScore: last.opinionScore, valence: last.valence };
}

export interface BuildCreatureEventOptions {
  valence?: CreatureEventValence;
  rng?: () => number;
}

/**
 * Generates an opinion-driven Creature Event for a specific active creature (or an
 * automatically selected opinionated creature from the Court).
 * Favorable opinion -> Positive Creature Event; Unfavorable opinion -> Negative Creature Event.
 */
export function buildCreatureEvent(
  state: GameState,
  creature?: Entity | null,
  options: BuildCreatureEventOptions = {},
): CourtEvent | null {
  let target: Entity;
  let valence: CreatureEventValence;

  if (creature) {
    if (creature.sideboarded) return null;
    const opinionScore = computeOpinion(creature, state.commander, state).score;
    const inferred = options.valence ?? getCreatureOpinionValence(opinionScore);
    if (!inferred) return null;
    target = creature;
    valence = inferred;
  } else {
    const picked = selectCreatureForEvent(state, options);
    if (!picked) return null;
    target = picked.entity;
    valence = picked.valence;
  }

  const pool = valence === 'positive' ? POSITIVE_CREATURE_EVENTS : NEGATIVE_CREATURE_EVENTS;
  const offCooldown = pool.filter((def) => {
    const lastTurn = state.eventHistory?.[def.id];
    return lastTurn === undefined || state.turn - lastTurn >= def.cooldown;
  });
  const candidates = offCooldown.length > 0 ? offCooldown : pool;
  const unseen = candidates.filter((d) => state.eventHistory?.[d.id] === undefined);
  const effective = unseen.length > 0 ? unseen : candidates;

  const rng = options.rng ?? Math.random;
  const total = effective.reduce((sum, d) => sum + Math.max(0.1, d.baseWeight), 0);
  let roll = rng() * total;
  let chosen = effective[effective.length - 1];
  for (const def of effective) {
    roll -= Math.max(0.1, def.baseWeight);
    if (roll <= 0) {
      chosen = def;
      break;
    }
  }

  const built = chosen.build({ state, m1: target });
  return {
    ...built,
    source: 'creature',
    m1: target,
    featuredCard: makeFeaturedCardFromEntity(target),
    creatureContext: makeCreatureContext(state, target, valence),
  };
}
