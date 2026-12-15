import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveChainActors,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const MAYBE_CASTLE_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_maybe_castle_incumbent_panic',
    wing: 'maybe_castle',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'maybe_castle');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Announce a dramatic "99-Slot Talent Showdown" in two turns!`,
          sub: `Authority +7, ${m2Name} grabs popcorn (+14 Opinion), triggers Final Decklist Verdict in 2 turns!`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            setCastleFlag(state, 'maybe_castle_showdown_scheduled', true);
            if (m2) addMemory(m2, `Scheduled a 99-Slot Talent Showdown!`, 14, 4);
            if (m1) addMemory(m1, `Made me audition to keep my deck slot`, -10, 4);
            queueFollowUp(state, {
              eventId: 'chain_maybe_castle_verdict',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: {
                originalM1Name: m1Name,
                originalM2Name: m2Name,
              },
            });
            return `Velvet curtains go up in the courtyard! Both ${m1Name} and ${spell.name} have forty-eight hours to prove they belong in the final 100.`;
          },
        },
        {
          label: `Cancel the audition and send ${spell.name} a polite fruit basket in the Guest House`,
          sub: `${m1Name} sighs with huge relief (+20 Opinion), Stress -10, Authority -2.`,
          tags: ['loyal', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'generous']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            setCastleFlag(state, 'maybe_castle_audition_approved', false);
            if (m1) addMemory(m1, `Chose the loyal 99 over ${spell.name}!`, 20, 5);
            return `A crisp note goes back across the courtyard: "Love your mana cost, keeping the current list!" ${m1Name} immediately stops stress-eating.`;
          },
        },
        {
          label: `Create a "Rotating 100th-Slot Internship" so nobody gets complacent`,
          sub: `Authority +8, gain Hexproof Ego (3t), ${m1Name} grumbles (-12 Opinion).`,
          tags: ['ambitious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            setCastleFlag(state, 'rotating_deck_slot', true);
            if (m1) addMemory(m1, `Threatened my tenure with an internship`, -12, 4);
            return `Suddenly every card in the 99 starts arriving early to the Untap Step and polishing their foil borders.`;
          },
        },
      ];

      return {
        id: 'chain_maybe_castle_incumbent_panic',
        wing: 'maybe_castle',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Incumbent Panic: ${spell.name} Tours the Castle!`,
        body: `Ever since you invited ${spell.name} over from The Maybe Castle for a trial run, the Great Hall has been pure nervous energy. ${m1Name}${m1AbsenceNote} storms into the Throne Room waving their mana-curve justification binder while ${m2Name} whispers, "Honestly, we DO have too many 5-drops."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'chain_maybe_castle_verdict',
    wing: 'maybe_castle',
    source: 'followup',
    cooldown: 5,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'maybe_castle');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Declare a glorious tie—both ${m1Name} and ${spell.name} win honorary rosettes!`,
          sub: `All active minions gain +12 Opinion, Stress -12, Authority +4.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            setCastleFlag(state, 'maybe_castle_showdown_scheduled', false);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Joyful Maybe Castle Talent Showdown!`, 12, 4));
            return `Confetti rains over the courtyard! Nobody gets cut, ${spell.name} gets a VIP suite in the Maybe Castle, and ${m1Name} cries happy tears.`;
          },
        },
        {
          label: `Crown ${m1Name} undefeated Champion of the 99!`,
          sub: `${m1Name} gains Main Character Aura (+24 Opinion); Authority +6.`,
          tags: ['loyal', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'honest']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            setCastleFlag(state, 'maybe_castle_showdown_scheduled', false);
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 4);
              addMemory(m1, `Defended my slot against ${spell.name}!`, 24, 6);
            }
            return `${m1Name} delivers a dazzling synergy demonstration that brings down the house. ${spell.name} applauds graciously from the Guest House porch.`;
          },
        },
        {
          label: `Deliver a brutally analytical deck-tech critique of the entire 99`,
          sub: `Authority +10, you gain Combo Monologuing (2t), ${m2Name} takes furious notes (+12 Opinion).`,
          tags: ['lawful', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'monologuing', 2);
            setCastleFlag(state, 'maybe_castle_showdown_scheduled', false);
            if (m2) addMemory(m2, `Loved your razor-sharp deck tech!`, 12, 4);
            return `You pull out three mana-curve pie charts and grade everyone on card velocity. The Court is mildly terrified—and remarkably optimized.`;
          },
        },
      ];

      return {
        id: 'chain_maybe_castle_verdict',
        wing: 'maybe_castle',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Final Verdict: The 99-Slot Talent Showdown`,
        body: `Torchlight flickers across the courtyard stage between the Keep and The Maybe Castle! ${m1Name}${m1AbsenceNote} has finished their dramatic defense of the mainboard while ${spell.name} awaits your final rose from across the lawn. ${m2Name} bangs a ceremonial gavel for your ruling.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
