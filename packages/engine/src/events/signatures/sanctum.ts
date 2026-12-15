import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventDefinition } from '../../types.js';
import {
  getCastleFlag,
  getSpellWing,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const SANCTUM_SIGNATURE_EVENTS: EventDefinition[] = [
  {
    id: 'sig_rhystic_tax',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['rhystic study', 'mystic remora', 'smothering tithe'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name } = resolveEventCast(ctx);
      const isTithe = spell.name.toLowerCase() === 'smothering tithe';
      const taxPip = isTithe ? '{2}' : '{1}';
      const taxText = `pay the ${taxPip}`;

      const tacoNote = getCastleFlag(state, 'taco_tuesday_declared')
        ? ' Minions keep waving their Tax-Free Taco Tuesday coupons in protest.'
        : '';

      return {
        id: 'sig_rhystic_tax',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `"Do You Pay the ${taxPip}?"`,
        body: `Ever since ${spell.name} was nailed up as a Castle Edict, the entire fortress has descended into passive-aggressive taxation. ${m1Name} just sneezed in the hallway and someone immediately yelled, "DO YOU PAY THE ${taxPip}?!"${tacoNote} Morale is hanging by a thread.`,
        choices: [
          {
            label: `Enforce the tax ruthlessly on every single minion`,
            sub: `You gain Asking "Pay the {1}?" (-18 General Opinion), +10 Authority, pure tax energy.`,
            tags: ['greedy', 'cruel'],
            stressDelta: stressDeltaFor(cmdr, ['greedy', 'cruel']),
            run: () => {
              addTempTrait(cmdr, 'rhystic_cursed', 4);
              setCastleFlag(state, 'rhystic_tax_active', true);
              state.authority = clamp(state.authority + 10, 0, 100);
              return `You follow ${m1Name} all the way to the cafeteria tapping a clipboard. "Oh, getting soup? Do you ${taxText}?" Everyone despises you, yet your vaults overflow.`;
            },
          },
          {
            label: `Declare a "Tax-Free Taco Tuesday" for the 99`,
            sub: `All minions gain +10 Opinion memory. You lose 6 Authority, -10 Stress.`,
            tags: ['generous'],
            stressDelta: stressDeltaFor(cmdr, ['generous']) - 10,
            run: () => {
              setCastleFlag(state, 'taco_tuesday_declared', true);
              state.minions
                .filter((m) => !m.sideboarded)
                .forEach((m) => addMemory(m, 'Tax-Free Taco Tuesday', 10, 4));
              state.authority = clamp(state.authority - 6, 0, 100);
              return `Cheers erupt across the Command Tower! Even the grumpiest minions pause their plots to grab extra salsa.`;
            },
          },
          {
            label: `Make ${m1Name} the official Tax Collector so everyone hates THEM instead`,
            sub: `${m1Name} gets Asking "Pay the 1?" & -15 Opinion of you, but you dodge the blame.`,
            tags: ['scheming'],
            stressDelta: stressDeltaFor(cmdr, ['scheming']),
            run: () => {
              if (m1) {
                addTempTrait(m1, 'rhystic_cursed', 4);
                addMemory(m1, 'Made me the hated tax collector', -15, 5);
              }
              state.authority = clamp(state.authority + 4, 0, 100);
              return `Brilliant delegation. Now ${m1Name} is the one getting pelted with bread rolls at dinner while you sip tea peacefully.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_token_overcrowding',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: [
      'doubling season',
      'parallel lives',
      'anointed procession',
      'chatterstorm',
      "krenko's command",
    ],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      return {
        id: 'sig_token_overcrowding',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: 'The Great Token Overcrowding Crisis',
        body: `${spell.name} triggered twice by accident and now the Command Tower is waist-deep in tiny chattering tokens. ${m1Name} cannot reach the coffee pot without stepping over forty-seven clones, and the fire marshal is furious.`,
        choices: [
          {
            label: `Put the tokens to work building a glorious pillow fort`,
            sub: `Everyone gets Unbothered & Vibing vibes (+10 Deck Opinion), -12 Stress!`,
            tags: ['chaotic', 'generous'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'generous']) - 12,
            run: () => {
              setCastleFlag(state, 'token_pillow_fort', true);
              if (m1) addTempTrait(m1, 'vibing', 3);
              state.minions
                .filter((m) => !m.sideboarded)
                .forEach((m) => addMemory(m, 'Epic Token Pillow Fort', 10, 4));
              return `Productivity drops to zero, morale skyrockets to infinity. Even ${m2Name} admits the velvet blanket battlements are structurally sound.`;
            },
          },
          {
            label: `Form an elite, over-disciplined Token Marching Band`,
            sub: `Authority +10, you gain Combo Monologuing (2t) while shouting formations.`,
            tags: ['lawful', 'ambitious'],
            stressDelta: stressDeltaFor(cmdr, ['lawful', 'ambitious']),
            run: () => {
              state.authority = clamp(state.authority + 10, 0, 100);
              addTempTrait(cmdr, 'monologuing', 2);
              if (m1) addMemory(m1, 'Token marching drills at dawn', -8, 3);
              return `Seventy-six trombones shake the battlements. The neighbors immediately threaten to play a Wrath of God.`;
            },
          },
          {
            label: `Let ${m2Name} "handle" the surplus tokens (don't ask how)`,
            sub: `${m2Name} gets Drunk on Treasure (+16 Opinion); Sadistic/Greedy minions nod approvingly.`,
            tags: ['scheming', 'greedy'],
            stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']),
            run: () => {
              if (m2) {
                addTempTrait(m2, 'drunk_on_treasure', 3);
                addMemory(m2, 'Trusted me with surplus tokens', 16, 5);
              }
              if (m1) addMemory(m1, 'Suspiciously empty hallway', -6, 3);
              return `By dinner, the hallway is spotless and ${m2Name} is wearing a brand-new velvet coat. Nobody asks follow-up questions.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_grounds_hoa_drama',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 18,
    spellNames: ['command tower', 'reliquary tower'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      return {
        id: 'sig_grounds_hoa_drama',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Real Estate Drama at ${spell.name}`,
        body: `The Castle Grounds Homeowners Association has convened an emergency meeting regarding ${spell.name}. ${m1Name} insists the mana plumbing is leaking into their bunk, while ${m2Name} wants to install an unauthorized hot tub on the roof.`,
        choices: [
          {
            label: `Approve ${m2Name}'s rooftop mana hot tub`,
            sub: `${m2Name} is ecstatic (+22 Opinion) & Vibing; ${m1Name} mutters (-12 Opinion).`,
            tags: ['chaotic', 'generous'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'generous']) - 8,
            run: () => {
              setCastleFlag(state, 'rooftop_hot_tub', true);
              if (m2) {
                addMemory(m2, 'Approved the rooftop hot tub!', 22, 5);
                addTempTrait(m2, 'vibing', 3);
              }
              if (m1) addMemory(m1, 'Ignored my plumbing complaint', -12, 4);
              queueFollowUp(state, {
                eventId: 'chain_hot_tub_ceiling_leak',
                dueTurn: state.turn + 2,
                spellId: spell.id,
                m1Id: m1?.id,
                m2Id: m2?.id,
                payload: { originalM1Name: m1Name, originalM2Name: m2Name },
              });
              return `The bubbles glow faint five-color mana and ${m2Name} hosts the party of the century. The ceiling downstairs drips slightly, which adds ambiance.`;
            },
          },
          {
            label: `Fix ${m1Name}'s mana plumbing and deny the hot tub`,
            sub: `${m1Name} appreciates it (+18 Opinion); ${m2Name} sulks (-12 Opinion). Authority +5.`,
            tags: ['lawful', 'cautious'],
            stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
            run: () => {
              if (m1) addMemory(m1, 'Fixed my mana plumbing!', 18, 5);
              if (m2) addMemory(m2, 'Vetoed my hot tub dreams', -12, 4);
              state.authority = clamp(state.authority + 5, 0, 100);
              return `Sensible infrastructure wins the day. ${m1Name} sends you a polite thank-you note written on an unused basic land.`;
            },
          },
          {
            label: `Tap ${spell.name} for mana and ignore the HOA entirely`,
            sub: `You get Mana-Flooded (3t, +0/+1), Authority -4, zero effort spent.`,
            tags: ['greedy', 'bold'],
            stressDelta: stressDeltaFor(cmdr, ['greedy']) - 6,
            run: () => {
              addTempTrait(cmdr, 'mana_flooded', 3);
              state.authority = clamp(state.authority - 4, 0, 100);
              return `You put on noise-canceling headphones and harvest pure mana while the HOA argues about fence heights for three hours.`;
            },
          },
        ],
      };
    },
  },
];
