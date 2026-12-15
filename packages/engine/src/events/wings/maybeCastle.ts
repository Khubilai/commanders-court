import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const MAYBE_CASTLE_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_maybe_castle_audition',
    wing: 'maybe_castle',
    source: 'spell',
    cooldown: 3,
    baseWeight: 16,
    requiredWing: 'maybe_castle',
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Invite ${spell.name} across the courtyard for a trial run`,
          sub: `Authority +6, Stress -8, though incumbent ${m1Name} gets jealous (-12 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            setCastleFlag(state, 'maybe_castle_audition_approved', true);
            if (m1) addMemory(m1, `Worried ${spell.name} will cut me from the 99`, -12, 4);
            if (m2) addMemory(m2, `Fresh deck-building energy!`, 10, 4);
            queueFollowUp(state, {
              eventId: 'chain_maybe_castle_incumbent_panic',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: { originalM1Name: m1Name, originalM2Name: m2Name },
            });
            return `A crisp audition dossier for ${spell.name} lands on the Throne Room table. Every underperforming card in the 99 suddenly starts sitting up straighter.`;
          },
        },
        {
          label: `Reassure the 99 that their slots are safe—no cuts today!`,
          sub: `All active minions gain +10 Opinion, Stress -6, Authority -2.`,
          tags: ['loyal', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Protected my slot from the Maybe Castle`, 10, 4));
            return `"Nobody's getting cut for ${spell.name} while I'm on the throne!" The Great Hall erupts in grateful relief while the Guest House shutters close politely.`;
          },
        },
        {
          label: `Keep ${spell.name} warming up in the Maybe Castle to motivate the roster`,
          sub: `Authority +8, gain Hexproof Ego (3t), ${m2Name} respects the cutthroat deckbuilding.`,
          tags: ['scheming', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Kept ${spell.name} looming over my slot`, -8, 3);
            return `Nothing sharpens a 100-card deck's discipline quite like seeing ${spell.name} stretching on the Maybe Castle porch across the courtyard.`;
          },
        },
      ];

      return {
        id: 'wing_maybe_castle_audition',
        wing: 'maybe_castle',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Maybe Castle Audition: ${spell.name} Wants In`,
        body: `Across the courtyard in The Maybe Castle, ${spell.name} has sent over a glossy resume lobbying for a permanent slot in the main 99. ${m1Name} is sweating bullets checking their own mana cost, while ${m2Name} whispers that the curve *could* use a trim.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_maybe_castle_coffee_mixer',
    wing: 'maybe_castle',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'maybe_castle',
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Host a friendly courtyard mixer with the Maybe Castle hopefuls`,
          sub: `Stress -12, you gain Unbothered & Vibing (3t), ${m1Name} relaxes (+12 Opinion).`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            if (m1) addMemory(m1, `Chill Maybe Castle courtyard mixer`, 12, 4);
            return `Warm pastries and zero cut-list anxiety! Turns out ${spell.name} is just happy to hang out in the Guest House until your next deck tune-up.`;
          },
        },
        {
          label: `Deliver a crisp 20-minute talk on why the 100-card limit is sacred`,
          sub: `Authority +7, you gain Combo Monologuing (2t), Perfectionist minions nod.`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            addTempTrait(cmdr, 'monologuing', 2);
            return `"We can't run 101 cards—that's how chaos starts!" You tap the Commander rules binder while ${m2Name} diligently takes notes.`;
          },
        },
        {
          label: `Ask ${m2Name} to secretly evaluate whether ${spell.name} outperforms the current 99`,
          sub: `Authority +5, ${m2Name} feels trusted (+16 Opinion), ${m1Name} gets nervous (-10 Opinion).`,
          tags: ['scheming', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Made me Chief Maybe Castle Scout`, 16, 5);
            if (m1) addMemory(m1, `Heard ${m2Name} scouting my replacement`, -10, 4);
            return `${m2Name} returns from the Guest House with three pages of synergy charts and a grin that makes the whole Great Hall nervous.`;
          },
        },
      ];

      return {
        id: 'wing_maybe_castle_coffee_mixer',
        wing: 'maybe_castle',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Courtyard Tea at The Maybe Castle: ${spell.name}`,
        body: `Lanterns are glowing over at The Maybe Castle annex, where ${spell.name} has been waiting patiently on the decklist bench. ${m1Name} is peeking through the hedge wondering if a deck update is coming, while ${m2Name} insists a little friendly competition keeps the 99 sharp.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
