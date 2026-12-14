import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  makeFeaturedCardFromSpell,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const SANCTUM_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_sanctum_saga_tapestry',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredWing: 'sanctum',
    requiredCategories: ['enchantment'],
    requiredTags: ['saga'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Hang ${spell.name} front and center above the Great Hall hearth`,
          sub: `Authority +8, you gain Main Character Aura (3t), ${m1Name} cheers (+14 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            setCastleFlag(state, 'saga_tapestry_hung', true);
            if (m1) addMemory(m1, `Hung ${spell.name} in the place of honor`, 14, 4);
            return `As Chapter I glows gold across the woven wool, the entire Great Hall hushes in awe. Even ${m2Name} admits the embroidery is immaculate.`;
          },
        },
        {
          label: `Let ${m2Name} narrate all three chapters as dinner theater`,
          sub: `${m2Name} gets Unbothered & Vibing (+18 Opinion), Stress -12, Authority +3.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 3, 0, 100);
            if (m2) {
              addTempTrait(m2, 'vibing', 3);
              addMemory(m2, `Starred in the ${spell.name} reading!`, 18, 5);
            }
            return `${m2Name} does all the character voices—including a surprisingly moving impression of Chapter III—while the 99 throws breadsticks in applause.`;
          },
        },
        {
          label: `Have the weavers stitch YOUR portrait subtly into Chapter III`,
          sub: `Authority +7, gain Hexproof Ego (3t), ${m1Name} eye-rolls (-10 Opinion).`,
          tags: ['ambitious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Inserted yourself into ${spell.name}`, -10, 4);
            return `Historically accurate? Debatable. Flattering to your jawline? Unquestionably.`;
          },
        },
      ];

      return {
        id: 'wing_sanctum_saga_tapestry',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Unfurling the Tapestry: ${spell.name}`,
        body: `A towering Saga tapestry—${spell.name}—has arrived in the Sanctum, its lore counters humming softly against the stone walls. ${m1Name} wants to hang it right above the banquet table, while ${m2Name} insists the drama of Chapter II will ruin everyone's digestion.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_sanctum_tax_protest',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredWing: 'sanctum',
    requiredCategories: ['enchantment'],
    requiredTags: ['tax_stax'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Double down on ${spell.name}—nobody acts without paying the {2} toll!`,
          sub: `Authority +10, gain Asking "Pay the {1}?" (3t), both minions grumble (-14 Opinion).`,
          tags: ['lawful', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'rhystic_cursed', 3);
            if (m1) addMemory(m1, `Enforced harsh ${spell.name} tolls`, -14, 5);
            if (m2) addMemory(m2, `Enforced harsh ${spell.name} tolls`, -14, 5);
            return `You nail a fresh brass tollbox beside every archway. The Great Hall slows to a glacial crawl, yet your Sovereign authority is airtight.`;
          },
        },
        {
          label: `Grant the 99 a "Castle Resident Exemption" from ${spell.name}`,
          sub: `All active minions gain +11 Opinion, Stress -10, Authority -4.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Exempted us from ${spell.name}`, 11, 4));
            return `"Tax the opponents, not the staff!" The picket signs immediately turn into celebratory banners.`;
          },
        },
        {
          label: `Distract the protestors by blaming ${m1Name} for drafting the fine print`,
          sub: `Authority +5, ${m1Name} takes the heat (-18 Opinion), ${m2Name} buys it (+8 Opinion).`,
          tags: ['scheming', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) addMemory(m1, `Scapegoated me for ${spell.name}!`, -18, 5);
            if (m2) addMemory(m2, `Exposed ${m1Name}'s stax clause`, 8, 3);
            return `You gesture gravely at ${m1Name}'s desk. Within seconds, the chanting mob pivots straight toward the wrong culprit.`;
          },
        },
      ];

      return {
        id: 'wing_sanctum_tax_protest',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Edict Protests Over ${spell.name}`,
        body: `A noisy picket line has formed outside the Sanctum beneath the glowing Castle Edict of ${spell.name}. ${m1Name} holds a sign reading "NO TAXATION WITHOUT CARD DRAW," while ${m2Name} complains it now takes {2} extra mana just to open the pantry door.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_sanctum_aura_prank',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredWing: 'sanctum',
    requiredCategories: ['enchantment'],
    requiredTags: ['aura_curse'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Peel ${spell.name} off ${m1Name}'s door and dispel the hex cleanly`,
          sub: `${m1Name} is deeply grateful (+20 Opinion), ${m2Name} pouts (-10 Opinion), Authority +4.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) addMemory(m1, `Lifted the ${spell.name} prank`, 20, 5);
            if (m2) addMemory(m2, `Ruined my ${spell.name} prank`, -10, 4);
            return `You peel the glowing sigil off the oak door with a butter knife. ${m1Name}'s slippers immediately stop hopping across the bedroom.`;
          },
        },
        {
          label: `Leave ${spell.name} attached—it's objectively hilarious`,
          sub: `${m2Name} cackles (+16 Opinion), Stress -10, ${m1Name} fumes (-18 Opinion) & gets Goaded.`,
          tags: ['chaotic', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'cruel']) - 10,
          run: () => {
            if (m2) addMemory(m2, `Let my ${spell.name} prank ride!`, 16, 4);
            if (m1) {
              addMemory(m1, `Refused to remove ${spell.name}`, -18, 5);
              addTempTrait(m1, 'goaded', 2);
            }
            return `You try to look stern and fail completely. ${m1Name} storms down the hall surrounded by sparkly enchanted fog.`;
          },
        },
        {
          label: `Re-attach ${spell.name} to ${m2Name}'s own doorknob as poetic justice`,
          sub: `Authority +7, ${m1Name} cheers (+16 Opinion), ${m2Name} gets Tapped Out (-14 Opinion).`,
          tags: ['scheming', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Turned ${spell.name} back on ${m2Name}`, 16, 4);
            if (m2) {
              addTempTrait(m2, 'tapped_out', 2);
              addMemory(m2, `Bounced my own ${spell.name} onto me`, -14, 4);
            }
            return `A flawless Aura redirect! ${m2Name} tries to leave their quarters and immediately walks sideways into a coat rack.`;
          },
        },
      ];

      return {
        id: 'wing_sanctum_aura_prank',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Sanctum Prank: Who Enchanted ${m1Name}'s Door?`,
        body: `Someone snuck out of the Sanctum last night and slapped ${spell.name} directly onto ${m1Name}'s bedroom door. Now everything inside their quarters hums with purple static while ${m2Name} whistles far too innocently down the corridor.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_sanctum_anthem_choir',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 12,
    requiredWing: 'sanctum',
    requiredCategories: ['enchantment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Tune ${spell.name}'s Sanctum wards into a glorious +1/+1 morning anthem`,
          sub: `Authority +7, ${m1Name} gets Main Character Aura (+16 Opinion), Stress -6.`,
          tags: ['bold', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 3);
              addMemory(m1, `Empowered by ${spell.name}'s anthem!`, 16, 4);
            }
            return `Golden resonance ripples through the rafters! Even the smallest 1/1 walks into breakfast flexing like a seasoned knight.`;
          },
        },
        {
          label: `Install soundproofing curtains over ${spell.name} after midnight`,
          sub: `${m2Name} sleeps like a baby (+16 Opinion), Stress -10, Authority -2.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (m2) {
              addTempTrait(m2, 'vibing', 3);
              addMemory(m2, `Quieted ${spell.name} at bedtime`, 16, 4);
            }
            return `Heavy velvet drapes muffle the Sanctum hum into a pleasant lullaby. Productivity—and naps—soar.`;
          },
        },
        {
          label: `Use the glowing enchantment aura to stage a dramatic Throne Room entrance`,
          sub: `You gain Main Character Aura (3t) & +8 Authority; Stoic minions silently judge.`,
          tags: ['ambitious', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'chaotic']),
          run: () => {
            addTempTrait(cmdr, 'inspiring_aura', 3);
            state.authority = clamp(state.authority + 8, 0, 100);
            return `You sweep through the Sanctum arch bathed in shimmering ${spell.name} backlighting. Nobody dares mention you practiced that entrance twice.`;
          },
        },
      ];

      return {
        id: 'wing_sanctum_anthem_choir',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Sanctum Resonance: The Chorus of ${spell.name}`,
        body: `The permanent ward of ${spell.name} has begun harmonizing with the castle's stone arches. ${m1Name} swears it makes them hit harder in sparring drills, while ${m2Name} says the constant angelic humming is ruining their afternoon crossword.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
