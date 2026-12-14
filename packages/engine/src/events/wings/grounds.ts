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

export const GROUNDS_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_grounds_border_dispute',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'grounds',
    requiredCategories: ['land'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Plant your house banner firmly across ${spell.name} and expand the fence`,
          sub: `Authority +8, ${m1Name} cheers (+14 Opinion), you gain Mana-Flooded (2t).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'mana_flooded', 2);
            if (m1) addMemory(m1, `Defended our ${spell.name} borders!`, 14, 4);
            return `You hammer your gilded survey stake straight into the mana vein. The neighboring estate grumbles, yet nobody tries to Strip Mine your hedge line.`;
          },
        },
        {
          label: `Negotiate a civilized fence-sharing treaty with the Groundskeepers`,
          sub: `Stress -10, ${m2Name} appreciates the diplomacy (+16 Opinion), Authority +3.`,
          tags: ['cautious', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'honest']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 3, 0, 100);
            if (m2) addMemory(m2, `Peaceful ${spell.name} border treaty`, 16, 4);
            return `A crisp parchment map, two shaken hands, and an agreement on who trims the ivy along ${spell.name}. Surprisingly painless!`;
          },
        },
        {
          label: `Declare ${spell.name} a "Tax-Free Picnic Meadow" for the Court`,
          sub: `All active minions gain +9 Opinion, you gain Unbothered & Vibing (2t), Authority -3.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            addTempTrait(cmdr, 'vibing', 2);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Lovely picnic out at ${spell.name}`, 9, 4));
            return `Checkered blankets cover the disputed lawn before anyone can argue property law. Hard to fight over borders with fresh lemon tarts in hand.`;
          },
        },
      ];

      return {
        id: 'wing_grounds_border_dispute',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Estate Survey Dispute at ${spell.name}`,
        body: `Someone moved the stone boundary markers around ${spell.name} three feet to the left overnight. ${m1Name} wants to march out with pitchforks and reclaim the mana vein, while ${m2Name} insists the real culprit is an overeager badger.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_grounds_crypt_renovation',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'grounds',
    requiredCategories: ['land'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Renovate ${spell.name} with dramatic gothic archways and mood lanterns`,
          sub: `Authority +7, ${m1Name} loves the aesthetic (+16 Opinion), Undying minions cheer.`,
          tags: ['ambitious', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            setCastleFlag(state, 'grounds_gothic_renovation', true);
            if (m1) addMemory(m1, `Upgraded ${spell.name} with gothic flair`, 16, 4);
            return `Mist coils artfully around the new stone pillars of ${spell.name}. Property value—and spooky ambiance—just doubled.`;
          },
        },
        {
          label: `Install proper drainage so the Crypts stop flooding during rainstorms`,
          sub: `${m2Name} sighs in relief (+18 Opinion), Stress -10, Authority +4.`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m2) addMemory(m2, `Fixed the ${spell.name} drainage!`, 18, 5);
            return `Not glamorous, yet nobody's boots squelch when visiting ${spell.name} anymore. ${m2Name} calls it the finest decree of your reign.`;
          },
        },
        {
          label: `Have ${m1Name} and ${m2Name} dig a secret shortcut tunnel beneath ${spell.name}`,
          sub: `Authority +6, both minions get Overworked (-8 Opinion), slows active plots.`,
          tags: ['scheming', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            setCastleFlag(state, 'secret_grounds_tunnel', true);
            if (m1) {
              addTempTrait(m1, 'overworked', 2);
              addMemory(m1, `Dug a secret tunnel under ${spell.name}`, -8, 4);
            }
            if (m2) {
              addTempTrait(m2, 'overworked', 2);
              addMemory(m2, `Dug a secret tunnel under ${spell.name}`, -8, 4);
            }
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 12);
            });
            return `A hidden stone hatch now connects the outer grounds directly to the Throne Room pantry. Muddy work, brilliant escape route.`;
          },
        },
      ];

      return {
        id: 'wing_grounds_crypt_renovation',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Groundskeeping Overhaul: ${spell.name}`,
        body: `Your groundskeepers have flagged ${spell.name} for overdue estate maintenance. ${m1Name} pitched an extravagant renovation featuring gargoyle fountains, while ${m2Name} just begs you to patch the soggy footpath leading down toward the Crypts.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_grounds_outer_tower_toll',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredWing: 'grounds',
    requiredCategories: ['land'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Keep the {1} watchtower toll—revenue is revenue!`,
          sub: `Gain Drunk on Treasure (3t), Authority +6, ${m2Name} fumes (-14 Opinion).`,
          tags: ['greedy', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'lawful']),
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) addMemory(m1, `Backed my ${spell.name} tollgate`, 12, 4);
            if (m2) addMemory(m2, `Charged me {1} to walk past ${spell.name}`, -14, 4);
            return `You split the toll box 70/30 with ${m1Name}. The Treasury gleams, though ${m2Name} now climbs the ivy wall out of sheer spite.`;
          },
        },
        {
          label: `Tear down ${m1Name}'s makeshift tollbooth and restore free passage`,
          sub: `${m2Name} cheers (+18 Opinion), ${m1Name} pouts (-12 Opinion), Authority +4.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m2) addMemory(m2, `Abolished the bogus ${spell.name} toll`, 18, 5);
            if (m1) addMemory(m1, `Shut down my ${spell.name} side hustle`, -12, 4);
            return `You kick over the cardboard tollgate with royal dignity. The supply road past ${spell.name} flows freely once more.`;
          },
        },
        {
          label: `Staff the outer post at ${spell.name} with rotating night-watch shifts`,
          sub: `Authority +7, Stress -6, Loyal/Stoic minions respect the discipline (+10 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            state.minions
              .filter(
                (m) =>
                  !m.sideboarded &&
                  (m.permTraits.includes('loyal') || m.permTraits.includes('stoic')),
              )
              .forEach((m) => addMemory(m, `Organized proper ${spell.name} patrols`, 10, 4));
            return `Lanterns burn steadily along ${spell.name} all night, keeping wandering aggro decks off your castle lawn.`;
          },
        },
      ];

      return {
        id: 'wing_grounds_outer_tower_toll',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Outer-Tower Politics at ${spell.name}`,
        body: `While strolling the Castle Grounds near ${spell.name}, you discover ${m1Name} has erected an unauthorized wooden tollbooth charging {1} mana to anyone crossing the bridge. ${m2Name} is furious—especially since they don't even carry loose change.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
