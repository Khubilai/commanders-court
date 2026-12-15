import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getActiveCastlePolicyNote,
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  queueFollowUp,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const COURT_OFFICE_EVENTS: EventDefinition[] = [
  {
    id: 'court_office_lieutenant',
    wing: 'throne_room',
    source: 'court',
    cooldown: 4,
    baseWeight: 13,
    canTrigger: ({ state }) =>
      state.minions.some((m) => !m.sideboarded && m.role === 'lieutenant'),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const lt = state.minions.find((m) => !m.sideboarded && m.role === 'lieutenant');
      const other = state.minions.find((m) => !m.sideboarded && m.id !== lt?.id);
      const ltName = lt ? lt.name : 'your Right-Hand Lieutenant';
      const otherName = other ? other.name : 'an anxious courtier';
      const spell = getFallbackSpellCard(state, 'throne_room');
      const policyNote = getActiveCastlePolicyNote(state);

      const choices: EventChoice[] = [
        {
          label: `Rubber-stamp ${ltName}'s entire agenda and take the afternoon off`,
          sub: `Stress -14, ${ltName} feels deeply trusted (+18 Opinion), Authority +4.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 14,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (lt) {
              addMemory(lt, `Trusted my Lieutenant briefing completely!`, 18, 5);
              addTempTrait(lt, 'inspiring_aura', 3);
            }
            return `${ltName} beams with pride, stamps twelve castle decrees in crisp ink, and handles every minor squabble while you enjoy a blissful nap.`;
          },
        },
        {
          label: `Review every clause with ${ltName} and tighten Throne Room oversight`,
          sub: `Authority +9, slows active plots, ${ltName} gets Overworked (-6 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 15);
            });
            if (lt) {
              addTempTrait(lt, 'overworked', 2);
              addMemory(lt, `Micromanaged my briefing`, -6, 3);
            }
            return `Two hours of red-pen edits later, not a single loophole survives anywhere in the keep.`;
          },
        },
        {
          label: `Have ${ltName} host an open Grievance Hour for ${otherName} and the 99`,
          sub: `All active minions gain +8 Opinion, ${otherName} cheers (+14 Opinion), Authority +2.`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 2, 0, 100);
            if (other) addMemory(other, `Listened to my Court feedback`, 14, 4);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Open Throne Room Grievance Hour`, 8, 4));
            return `Turns out half the 99 just wanted warmer towels and clearer turn-order announcements. Easy wins all around!`;
          },
        },
      ];

      return {
        id: 'court_office_lieutenant',
        wing: 'throne_room',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(lt ?? cmdr),
        spell,
        m1: lt,
        m2: other,
        headline: `Lieutenant's Briefing: ${ltName} Reports In`,
        body: `Your Right-Hand Lieutenant ${ltName} marches into the Throne Room carrying a stack of castle petitions${policyNote}. ${otherName} is lurking behind the doorway hoping their complaint made the top of the pile.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: lt, m2: other }),
      };
    },
  },
  {
    id: 'court_office_jester',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 13,
    canTrigger: ({ state }) => state.minions.some((m) => !m.sideboarded && m.role === 'jester'),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const jester = state.minions.find((m) => !m.sideboarded && m.role === 'jester');
      const target = state.minions.find((m) => !m.sideboarded && m.id !== jester?.id);
      const jName = jester ? jester.name : 'your Court Jester';
      const tName = target ? target.name : 'a dignified noble';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Laugh harder than anyone else and toss ${jName} a shiny Treasure coin`,
          sub: `Stress -16, ${jName} glows (+20 Opinion), all active minions gain +8 Opinion!`,
          tags: ['humble', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 16,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            if (jester) addMemory(jester, `Loved my Commander roast!`, 20, 5);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Sovereign can take a joke!`, 8, 4));
            return `You wipe tears of laughter from your eyes as ${jName} mimics your dramatic turn-3 land-drop face. Even ${tName} applauds your good humor.`;
          },
        },
        {
          label: `Redirect ${jName}'s roast onto ${tName}'s questionable combat stats`,
          sub: `Authority +6, Stress -8, ${jName} cackles (+12 Opinion), ${tName} turns bright red (-16 Opinion).`,
          tags: ['scheming', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'chaotic']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (jester) addMemory(jester, `Fed me prime roast material!`, 12, 4);
            if (target) addMemory(target, `Sicced the Court Jester on me!`, -16, 4);
            return `Within ten seconds, ${jName} is doing a devastatingly accurate impression of ${tName} tapping out on Turn 2. Savage—and hilarious.`;
          },
        },
        {
          label: `Glare silently until the bells on ${jName}'s hat stop jingling`,
          sub: `Authority +9, gain Hexproof Ego (2t), ${jName} shrinks back (-14 Opinion).`,
          tags: ['lawful', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 2);
            if (jester) addMemory(jester, `Froze out my best comedy set`, -14, 4);
            return `Dead silence falls over the Great Hall. Nobody questions the dignity of the Command Zone—though dinner gets awfully quiet.`;
          },
        },
      ];

      return {
        id: 'court_office_jester',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(jester ?? cmdr),
        spell,
        m1: jester,
        m2: target,
        headline: `Royal Roast: Court Jester ${jName} Takes the Stage`,
        body: `Your Court Jester ${jName} cartwheels onto the banquet table wearing a miniature cardboard crown and launches into a shockingly accurate roast of your mana curve—with ${tName} choking on their soup trying not to laugh.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: jester, m2: target }),
      };
    },
  },
  {
    id: 'court_office_clamp_volunteer',
    wing: 'great_hall',
    source: 'court',
    cooldown: 5,
    baseWeight: 14,
    canTrigger: ({ state }) =>
      state.minions.some((m) => !m.sideboarded && m.role === 'clamp_volunteer'),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const vol = state.minions.find((m) => !m.sideboarded && m.role === 'clamp_volunteer');
      const other = state.minions.find((m) => !m.sideboarded && m.id !== vol?.id);
      const vName = vol ? vol.name : 'your Skullclamp Volunteer';
      const oName = other ? other.name : 'a sympathetic courtier';
      const spell = getFallbackSpellCard(state, 'armory');

      const choices: EventChoice[] = [
        {
          label: `Remind ${vName} that dying for two cards is a "prestigious honor"`,
          sub: `Authority +7, ${vName} fumes (-16 Opinion)—and starts organizing a Union Petition in 2 turns!`,
          tags: ['cruel', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['cruel', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (vol) addMemory(vol, `Dismissed my hazard-pay plea!`, -16, 5);
            queueFollowUp(state, {
              eventId: 'chain_clamp_union_petition',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: vol?.id,
              m2Id: other?.id,
              payload: {
                originalM1Name: vName,
                originalM2Name: oName,
              },
            });
            return `${vName} stares silently at their +1/-1 hazard contract, then quietly starts whispering to ${oName} about "collective bargaining."`;
          },
        },
        {
          label: `Approve triple hazard snacks and a deluxe padded helmet liner`,
          sub: `${vName} feels genuinely cared for (+22 Opinion) & Vibing; Stress -8, Authority -3.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            setCastleFlag(state, 'clamp_union_charter', true);
            if (vol) {
              addMemory(vol, `Approved deluxe Skullclamp hazard perks!`, 22, 5);
              addTempTrait(vol, 'vibing', 3);
            }
            return `${vName} tries on the memory-foam lining and gives you a brisk salute. "Okay, NOW I'll draw you two cards anytime."`;
          },
        },
        {
          label: `Give ${vName} a gleaming "Employee of the Crypt" trophy instead of a raise`,
          sub: `Authority +4, ${vName} is mildly suspicious (-8 Opinion), triggers Union Petition in 2 turns!`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (vol) addMemory(vol, `Paid me in a cheap plastic trophy`, -8, 4);
            queueFollowUp(state, {
              eventId: 'chain_clamp_union_petition',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: vol?.id,
              m2Id: other?.id,
              payload: {
                originalM1Name: vName,
                originalM2Name: oName,
              },
            });
            return `"No budget for raises, but look how shiny this pewter mug is!" ${vName} immediately starts printing union flyers.`;
          },
        },
      ];

      return {
        id: 'court_office_clamp_volunteer',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(vol ?? cmdr),
        spell,
        m1: vol,
        m2: other,
        headline: `Hazard Pay Request from ${vName}`,
        body: `Your Designated Skullclamp Volunteer ${vName} approaches the dais clutching a heavily highlighted scroll of "Card-Advantage Occupational Hazards," while ${oName} nods sympathetically in the background.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: vol, m2: other }),
      };
    },
  },
];
