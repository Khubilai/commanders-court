import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  assignItemCustody,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const TREASURY_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_treasury_vault_audit',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'treasury',
    requiredTags: ['mana_rock', 'treasure'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['mana_dork', 'treasure_maker'],
      });

      const choices: EventChoice[] = [
        {
          label: `Audit every mana pip and fine ${m1Name} for missing receipts`,
          sub: `Authority +8, you gain Drunk on Treasure (3t), ${m1Name} fumes (-18 Opinion).`,
          tags: ['lawful', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            setCastleFlag(state, 'treasury_audited', true);
            if (m1) addMemory(m1, `Audited me over ${spell.name}`, -18, 5);
            if (m2) addMemory(m2, `Caught ${m1Name} skimming the vault`, 10, 4);
            queueFollowUp(state, {
              eventId: 'chain_treasury_audit_inspection',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: { originalM1Name: m1Name, originalM2Name: m2Name },
            });
            return `You balance the Treasury books down to the last {1} coin. ${m1Name} reluctantly empties four shiny tokens out of their boots.`;
          },
        },
        {
          label: `Declare an "Off-the-Books Bonus" and split the extra mana with the Court`,
          sub: `All active minions gain +10 Opinion, Stress -10, Authority -4.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Shared ${spell.name} Treasury bonus`, 10, 4));
            return `Who needs a tidy ledger when morale is this high? ${m1Name} and ${m2Name} toast your name with sparkling mana cider.`;
          },
        },
        {
          label: `Quietly shred the audit parchment and pocket the surplus`,
          sub: `Gain Hexproof Ego (3t), Authority +5, ${m2Name} grows suspicious (-10 Opinion).`,
          tags: ['scheming', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            setCastleFlag(state, 'treasury_audit_covered_up', true);
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Suspicious Treasury cover-up`, -10, 4);
            queueFollowUp(state, {
              eventId: 'chain_treasury_audit_inspection',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: { originalM1Name: m1Name, originalM2Name: m2Name },
            });
            return `What discrepancy? The fireplace crackles happily on five pages of accounting notes while ${spell.name} hums innocently in the vault.`;
          },
        },
      ];

      return {
        id: 'wing_treasury_vault_audit',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Treasury Audit: ${spell.name} Doesn't Add Up`,
        body: `Quarterly mana accounting in the Treasury has hit a snag: ${spell.name} was tapped fourteen times this week, yet only nine mana made it into the castle coffers. ${m2Name} waves an angry abacus at ${m1Name}, who suddenly has a suspiciously jingly coin pouch.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_treasury_counterfeit_rock',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'treasury',
    requiredTags: ['mana_rock', 'treasure'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Pass the fake ${spell.name} off to the neighboring table as a "foil proxy"`,
          sub: `Scheming gamble! Gain Drunk on Treasure & +8 Authority, or suffer Mana-Screwed.`,
          tags: ['scheming', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'chaotic']),
          run: () => {
            if (Math.random() < 0.65) {
              addTempTrait(cmdr, 'drunk_on_treasure', 3);
              state.authority = clamp(state.authority + 8, 0, 100);
              if (m1) addMemory(m1, `Pulled off the ${spell.name} swap`, 12, 4);
              return `Nobody notices the glitter glue! You trade the counterfeit for genuine mana and walk back into the Treasury whistling.`;
            }
            addTempTrait(cmdr, 'mana_screwed', 2);
            state.authority = clamp(state.authority - 5, 0, 100);
            return `The glitter flakes off mid-handshake. You retreat to the Treasury red-faced and short two mana.`;
          },
        },
        {
          label: `Launch a formal vault investigation with ${m2Name}`,
          sub: `Authority +6, ${m2Name} feels valued (+16 Opinion), ${m1Name} gets nervous (-10 Opinion).`,
          tags: ['lawful', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'honest']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m2) addMemory(m2, `Led the ${spell.name} forgery probe`, 16, 5);
            if (m1) addMemory(m1, `Put me under Treasury suspicion`, -10, 4);
            return `Within an hour, ${m2Name} finds the real ${spell.name} hidden inside the breakroom cookie jar. Justice—and ramp—are restored.`;
          },
        },
        {
          label: `Laugh it off and display the painted rock as "modern castle art"`,
          sub: `Stress -12, ${m1Name} is thrilled (+16 Opinion), you gain Unbothered & Vibing.`,
          tags: ['humble', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 12,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            if (m1) addMemory(m1, `Praised my macaroni-art ${spell.name}`, 16, 4);
            return `You stick a little brass plaque under the spray-painted cobblestone. Guests call it "a bold commentary on turn-two ramp."`;
          },
        },
      ];

      return {
        id: 'wing_treasury_counterfeit_rock',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `The Counterfeit ${spell.name} Scandal`,
        body: `When you go to tap ${spell.name} in the Treasury vault, it crumbles into glitter and wet papier-mâché. ${m1Name} is covered in gold paint from elbow to chin, insisting they were "just polishing it," while ${m2Name} demands immediate heads on pikes.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_treasury_greed_feud',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredWing: 'treasury',
    requiredTags: ['mana_rock', 'treasure'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Grant ${m1Name} exclusive Treasury access to ${spell.name}`,
          sub: `${m1Name} gets Drunk on Treasure (+22 Opinion) & custody; ${m2Name} fumes (-16 Opinion).`,
          tags: ['generous', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'ambitious']),
          run: () => {
            if (m1) {
              addTempTrait(m1, 'drunk_on_treasure', 3);
              addMemory(m1, `Trusted me with ${spell.name}`, 22, 5);
              assignItemCustody(state, spell.name, m1.id);
            }
            if (m2) addMemory(m2, `Locked me out of ${spell.name}`, -16, 4);
            return `${m1Name} immediately buys a monocle and starts referring to the Treasury as "my liquidity wing." ${m2Name} kicks a coin chest in fury.`;
          },
        },
        {
          label: `Lock ${spell.name} in the Sovereign Safe—mana belongs to the Crown`,
          sub: `Authority +8, you gain Drunk on Treasure (2t), both minions grumble (-12 Opinion).`,
          tags: ['greedy', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 2);
            assignItemCustody(state, spell.name, cmdr.id);
            if (m1) addMemory(m1, `Hoarded ${spell.name} in the Royal Safe`, -12, 4);
            if (m2) addMemory(m2, `Hoarded ${spell.name} in the Royal Safe`, -12, 4);
            return `"If you two can't share ${spell.name}, nobody gets mana except ME." The vault door clangs shut with deeply satisfying authority.`;
          },
        },
        {
          label: `Make them co-sign every withdrawal from ${spell.name}`,
          sub: `Stress -6, Authority +4, both minions begrudgingly cooperate (+6 Opinion).`,
          tags: ['cautious', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'honest']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) addMemory(m1, `Fair co-custody of ${spell.name}`, 6, 4);
            if (m2) addMemory(m2, `Fair co-custody of ${spell.name}`, 6, 4);
            return `Requiring dual signatures slows ramp by thirty seconds, yet somehow forces ${m1Name} and ${m2Name} to stop biting each other over {1} coins.`;
          },
        },
      ];

      return {
        id: 'wing_treasury_greed_feud',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Vault Turf War Over ${spell.name}`,
        body: `Every Greedy soul in the keep has noticed how much value ${spell.name} generates. You catch ${m1Name} and ${m2Name} building rival velvet-rope queues outside the Treasury door, each claiming they are the rightful "Chief Mana Officer."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_treasury_relic_exhibition',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 12,
    requiredWing: 'treasury',
    requiredCategories: ['artifact'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Host a grand candlelit exhibition around ${spell.name}`,
          sub: `Authority +8, you gain Main Character Aura (3t), ${m1Name} beams (+14 Opinion).`,
          tags: ['ambitious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'generous']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            if (m1) addMemory(m1, `Curated the ${spell.name} gala`, 14, 4);
            return `Velvet drapes, floating candles, and complimentary sparkling cider! Every visitor agrees ${spell.name} is the undisputed crown jewel of the Treasury.`;
          },
        },
        {
          label: `Let ${m2Name} reverse-engineer ${spell.name} in the workshop`,
          sub: `${m2Name} gets Unbothered & Vibing (+18 Opinion), though you risk a minor explosion.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']),
          run: () => {
            if (Math.random() < 0.65) {
              if (m2) {
                addTempTrait(m2, 'vibing', 3);
                addMemory(m2, `Let me study ${spell.name}!`, 18, 5);
              }
              state.authority = clamp(state.authority + 5, 0, 100);
              return `${m2Name} unscrews three mysterious brass plates, tightens a crystal, and makes ${spell.name} hum twice as smoothly.`;
            }
            if (m2) {
              addTempTrait(m2, 'on_fire', 2);
              addMemory(m2, `${spell.name} backfired during my study`, -8, 4);
            }
            return `A tiny spring launches across the Treasury and knocks a tapestry off the wall. ${m2Name} yells, "THAT WAS A SPARE PART ANYWAY!"`;
          },
        },
        {
          label: `Put ${spell.name} behind museum glass with a "LOOK, DON'T TAP" sign`,
          sub: `Stress -10, Authority +4, Cautious minions applaud (+10 Opinion).`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded && m.permTraits.includes('cautious'))
              .forEach((m) => addMemory(m, `Protected ${spell.name} behind glass`, 10, 4));
            return `Mint condition, zero greasy fingerprints, and total peace of mind. Even ${m1Name} respects the velvet stanchions.`;
          },
        },
      ];

      return {
        id: 'wing_treasury_relic_exhibition',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Treasury Showcase: The Mystery of ${spell.name}`,
        body: `Your ornate relic ${spell.name} has drawn a crowd inside the Treasury gallery. ${m1Name} wants to throw a lavish unveiling banquet around its pedestal, while ${m2Name} is itching to crack the casing open with a butter knife to "see how the triggers work."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
