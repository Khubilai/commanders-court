import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  assignItemCustody,
  getFallbackSpellCard,
  getItemCustodyHolder,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveChainActors,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const ARMORY_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_unreturned_equipment_rental',
    wing: 'great_hall',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'armory');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);
      const holder = getItemCustodyHolder(state, spell.name);
      const borrower = holder && holder.id !== cmdr.id ? holder : m1;
      const borrowerName = borrower ? borrower.name : m1Name;

      const choices: EventChoice[] = [
        {
          label: `Confiscate ${spell.name} and ration Armory checkouts strictly`,
          sub: `Sets Armory Rationing flag. Authority +8, reclaims custody, ${borrowerName} fumes (-16 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            assignItemCustody(state, spell.name, cmdr.id);
            setCastleFlag(state, 'armory_rationed', true);
            if (borrower) addMemory(borrower, `Shut down my ${spell.name} rental stand`, -16, 5);
            if (m2) addMemory(m2, `Restored Armory discipline`, 12, 4);
            return `You flip the velvet rental table, haul ${spell.name} back to the Armory, and post a strict "COMMANDER SIGNATURE ONLY" sign.`;
          },
        },
        {
          label: `Demand a 50% Royal Cut of ${borrowerName}'s equipment-rental empire`,
          sub: `You gain Drunk on Treasure (3t) & +5 Authority—and this hustle isn't over yet...`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 6,
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            setCastleFlag(state, 'armory_rental_syndicate', true);
            if (borrower) addMemory(borrower, `Partnered on the ${spell.name} side hustle!`, 18, 5);
            queueFollowUp(state, {
              eventId: 'chain_unreturned_equipment_finale',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: borrower?.id,
              m2Id: m2?.id,
              payload: {
                originalM1Name: borrowerName,
                originalM2Name: m2Name,
              },
            });
            return `Why stop a booming economy? You shake hands with ${borrowerName}, pocket a gleaming pouch of Treasure, and pretend not to see the velvet queue forming outside the Armory.`;
          },
        },
        {
          label: `Turn it into a free Great Hall Equipment Library with a 24-hour return sheet`,
          sub: `All active minions gain +10 Opinion, Stress -8, Authority -3.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            setCastleFlag(state, 'armory_open_lending', true);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Free ${spell.name} Armory checkout!`, 10, 4));
            return `You replace the tip jar with a polite sign-out clipboard. Every 1/1 in the Great Hall gets five glorious minutes posing with ${spell.name}.`;
          },
        },
      ];

      return {
        id: 'chain_unreturned_equipment_rental',
        wing: 'great_hall',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1: borrower,
        m2,
        headline: `The Unreturned Equipment: ${spell.name} Goes Commercial`,
        body: `Remember when ${spell.name} left the Armory rack? ${borrowerName}${m1AbsenceNote} never returned it—instead, they set up a velvet booth in the Great Hall renting ${spell.name} out to the 99 for {2} Treasure per sparring session! ${m2Name} demands to know if this is legal.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: borrower, m2 }),
      };
    },
  },
  {
    id: 'chain_unreturned_equipment_finale',
    wing: 'armory',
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
          label: `Cash out the entire Armory Syndicate and throw a lavish Victory Feast`,
          sub: `All active minions gain +12 Opinion, Stress -12, Authority +6.`,
          tags: ['generous', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'bold']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            assignItemCustody(state, spell.name, cmdr.id);
            setCastleFlag(state, 'armory_rental_syndicate', false);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Epic ${spell.name} Syndicate banquet`, 12, 5));
            return `You retire ${spell.name} back to its Armory pedestal and spend the Treasure profits on roasted meats and sparkling mana cider. Everyone forgets they ever paid rent.`;
          },
        },
        {
          label: `Blame the whole overbooking mess on ${m1Name} and seize the vault`,
          sub: `Authority +10, you gain Drunk on Treasure (3t), ${m1Name} is betrayed (-24 Opinion).`,
          tags: ['scheming', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            assignItemCustody(state, spell.name, cmdr.id);
            setCastleFlag(state, 'armory_rationed', true);
            setCastleFlag(state, 'armory_rental_syndicate', false);
            if (m1) addMemory(m1, `Betrayed me over the ${spell.name} syndicate!`, -24, 6);
            return `"An unauthorized rogue operation!" you announce while quietly slipping the Treasure chest under the Throne. ${m1Name}'s jaw hits the floor.`;
          },
        },
        {
          label: `Apologize to ${m2Name} and refund every minion's rental deposit`,
          sub: `${m2Name} respects your honesty (+18 Opinion), Stress -6, Authority +2.`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 2, 0, 100);
            assignItemCustody(state, spell.name, cmdr.id);
            setCastleFlag(state, 'armory_rental_syndicate', false);
            if (m2) addMemory(m2, `Refunded the ${spell.name} rental deposits`, 18, 5);
            return `Coin by coin, you refund the 99 and lock ${spell.name} back onto its velvet mount. Your coffers are lighter, yet your conscience—and the Armory—are spotless.`;
          },
        },
      ];

      return {
        id: 'chain_unreturned_equipment_finale',
        wing: 'armory',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Armory Syndicate Meltdown: ${spell.name} Overbooked!`,
        body: `Your lucrative rental scheme with ${m1Name}${m1AbsenceNote} has finally imploded: six different minions booked ${spell.name} for the exact same Combat Phase! Now a line of angry customers led by ${m2Name} is rattling the Armory gates demanding refunds.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
