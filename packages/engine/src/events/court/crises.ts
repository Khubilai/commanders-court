import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const CRISIS_EVENTS: EventDefinition[] = [
  {
    id: 'crisis_low_authority',
    wing: 'throne_room',
    source: 'crisis',
    cooldown: 4,
    baseWeight: 32,
    canTrigger: ({ state }) => state.authority < 35,
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const spell = getFallbackSpellCard(state, 'throne_room');

      const choices: EventChoice[] = [
        {
          label: `Deliver a thunderous Sovereign Decree from the Command Zone`,
          sub: `Authority +18, gain Hexproof Ego (3t), +10 Stress from sheer willpower.`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']) + 10,
          run: () => {
            state.authority = clamp(state.authority + 18, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Commanded the room in a crisis`, 10, 4);
            return `Your voice echoes off the vaulted ceiling! Minions immediately drop their "Interim Sol Ring" ballots and straighten into formation.`;
          },
        },
        {
          label: `Promise sweeping Court concessions to win back the 99`,
          sub: `Authority +10, all active minions gain +12 Opinion, Stress -8.`,
          tags: ['humble', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Listened to us during the Authority crisis`, 12, 5));
            return `A little humility goes a long way. ${m1Name} and ${m2Name} lower their pitchforks and sit back down to talk mana curves.`;
          },
        },
        {
          label: `Bribe the loudest agitators with an emergency Treasury payout`,
          sub: `Authority +14, ${m1Name} flips loyal (+16 Opinion), sets Emergency Bailout flag.`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 14, 0, 100);
            setCastleFlag(state, 'authority_bailout_paid', true);
            if (m1) {
              addMemory(m1, `Emergency Treasury payout!`, 16, 5);
              addTempTrait(m1, 'drunk_on_treasure', 2);
            }
            return `Nothing restores royal legitimacy quite like a heavy velvet bag of clinking Treasure dropped squarely on ${m1Name}'s desk.`;
          },
        },
      ];

      return {
        id: 'crisis_low_authority',
        wing: 'throne_room',
        source: 'crisis',
        featuredCard: makeFeaturedCardFromEntity(cmdr),
        spell,
        m1,
        m2,
        headline: `CRISIS: Rumors of a Command Zone Vacancy!`,
        body: `Your Authority has plunged to ${state.authority}! ${m1Name} is openly measuring the Throne Room chair with a tape measure while ${m2Name} asks if the deck can legally run two Sol Rings as co-Commanders instead. You must act NOW.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'crisis_high_stress',
    wing: 'throne_room',
    source: 'crisis',
    cooldown: 4,
    baseWeight: 32,
    canTrigger: ({ state }) => state.stress > 65,
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const spell = getFallbackSpellCard(state, 'throne_room');

      const choices: EventChoice[] = [
        {
          label: `Lock the Throne Room doors and take an emergency mental-health afternoon`,
          sub: `Stress -26, gain Unbothered & Vibing (3t), Authority -5.`,
          tags: ['cautious', 'humble'],
          stressDelta: -26,
          run: () => {
            state.authority = clamp(state.authority - 5, 0, 100);
            addTempTrait(cmdr, 'vibing', 3);
            return `You silence every chime, pour hot tea, and refuse to calculate a single combat trigger until sunset. Your blood pressure drops immediately.`;
          },
        },
        {
          label: `Vent wildly to ${m1Name} over an unhinged midnight snack run`,
          sub: `Stress -20, ${m1Name} bonds with you (+16 Opinion), you gain Combo Monologuing (2t).`,
          tags: ['chaotic', 'honest'],
          stressDelta: -20,
          run: () => {
            addTempTrait(cmdr, 'monologuing', 2);
            if (m1) addMemory(m1, `Heart-to-heart midnight vent session`, 16, 5);
            return `Over cold pie in the castle kitchen, you spill all your table frustrations to ${m1Name}—who nods sympathetically and agrees Blue players are the worst.`;
          },
        },
        {
          label: `Power through on pure royal stubbornness ("I'll sleep in the Graveyard!")`,
          sub: `Authority +10, Stress -8, gain Mildly On Fire (2t) from caffeine overload.`,
          tags: ['bold', 'ambitious'],
          stressDelta: -8,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'on_fire', 2);
            return `Your eye twitches heroically as you slam three fresh espresso shots and stare ${m2Name} into awed obedience.`;
          },
        },
      ];

      return {
        id: 'crisis_high_stress',
        wing: 'throne_room',
        source: 'crisis',
        featuredCard: makeFeaturedCardFromEntity(cmdr),
        spell,
        m1,
        m2,
        headline: `CRISIS: Commander Meltdown Imminent!`,
        body: `Your Stress has spiked to ${state.stress}! Every stack trigger sounds like nails on a chalkboard, ${m1Name} won't stop asking rules questions, and you just caught yourself trying to tap a candlestick for {1} mana. ${m2Name} nervously offers you a chamomile tea.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'crisis_imminent_plot',
    wing: 'great_hall',
    source: 'crisis',
    cooldown: 3,
    baseWeight: 34,
    canTrigger: ({ state }) => state.plots.some((p) => p.progress >= 60),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const urgentPlot = [...state.plots].sort((a, b) => b.progress - a.progress)[0];
      const leader = urgentPlot
        ? state.minions.find((m) => m.id === urgentPlot.leaderId && !m.sideboarded)
        : undefined;
      const loyalist = state.minions.find((m) => !m.sideboarded && m.id !== leader?.id);
      const leaderName = leader ? leader.name : 'a mutinous ringleader';
      const loyalistName = loyalist ? loyalist.name : 'your palace guard';
      const plotTitle = urgentPlot ? urgentPlot.title : 'a secret palace coup';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Kick open the war-room door and dismantle "${plotTitle}" on the spot!`,
          sub: `Crushes the plot completely! Authority +10, ${leaderName} gets Tapped Out (-12 Opinion), +8 Stress.`,
          tags: ['bold', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'lawful']) + 8,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            if (urgentPlot) {
              state.plots = state.plots.filter((p) => p.id !== urgentPlot.id);
            }
            if (leader) {
              addTempTrait(leader, 'tapped_out', 2);
              addMemory(leader, `Smashed my plot "${plotTitle}"`, -12, 4);
            }
            return `You slam the doors wide open mid-conspiracy! Secret charts scatter like confetti as "${plotTitle}" collapses in glorious embarrassment.`;
          },
        },
        {
          label: `Sit down privately with ${leaderName} and hear their grievances out`,
          sub: `${leaderName} warms up (+26 Opinion), slashes plot progress by 45%, Stress -6.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 6,
          run: () => {
            if (leader) addMemory(leader, `Heard my grievances before the coup`, 26, 6);
            if (urgentPlot) {
              urgentPlot.progress = Math.max(0, urgentPlot.progress - 45);
              if (urgentPlot.progress <= 10) {
                state.plots = state.plots.filter((p) => p.id !== urgentPlot.id);
              }
            }
            return `Turns out ${leaderName} mostly felt underappreciated after Turn 4. A candid chat over warm cider takes almost all the wind out of "${plotTitle}."`;
          },
        },
        {
          label: `Have ${loyalistName} slip fake instructions into the conspirators' notes`,
          sub: `Cuts plot progress by 35%, Authority +6, ${loyalistName} grins (+14 Opinion).`,
          tags: ['scheming', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'chaotic']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (urgentPlot) {
              urgentPlot.progress = Math.max(0, urgentPlot.progress - 35);
            }
            if (loyalist) addMemory(loyalist, `Sabotaged "${plotTitle}" from the inside!`, 14, 4);
            return `Thanks to ${loyalistName}'s forged memo, half the rebels show up to the coup in formal ballgowns holding casserole dishes.`;
          },
        },
      ];

      return {
        id: 'crisis_imminent_plot',
        wing: 'great_hall',
        source: 'crisis',
        featuredCard: makeFeaturedCardFromEntity(leader ?? cmdr),
        spell,
        m1: leader,
        m2: loyalist,
        headline: `CRISIS: "${plotTitle}" Reaches ${urgentPlot?.progress ?? 60}%!`,
        body: `Urgent intelligence from ${loyalistName}: ${leaderName}'s conspiracy—"${plotTitle}"—is perilously close to firing! Whispered pamphlets are circulating behind the Great Hall tapestries.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: leader, m2: loyalist }),
      };
    },
  },
  {
    id: 'crisis_dungeon_unrest',
    wing: 'dungeons',
    source: 'crisis',
    cooldown: 4,
    baseWeight: 26,
    canTrigger: ({ state }) => state.minions.some((m) => m.sideboarded),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const prisoner = state.minions.find((m) => m.sideboarded);
      const activeAlly = state.minions.find((m) => !m.sideboarded);
      const pName = prisoner ? prisoner.name : 'a benched minion';
      const aName = activeAlly ? activeAlly.name : 'the Great Hall chorus';
      const spell = getFallbackSpellCard(state, 'dungeons');

      const choices: EventChoice[] = [
        {
          label: `Grant ${pName} a royal pardon and bring them back to the Great Hall!`,
          sub: `Releases ${pName} from the Dungeons (+22 Opinion) & boosts Court morale (+6 Opinion).`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            if (prisoner) {
              prisoner.sideboarded = false;
              addMemory(prisoner, `Pardoned me from the Dungeons!`, 22, 6);
            }
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Merciful Dungeon pardon`, 6, 3));
            return `You turn the iron key and welcome ${pName} back upstairs with fresh bread. The tin-cup rattling immediately turns into cheers.`;
          },
        },
        {
          label: `Send down nicer pillows and board games—still benched, just comfier`,
          sub: `${aName} approves (+10 Opinion), Stress -6, Authority +4, keeps ${pName} benched.`,
          tags: ['cautious', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            setCastleFlag(state, 'cozy_dungeons', true);
            if (prisoner) addMemory(prisoner, `Upgraded my Dungeon cell with snacks`, 10, 4);
            if (activeAlly) addMemory(activeAlly, `Humane Time-Out Barracks`, 10, 4);
            return `Turns out the Dungeons only needed fluffy blankets and a chess set. ${pName} sends up a surprisingly polite thank-you note.`;
          },
        },
        {
          label: `Bang the Dungeon gate and remind everyone why the Sideboard exists!`,
          sub: `Authority +8, slows active plots, ${aName} gulps nervously (-8 Opinion).`,
          tags: ['cruel', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cruel', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 15);
            });
            if (activeAlly) addMemory(activeAlly, `Intimidated us with the Dungeons`, -8, 4);
            return `"Want to join ${pName} in the Sideboard?" Suddenly every creature in the Great Hall sits up with immaculate posture.`;
          },
        },
      ];

      return {
        id: 'crisis_dungeon_unrest',
        wing: 'dungeons',
        source: 'crisis',
        featuredCard: makeFeaturedCardFromEntity(prisoner ?? cmdr),
        spell,
        m1: activeAlly,
        m2: undefined,
        headline: `CRISIS: Tin-Cup Clatter from The Dungeons`,
        body: `Down in the Time-Out Barracks, benched minion ${pName} has been banging a pewter mug against the iron bars all morning chanting "UNTAP ME! UNTAP ME!" Upstairs, ${aName} nervously asks how long a sideboard sentence usually lasts.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: activeAlly }),
      };
    },
  },
];
