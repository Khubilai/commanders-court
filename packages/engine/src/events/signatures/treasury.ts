import { addMemory, addTempTrait } from '../../mutations.js';
import { getEffectiveStats } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type { EventDefinition } from '../../types.js';
import {
  assignItemCustody,
  hasTrait,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const TREASURY_SIGNATURE_EVENTS: EventDefinition[] = [
  {
    id: 'sig_sol_ring_custody',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['sol ring'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const cStats = getEffectiveStats(cmdr);
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      return {
        id: 'sig_sol_ring_custody',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: 'The Turn-1 Sol Ring Custody Battle',
        body: `A blindingly shiny Sol Ring tumbles out of the Treasury onto the cobblestones. Before it even stops spinning, ${m1Name} and ${m2Name} dive across the floor in a chaotic tug-of-war, both screaming that they "need the ramp more." The rest of the deck is staring at you to make a ruling.`,
        choices: [
          {
            label: `Confiscate the Sol Ring for yourself ("Commander Tax exempt!")`,
            sub: 'You become Drunk on Treasure (+1/+0), but both minions resent your power trip.',
            tags: ['greedy', 'ambitious'],
            stressDelta: stressDeltaFor(cmdr, ['greedy', 'ambitious']),
            run: () => {
              addTempTrait(cmdr, 'drunk_on_treasure', 3);
              assignItemCustody(state, spell.name, cmdr.id);
              if (m1) addMemory(m1, 'Yoinked Sol Ring from me', -18, 5);
              if (m2) addMemory(m2, 'Yoinked Sol Ring from me', -18, 5);
              state.authority = clamp(state.authority + 6, 0, 100);
              return `You slip the Sol Ring onto your own thumb and immediately radiate obnoxious Turn-1 energy. ${m1Name} mutters about "unfair mana curves" all afternoon.`;
            },
          },
          {
            label: `Award it to ${m1Name} as "Employee of the Turn"`,
            sub: `${m1Name} adores you (+26 Opinion), while ${m2Name} gets salty (-14 Opinion).`,
            tags: ['generous'],
            stressDelta: stressDeltaFor(cmdr, ['generous']),
            run: () => {
              if (m1) {
                addMemory(m1, 'Gifted me the Sol Ring!', 26, 6);
                addTempTrait(m1, 'drunk_on_treasure', 3);
                assignItemCustody(state, spell.name, m1.id);
              }
              if (m2) addMemory(m2, 'Gave Sol Ring to my rival', -14, 4);
              return `${m1Name} hoists the Sol Ring overhead like a championship belt while ${m2Name} kicks a pebble into the moat.`;
            },
          },
          {
            label: `Institute a strict timeshare spreadsheet`,
            sub: 'Fair, boring, and slightly annoying. Everyone calms down; Authority +4.',
            tags: ['lawful', 'cautious'],
            stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
            run: () => {
              setCastleFlag(state, 'sol_ring_timeshare', true);
              if (m1) addMemory(m1, 'Sol Ring timeshare', 6, 4);
              if (m2) addMemory(m2, 'Sol Ring timeshare', 6, 4);
              state.authority = clamp(state.authority + 4, 0, 100);
              return `Nobody loves the clipboard, yet nobody can argue with the laminated rotation calendar. Crisis averted.`;
            },
          },
          ...(hasTrait(cmdr, 'chaotic') || hasTrait(cmdr, 'scheming') || cStats.power.total <= 2
            ? [
                {
                  special: hasTrait(cmdr, 'chaotic')
                    ? 'Chaotic Trait'
                    : hasTrait(cmdr, 'scheming')
                      ? 'Scheming Trait'
                      : `Sneaky ${cStats.power.total}/${cStats.toughness.total}`,
                  label: `Swap it with a painted curtain ring and pocket the real Sol Ring`,
                  sub: 'Peak court intrigue! Gain Hexproof Ego (+0/+2), +8 Authority, and nobody notices (mostly).',
                  tags: ['scheming', 'chaotic'],
                  stressDelta: stressDeltaFor(cmdr, ['scheming', 'chaotic']),
                  run: () => {
                    addTempTrait(cmdr, 'hexproof_ego', 3);
                    assignItemCustody(state, spell.name, cmdr.id);
                    setCastleFlag(state, 'sol_ring_swapped_fake', true);
                    state.authority = clamp(state.authority + 8, 0, 100);
                    if (m1) addMemory(m1, 'Got a "Sol Ring" (curtain ring)', 12, 4);
                    queueFollowUp(state, {
                      eventId: 'chain_treasury_audit_inspection',
                      dueTurn: state.turn + 2,
                      spellId: spell.id,
                      m1Id: m1?.id,
                      m2Id: m2?.id,
                      payload: { originalM1Name: m1Name, originalM2Name: m2Name },
                    });
                    return `${m1Name} proudly wears a brass shower-curtain ring for three turns before wondering why it only produces lint.`;
                  },
                },
              ]
            : []),
        ],
      };
    },
  },
];
