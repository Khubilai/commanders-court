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

export const GUEST_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_guest_vip_demands',
    wing: 'guest_wing',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredWing: 'guest_wing',
    requiredCategories: ['planeswalker'],
    requiredTags: ['planeswalker'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Pamper ${spell.name} with silk pillows and planar tea to keep their loyalty high`,
          sub: `Authority +6, Stress -8, but ${m1Name} becomes Overworked (-14 Opinion) running errands.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              addTempTrait(m1, 'overworked', 2);
              addMemory(m1, `Played bellhop for ${spell.name}`, -14, 4);
            }
            return `${spell.name} ticks up two loyalty counters and compliments your thread count, while ${m1Name} collapses dramatically in the laundry hallway.`;
          },
        },
        {
          label: `Hand ${spell.name} a broom and remind them this is a castle, not a resort`,
          sub: `Authority +9, gain Hexproof Ego (3t), both minions roar with laughter (+14 Opinion each).`,
          tags: ['bold', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'honest']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Humbled ${spell.name} in the Guest Wing!`, 14, 5);
            if (m2) addMemory(m2, `Humbled ${spell.name} in the Guest Wing!`, 14, 5);
            return `${spell.name} stares at the wooden broom as if you've handed them an uncurated draft chaff pile—then grudgingly respects your nerve.`;
          },
        },
        {
          label: `Charge ${spell.name} a "Multiverse Resort Fee" in Treasure`,
          sub: `Gain Drunk on Treasure (3t), Authority +5, ${m2Name} applauds the hustle (+10 Opinion).`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 4,
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Billed ${spell.name} for room service`, 10, 4);
            return `Every planeswalked-in pillow mint now costs {2}. Your vaults jingle happily before ${spell.name} even finishes unpacking.`;
          },
        },
      ];

      return {
        id: 'wing_guest_vip_demands',
        wing: 'guest_wing',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Guest Wing Rider: ${spell.name}'s VIP Demands`,
        body: `Your visiting Planeswalker dignitary ${spell.name} has slid a four-page hospitality rider under the Guest Wing door demanding lavender-scented mana springs, zero red-mana drafts, and "only blue M&Ms." ${m1Name} is sweating buckets while ${m2Name} begs you to say no.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_guest_diplomatic_blunder',
    wing: 'guest_wing',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'guest_wing',
    requiredCategories: ['planeswalker'],
    requiredTags: ['planeswalker'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Stand up for ${m1Name}—nobody insults a member of your 99 at your table!`,
          sub: `${m1Name} adores you (+24 Opinion) & gets Aura; Authority +6.`,
          tags: ['loyal', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              addMemory(m1, `Defended me against ${spell.name}!`, 24, 6);
              addTempTrait(m1, 'inspiring_aura', 3);
            }
            return `You set your goblet down with a sharp *clink*. "${m1Name} has won me more games than your ultimate ever has." The dining table erupts into cheers.`;
          },
        },
        {
          label: `Smooth it over with vintage Ravnican wine and diplomatic charm`,
          sub: `Stress -12, Authority +4, ${m2Name} approves (+10 Opinion).`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m2) addMemory(m2, `Saved the Guest Wing dinner`, 10, 4);
            return `A well-timed toast and a tray of spiced pastries defuse the awkward silence before anyone starts slinging minus abilities across the soup.`;
          },
        },
        {
          label: `Challenge ${spell.name} to a loud bragging contest over who has better flavor text`,
          sub: `You gain Combo Monologuing (2t) & +8 Authority; Chaotic minions cheer.`,
          tags: ['chaotic', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'ambitious']),
          run: () => {
            addTempTrait(cmdr, 'monologuing', 2);
            state.authority = clamp(state.authority + 8, 0, 100);
            return `Twenty minutes of theatrical lore-flexing later, ${spell.name} concedes defeat over dessert and signs a guestbook entry praising your Reign.`;
          },
        },
      ];

      return {
        id: 'wing_guest_diplomatic_blunder',
        wing: 'guest_wing',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Dinner Disaster in the Guest Wing with ${spell.name}`,
        body: `Midway through a formal banquet in the Guest Wing, visiting dignitary ${spell.name} loudly mistakes ${m1Name} for "a charming little 1/1 token" and asks them to fetch more ice. Forks freeze in mid-air while ${m2Name} braces for an international incident.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_guest_faction_courting',
    wing: 'guest_wing',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'guest_wing',
    requiredCategories: ['planeswalker'],
    requiredTags: ['planeswalker'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Burst into the Guest Wing parlor and remind everyone who sits in the Throne Room`,
          sub: `Authority +10, slows active plots, ${m1Name} looks sheepish (-12 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 18);
            });
            if (m1) addMemory(m1, `Broke up my VIP chat with ${spell.name}`, -12, 4);
            return `You kick open the Guest Wing parlor doors. ${spell.name} innocently sips tea while ${m1Name} rapidly shoves a "New Commander?" brochure under a cushion.`;
          },
        },
        {
          label: `Crash the parlor casually and turn it into an open strategy huddle`,
          sub: `${m1Name} & ${m2Name} warm up (+12 Opinion each), Stress -8, Authority +4.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) addMemory(m1, `Included me in the ${spell.name} summit`, 12, 4);
            if (m2) addMemory(m2, `Included me in the ${spell.name} summit`, 12, 4);
            return `You pull up an extra armchair with a plate of scones. What started as whispered politicking turns into a genuinely brilliant win-line brainstorm.`;
          },
        },
        {
          label: `Bug the Guest Wing tea service so ${m2Name} reports every word back to you`,
          sub: `Gain Hexproof Ego (3t), Authority +7, ${m2Name} grins (+14 Opinion).`,
          tags: ['scheming', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            setCastleFlag(state, 'guest_wing_bugged', true);
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m2) addMemory(m2, `Made me Guest Wing spymaster`, 14, 4);
            return `A tiny enchanted teapot relays every syllable straight to the Throne Room. Turns out ${spell.name} was mostly just complaining about Commander Tax.`;
          },
        },
      ];

      return {
        id: 'wing_guest_faction_courting',
        wing: 'guest_wing',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Parlor Whispers: ${spell.name} Holds Private Audiences`,
        body: `Your scouts report that ${spell.name} has been inviting minions—starting with ${m1Name}—into the Guest Wing for late-night "planar networking." ${m2Name} warns that visiting Planeswalkers love stirring up court intrigue right before they planeswalk away.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
