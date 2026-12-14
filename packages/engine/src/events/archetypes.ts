import { addMemory, addTempTrait } from '../mutations.js';
import { getEffectiveStats } from '../opinion.js';
import { clamp } from '../utils.js';
import type { EventChoice, EventDefinition } from '../types.js';
import { injectCommanderBonusChoice } from './bonusChoices.js';
import {
  getSpellWing,
  makeFeaturedCardFromSpell,
  resolveEventCast,
  stressDeltaFor,
} from './helpers.js';

export const ARCHETYPE_EVENTS: EventDefinition[] = [
  {
    id: 'arch_instant_stack_crisis',
    wing: 'library',
    source: 'spell',
    cooldown: 2,
    baseWeight: 10,
    requiredCategories: ['instant'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const cStats = getEffectiveStats(cmdr);
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Seize priority and resolve ${spell.name} with flair`,
          sub: `Power / Toughness test. Impress the court (+Authority & Aura) or fizzle spectacularly!`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']),
          run: () => {
            const score =
              Math.max(cStats.power.total, cStats.toughness.total) + Math.floor(Math.random() * 5);
            if (score >= 6) {
              addTempTrait(cmdr, 'inspiring_aura', 3);
              state.authority = clamp(state.authority + 7, 0, 100);
              if (m1) addMemory(m1, `Handled ${spell.name} like a pro`, 14, 4);
              return `You catch ${m1Name}'s toast mid-air, resolve ${spell.name} cleanly, and strike a pose. The 99 gives it a 9.5/10.`;
            }
            addTempTrait(cmdr, 'summoning_sick', 2);
            state.authority = clamp(state.authority - 4, 0, 100);
            return `You misread the timing rules and accidentally target your own teacup. ${m2Name} tries—and fails—not to giggle.`;
          },
        },
        {
          label: `Let ${m1Name} handle the stack trigger`,
          sub: `${m1Name} feels trusted (+18 Opinion), though they might get Tapped Out.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 6,
          run: () => {
            if (m1) {
              addMemory(m1, `Trusted me with ${spell.name}`, 18, 5);
              addTempTrait(m1, 'tapped_out', 2);
            }
            return `${m1Name} heroically dives across the table to resolve ${spell.name}, landing sideways on the carpet with a proud thumbs-up.`;
          },
        },
        {
          label: `Blame ${m2Name} for messing up the stack`,
          sub: `Save face (+5 Authority), but ${m2Name} gets grumpy (-16 Opinion).`,
          tags: ['scheming', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Blamed me for ${spell.name}`, -16, 5);
            if (m1) addMemory(m1, 'Deflected blame onto my rival', 8, 3);
            return `"Honestly, ${m2Name}, read the Comprehensive Rules!" ${m2Name} fumes while frantically flipping through a 300-page PDF.`;
          },
        },
      ];

      return {
        id: 'arch_instant_stack_crisis',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Sudden Stack Crisis: ${spell.name}!`,
        body: `Out of nowhere, ${spell.name} flashes onto the stack mid-breakfast! ${m1Name} drops their toast in slow motion while ${m2Name} yells, "IN RESPONSE, I DO SOMETHING EQUALLY ILL-ADVISED!" All eyes snap to you for priority.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'arch_sorcery_grand_ritual',
    wing: 'library',
    source: 'spell',
    cooldown: 2,
    baseWeight: 10,
    requiredCategories: ['sorcery'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Pour extra mana into ${spell.name} for maximum spectacle`,
          sub: `Authority +8, ${m1Name} cheers (+14 Opinion), but you risk Mildly On Fire or Mana-Flooded.`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Spectacular ${spell.name} ritual!`, 14, 4);
            addTempTrait(cmdr, Math.random() < 0.5 ? 'mana_flooded' : 'on_fire', 2);
            return `Pyrotechnics blast through the skylight! The ritual succeeds gloriously, though the drapes are now smoldering.`;
          },
        },
        {
          label: `Turn the casting into a relaxed team-building picnic`,
          sub: `Everyone gets +8 Opinion memory and you lose 12 Stress. Authority -3.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous']) - 12,
          run: () => {
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `${spell.name} picnic`, 8, 4));
            state.authority = clamp(state.authority - 3, 0, 100);
            return `Who knew ${spell.name} paired so nicely with cucumber sandwiches? Even ${m2Name} stays for seconds.`;
          },
        },
        {
          label: `Demand ${m2Name} do all the mana-channelling grunt work`,
          sub: `${m2Name} becomes Overworked (-16 Opinion), Authority +6, you stay fresh!`,
          tags: ['greedy', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m2) {
              addTempTrait(m2, 'overworked', 3);
              addMemory(m2, `Made me channel ${spell.name} alone`, -16, 5);
            }
            return `You supervise from a velvet recliner while ${m2Name} sweats buckets carrying the whole mana curve on their back.`;
          },
        },
      ];

      return {
        id: 'arch_sorcery_grand_ritual',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Grand Ritual: The Casting of ${spell.name}`,
        body: `You announce a formal Sorcery-speed casting of ${spell.name}. ${m1Name} brought ceremonial snacks, ${m2Name} is complaining that this could have been an email, and arcane sparks are licking the curtains.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'arch_artifact_tinkering',
    wing: 'treasury',
    source: 'spell',
    cooldown: 2,
    baseWeight: 10,
    requiredCategories: ['artifact'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Let ${m2Name} whack ${spell.name} with a rock (percussive maintenance)`,
          sub: `Power/Chaos gamble! Either boosts Authority +9 or causes chaos for ${m2Name}.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']),
          run: () => {
            if (Math.random() < 0.6) {
              state.authority = clamp(state.authority + 9, 0, 100);
              if (m2) {
                addMemory(m2, `My rock fixed ${spell.name}!`, 20, 5);
                addTempTrait(m2, 'vibing', 3);
              }
              return `*BONK.* The artifact purrs like a kitten and spits out two extra mana! ${m2Name} smirks triumphantly.`;
            }
            if (m2) {
              addTempTrait(m2, 'on_fire', 2);
              addMemory(m2, `${spell.name} exploded on me`, -10, 4);
            }
            return `*KABOOM!* Sparks shower the room. ${m2Name}'s eyebrows are gone, and ${m1Name} yells "I TOLD YOU SO!"`;
          },
        },
        {
          label: `Forgive ${m1Name} and tinker with ${spell.name} together`,
          sub: `${m1Name} warms up to you (+18 Opinion), you lose 8 Stress.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 8,
          run: () => {
            if (m1) addMemory(m1, `Fixed ${spell.name} together`, 18, 5);
            return `Turns out ${m1Name} just dropped a pretzel inside the gears. Bonding over artifact repair feels weirdly cozy.`;
          },
        },
        {
          label: `Charge both of them a "Relic Maintenance Fee"`,
          sub: `You get Drunk on Treasure (3t), Authority +5, both minions grumble (-12 Opinion).`,
          tags: ['greedy', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'lawful']),
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) addMemory(m1, 'Charged me an artifact fine', -12, 4);
            if (m2) addMemory(m2, 'Charged me an artifact fine', -12, 4);
            return `You slap an invoice on both of their foreheads. The treasury is richer; the breakroom gossip is spicier.`;
          },
        },
      ];

      return {
        id: 'arch_artifact_tinkering',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Who Touched ${spell.name}?!`,
        body: `Your prized artifact ${spell.name} is making a rhythmic *clunk-whirrr-beep* noise it definitely didn't make yesterday. ${m1Name} is holding a suspicious wrench behind their back, while ${m2Name} offers to "fix it by hitting it with a rock."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'arch_enchantment_edict',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 2,
    baseWeight: 10,
    requiredCategories: ['enchantment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Crank ${spell.name} up to eleven!`,
          sub: `Authority +8, ${m1Name} gets Main Character Aura (+16 Opinion), ${m2Name} hates it (-16 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 3);
              addMemory(m1, `Boosted ${spell.name}!`, 16, 5);
            }
            if (m2) addMemory(m2, 'Static-flavored soup', -16, 4);
            return `The chandelier floats six inches off the ceiling. ${m1Name} feels invincible while ${m2Name}'s hair stands straight up.`;
          },
        },
        {
          label: `Dial back the enchantment so everyone can sleep`,
          sub: `${m2Name} is grateful (+18 Opinion), Stress -10, Authority -2.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 10,
          run: () => {
            if (m2) {
              addMemory(m2, `Toned down ${spell.name}`, 18, 5);
              addTempTrait(m2, 'vibing', 3);
            }
            state.authority = clamp(state.authority - 2, 0, 100);
            return `The humming fades to a soothing lo-fi crackle. Soup tastes normal again, and everyone sleeps a full eight hours.`;
          },
        },
        {
          label: `Deliver a 45-minute lecture on how ${spell.name} synergizes with the deck`,
          sub: `You gain Combo Monologuing (3t) and +6 Authority.`,
          tags: ['lawful'],
          stressDelta: stressDeltaFor(cmdr, ['lawful']),
          run: () => {
            addTempTrait(cmdr, 'monologuing', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            return `You wheel out a whiteboard covered in red yarn. Half the minions take notes; the other half fake summoning sickness to leave early.`;
          },
        },
      ];

      return {
        id: 'arch_enchantment_edict',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Living Under ${spell.name}`,
        body: `The lingering magic of ${spell.name} has been humming through the castle walls all week. ${m1Name} swears it's giving them uncanny powers, while ${m2Name} complains it makes all the soup taste faintly like static electricity.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'arch_planeswalker_guest',
    wing: 'guest_wing',
    source: 'spell',
    cooldown: 2,
    baseWeight: 12,
    requiredCategories: ['planeswalker'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Remind them whose Command Zone this is!`,
          sub: `Authority +10, you gain Hexproof Ego (3t), loyal minions cheer (+10 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Stood up to ${spell.name}!`, 14, 4);
            return `"Notice how YOU'RE in the 99 and I'M on the throne?" ${spell.name} blinks, coughs politely, and ticks up a loyalty counter in silence.`;
          },
        },
        {
          label: `Roll out the red carpet and ask for Multiverse gossip`,
          sub: `Stress -14, ${m1Name} gets jealous of the VIP treatment (-10 Opinion).`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 14,
          run: () => {
            if (m1) addMemory(m1, `Ignored me for ${spell.name}`, -10, 4);
            addTempTrait(cmdr, 'vibing', 3);
            return `You swap outrageous stories about Ravnica over tea. Refreshing! Though ${m1Name} grumbles about "Planeswalker privilege."`;
          },
        },
        {
          label: `Convince ${spell.name} to give ${m1Name} a pep talk`,
          sub: `${m1Name} gets Main Character Aura (+20 Opinion)!`,
          tags: ['loyal', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'generous']),
          run: () => {
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 4);
              addMemory(m1, `Introduced me to ${spell.name}!`, 20, 5);
            }
            return `${m1Name} gets an autograph on their shield and walks on clouds for the rest of the week.`;
          },
        },
      ];

      return {
        id: 'arch_planeswalker_guest',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Unannounced Guest: ${spell.name} Drops By`,
        body: `A shimmering tear in the Blind Eternities opens in the Guest Wing and ${spell.name} strolls in with massive main-character energy. They immediately start critiquing your deck's mana curve in front of ${m1Name}.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
