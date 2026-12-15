import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveChainActors,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const OFFICE_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_clamp_union_petition',
    wing: 'great_hall',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'armory');
      const cmdr = state.commander;
      const clampVol = state.minions.find((m) => !m.sideboarded && m.role === 'clamp_volunteer');
      const actors = resolveChainActors(ctx);
      const leader = clampVol ?? actors.m1;
      const leaderName = leader ? leader.name : actors.m1Name;
      const m2 = actors.m2 && actors.m2.id !== leader?.id ? actors.m2 : undefined;
      const m2Name = m2 ? m2.name : actors.m2Name;
      const absenceNote = clampVol ? '' : actors.m1AbsenceNote;

      const choices: EventChoice[] = [
        {
          label: `Sign the Minion Safety Charter ("No Card Draw Without Dental!")`,
          sub: `Sets Safety Charter flag. All active minions gain +14 Opinion, Stress -10, Authority -5.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 5, 0, 100);
            setCastleFlag(state, 'clamp_union_charter', true);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Signed the Minion Safety Charter!`, 14, 5));
            return `You flourish your quill across the parchment. ${leaderName} pops a celebratory cork while every 1/1 in the Great Hall cheers for helmet-free Fridays.`;
          },
        },
        {
          label: `Bury the petition in a 12-turn Subcommittee on Toughness Wellness`,
          sub: `Authority +6, stalls the union—for now... (triggers a Strike in 2 turns!)`,
          tags: ['scheming', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            setCastleFlag(state, 'clamp_union_stalled', true);
            if (leader) addMemory(leader, `Stalled our labor petition in committee`, -14, 5);
            queueFollowUp(state, {
              eventId: 'chain_clamp_union_strike',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: leader?.id,
              m2Id: m2?.id,
              payload: {
                originalM1Name: leaderName,
                originalM2Name: m2Name,
              },
            });
            return `You stamp "UNDER REVIEW" in giant purple ink. ${leaderName} narrows their eyes and starts quietly distributing picket sticks behind the pillars.`;
          },
        },
        {
          label: `Promote ${leaderName} to "Executive Vice-Volunteer" with a velvet chair`,
          sub: `${leaderName} flips sides (+22 Opinion) & gets Drunk on Treasure; ${m2Name} calls sellout (-10 Opinion).`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']),
          run: () => {
            if (leader) {
              addMemory(leader, `Promoted me to Executive Vice-Volunteer!`, 22, 6);
              addTempTrait(leader, 'drunk_on_treasure', 3);
            }
            if (m2) addMemory(m2, `Bribed our union leader!`, -10, 4);
            state.authority = clamp(state.authority + 4, 0, 100);
            return `Amazing how fast revolutionary fire cools once a cushioned armchair and private espresso pot enter the chat.`;
          },
        },
      ];

      return {
        id: 'chain_clamp_union_petition',
        wing: 'great_hall',
        source: 'followup',
        featuredCard: leader ? makeFeaturedCardFromEntity(leader) : makeFeaturedCardFromSpell(spell),
        spell,
        m1: leader,
        m2,
        headline: `The Unionizing Skullclamp Volunteer`,
        body: `Chaos in the Great Hall! ${leaderName}${absenceNote} has organized the 1-toughness minions into Local 99 of the Amalgamated Chump-Blockers Guild and slams a 14-point labor petition onto your banquet table while ${m2Name} bangs a soup ladle in rhythm.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: leader, m2 }),
      };
    },
  },
  {
    id: 'chain_clamp_union_strike',
    wing: 'great_hall',
    source: 'followup',
    cooldown: 5,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'armory');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Concede with flair: double snack rations and ban surprise helmets!`,
          sub: `All active minions gain +16 Opinion, Stress -12, clears strike cleanly.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
          run: () => {
            setCastleFlag(state, 'clamp_union_charter', true);
            setCastleFlag(state, 'clamp_union_stalled', false);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Won the Great Untap Strike!`, 16, 5));
            return `Minions spring upright across the Great Hall as warm cinnamon rolls roll out from the kitchens. Card draw resumes—on slightly friendlier terms.`;
          },
        },
        {
          label: `Declare an Emergency Untap Decree and glare everyone back to work`,
          sub: `Authority +9, ${m1Name} gets Tapped Out (-18 Opinion), plots may grumble.`,
          tags: ['bold', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            setCastleFlag(state, 'clamp_union_stalled', false);
            if (m1) {
              addTempTrait(m1, 'tapped_out', 2);
              addMemory(m1, `Crushed our peaceful Untap Strike`, -18, 5);
            }
            return `You bang the Sovereign scepter so hard three chandeliers sway. Everyone grumpily rotates 90 degrees back to upright.`;
          },
        },
        {
          label: `Sit sideways on the carpet with them until they laugh and call it even`,
          sub: `You gain Unbothered & Vibing (3t), Stress -10, ${m1Name} & ${m2Name} warm up (+12 Opinion).`,
          tags: ['chaotic', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'humble']) - 10,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            setCastleFlag(state, 'clamp_union_stalled', false);
            if (m1) addMemory(m1, `Joined our sideways sit-in!`, 12, 4);
            if (m2) addMemory(m2, `Coolest Sovereign ever`, 12, 4);
            return `Ten minutes of everyone lying sideways on the Great Hall rug pretending to be tapped creatures breaks the tension completely.`;
          },
        },
      ];

      return {
        id: 'chain_clamp_union_strike',
        wing: 'great_hall',
        source: 'followup',
        featuredCard: m1 ? makeFeaturedCardFromEntity(m1) : makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Great Hall Sit-In: The Slow-Tap Strike!`,
        body: `Your subcommittee stall backfired! ${m1Name}${m1AbsenceNote} and ${m2Name} have led half the Court in lying completely sideways across the Great Hall carpet, refusing to untap during your Untap Step until their demands are heard.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
