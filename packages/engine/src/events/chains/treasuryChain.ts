import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getCastleFlag,
  getFallbackSpellCard,
  getItemCustodyHolder,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveChainActors,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const TREASURY_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_treasury_audit_inspection',
    wing: 'throne_room',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'treasury');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);
      const coveredUp = Boolean(
        getCastleFlag(state, 'treasury_audit_covered_up') ||
          getCastleFlag(state, 'sol_ring_swapped_fake'),
      );
      const holder = getItemCustodyHolder(state, spell.name);
      const custodyLine = holder
        ? ` The official ledger still lists ${holder.name} as custodian of ${spell.name}.`
        : '';

      const choices: EventChoice[] = [
        {
          label: `Dazzle the inspectors with creative mana accounting and stall for time`,
          sub: `Authority +6, gain Hexproof Ego (2t), and triggers a Final Verdict in 2 turns...`,
          tags: ['scheming', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 2);
            setCastleFlag(state, 'treasury_books_spun', true);
            queueFollowUp(state, {
              eventId: 'chain_treasury_audit_verdict',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: {
                originalM1Name: m1Name,
                originalM2Name: m2Name,
              },
            });
            return `You flood the Throne Room table with forty color-coded charts about "deferred colorless mana depreciation." The inspectors blink slowly and schedule a final ruling.`;
          },
        },
        {
          label: `Open the Treasury doors wide and hold an honest public count`,
          sub: `Stress -10, ${m2Name} applauds (+16 Opinion), Authority ${coveredUp ? '-5' : '+7'}.`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 10,
          run: () => {
            state.authority = clamp(state.authority + (coveredUp ? -5 : 7), 0, 100);
            setCastleFlag(state, 'treasury_audit_covered_up', false);
            setCastleFlag(state, 'sol_ring_swapped_fake', false);
            if (m2) addMemory(m2, `Transparent Treasury inspection`, 16, 5);
            return coveredUp
              ? `A few embarrassing curtain-ring receipts tumble out of the safe, yet your sudden honesty disarms the entire Throne Room.`
              : `Every single mana rock gleams right where it belongs! The inspectors tip their hats and leave empty-handed.`;
          },
        },
        {
          label: `Blame the missing pips on ${m1Name}'s "experimental ramp spreadsheet"`,
          sub: `Authority +7, ${m1Name} is furious (-20 Opinion), deflects scrutiny.`,
          tags: ['cruel', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['cruel', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Pinned the Treasury audit on me!`, -20, 5);
            return `You tap ${m1Name}'s folder with a theatrical sigh. Within seconds, three auditors are interrogating ${m1Name} about a missing {2} receipt.`;
          },
        },
      ];

      return {
        id: 'chain_treasury_audit_inspection',
        wing: 'throne_room',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Throne Room Inspection: The ${spell.name} Audit`,
        body: coveredUp
          ? `Your earlier Treasury cover-up didn't stay buried for long! Stern vault inspectors—escorted by ${m2Name}—march into the Throne Room demanding to verify ${spell.name} right in front of ${m1Name}${m1AbsenceNote}.${custodyLine}`
          : `Following your recent Treasury shakeup around ${spell.name}, formal castle auditors have arrived in the Throne Room with magnifying glasses. ${m1Name}${m1AbsenceNote} is sweating through their collar while ${m2Name} passes out clipboards.${custodyLine}`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'chain_treasury_audit_verdict',
    wing: 'treasury',
    source: 'followup',
    cooldown: 5,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'treasury');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Accept the "Creative Fiscal Sovereign" plaque with shameless pride`,
          sub: `Authority +9, you gain Drunk on Treasure (3t), Stress -8.`,
          tags: ['bold', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'greedy']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            setCastleFlag(state, 'treasury_certified_genius', true);
            setCastleFlag(state, 'treasury_audit_covered_up', false);
            return `Stunned by your labyrinthine charts, the auditors conclude your ${spell.name} math is "too advanced for mortal scrutiny" and stamp the vault APPROVED.`;
          },
        },
        {
          label: `Use the audit surplus to give the whole Court a round of Treasure bonuses`,
          sub: `All active minions gain +14 Opinion, Stress -10, Authority +3.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 3, 0, 100);
            setCastleFlag(state, 'treasury_audit_covered_up', false);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Shared the ${spell.name} audit windfall!`, 14, 5));
            return `A glittering shower of shiny Treasure tokens rains down over the Great Hall. ${m1Name} and ${m2Name} instantly stop arguing over receipts.`;
          },
        },
        {
          label: `Enact strict Treasury Austerity to make the vault impenetrable`,
          sub: `Authority +8, Cautious/Perfectionist minions cheer (+12 Opinion), Greedy ones pout.`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            setCastleFlag(state, 'treasury_austerity', true);
            setCastleFlag(state, 'treasury_audit_covered_up', false);
            state.minions
              .filter(
                (m) =>
                  !m.sideboarded &&
                  (m.permTraits.includes('cautious') || m.permTraits.includes('perfectionist')),
              )
              .forEach((m) => addMemory(m, `Passed airtight Treasury reforms`, 12, 4));
            return `Triple-key locks, stamped mana slips, and zero missing rocks. Your Treasury is now a fortress of fiscal discipline.`;
          },
        },
      ];

      return {
        id: 'chain_treasury_audit_verdict',
        wing: 'treasury',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Final Treasury Verdict: The ${spell.name} Ledger`,
        body: `After forty-eight hours locked inside the Treasury with your charts, the Royal Auditors emerge blinking into the torchlight with a sealed wax envelope. ${m1Name} and ${m2Name} lean in breathlessly as the seal cracks open.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
