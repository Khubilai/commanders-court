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

export const GROUNDS_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_hot_tub_ceiling_leak',
    wing: 'grounds',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'grounds');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Reinforce the roof beams with enchanted ironwood—keep the hot tub!`,
          sub: `${m2Name} is ecstatic (+16 Opinion), sets Hot Tub Reinforced, and sets up a Grand Gala in 2 turns!`,
          tags: ['bold', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'generous']) - 6,
          run: () => {
            setCastleFlag(state, 'hot_tub_reinforced', true);
            if (m2) addMemory(m2, `Saved the rooftop hot tub!`, 16, 5);
            if (m1) addMemory(m1, `Finally stopped the soup drips`, 10, 4);
            queueFollowUp(state, {
              eventId: 'chain_hot_tub_gala',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: {
                originalM1Name: m1Name,
                originalM2Name: m2Name,
              },
            });
            return `Castle masons bolt colossal runed girders underneath ${spell.name}'s roof deck. Not a single drop leaks—and the bubbles glow brighter than ever!`;
          },
        },
        {
          label: `Pull the plug and condemn the rooftop hot tub immediately`,
          sub: `Authority +8, ${m1Name} cheers (+16 Opinion), ${m2Name} mourns (-18 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            setCastleFlag(state, 'rooftop_hot_tub', false);
            if (m1) addMemory(m1, `Drained that cursed rooftop hot tub`, 16, 5);
            if (m2) addMemory(m2, `Drained my glorious hot tub!`, -18, 5);
            return `A rainbow waterfall pours off the battlements onto the lawn below. The ceiling dries out, though ${m2Name} wears a mournful bathrobe for days.`;
          },
        },
        {
          label: `Pass out tiny cocktail umbrellas and rebrand it an "Indoor Mana Waterfall"`,
          sub: `Stress -10, you gain Mana-Flooded (2t), Chaotic minions love it!`,
          tags: ['chaotic', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'humble']) - 10,
          run: () => {
            addTempTrait(cmdr, 'mana_flooded', 2);
            setCastleFlag(state, 'castle_indoor_rain', true);
            if (m2) addMemory(m2, `Genius indoor waterfall spin!`, 12, 4);
            if (m1) addMemory(m1, `My soup is still 40% bathwater`, -12, 4);
            return `Marketing solves everything! Guests call the shimmering ceiling drizzle "bold Simic-inspired architecture."`;
          },
        },
      ];

      return {
        id: 'chain_hot_tub_ceiling_leak',
        wing: 'grounds',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Rooftop Hot Tub Inspection: Ceiling Critical!`,
        body: `Remember approving that unauthorized rooftop mana hot tub above ${spell.name}? Five-color foam is now dripping straight through the Great Hall chandelier into the evening stew! ${m1Name}${m1AbsenceNote} is holding a bucket yelling "I WARNED YOU," while ${m2Name} insists it's "just a tiny structural weep."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'chain_hot_tub_gala',
    wing: 'grounds',
    source: 'followup',
    cooldown: 5,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'grounds');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Host the Grand Rooftop Mana-Spa Gala for the entire 99`,
          sub: `All active minions gain +15 Opinion, Stress -16, you gain Unbothered & Vibing (3t)!`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 16,
          run: () => {
            addTempTrait(cmdr, 'vibing', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Legendary Rooftop Mana-Spa Gala!`, 15, 5));
            return `Lanterns float above ${spell.name}, five-color steam rises into the starlight, and even ${m1Name} admits the reinforced hot tub was pure genius.`;
          },
        },
        {
          label: `Turn it into an exclusive VIP Lounge for top-opinion loyalists`,
          sub: `Authority +10, you gain Main Character Aura (3t), ${m2Name} feels special (+18 Opinion).`,
          tags: ['ambitious', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            if (m2) addMemory(m2, `Invited me to the VIP Rooftop Spa`, 18, 5);
            return `Velvet ropes on the castle roof! Suddenly every schemer in the 99 is trying to raise their Opinion just to earn a towel pass.`;
          },
        },
        {
          label: `Keep the rooftop spa strictly for quiet solo Commander decompression`,
          sub: `Stress -20, you gain Hexproof Ego (3t), Authority +2.`,
          tags: ['cautious', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'humble']) - 20,
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 2, 0, 100);
            return `No plots, no rules debates, just warm glowing bubbles overlooking the Castle Grounds under the stars. Absolute bliss.`;
          },
        },
      ];

      return {
        id: 'chain_hot_tub_gala',
        wing: 'grounds',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Grand Opening: The ${spell.name} Rooftop Mana-Spa!`,
        body: `Your reinforced rooftop hot tub overlooking ${spell.name} passed structural inspection with flying colors! ${m2Name} has strung twinkling lanterns along the battlements while ${m1Name} begrudgingly shows up with a fresh fluffy towel.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
