import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  findPairByOpinion,
  findTraitPair,
  getActiveCastlePolicyNote,
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  stressDeltaFor,
} from '../helpers.js';

export const TRAIT_CLASH_EVENTS: EventDefinition[] = [
  {
    id: 'court_clash_greedy_generous',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 12,
    canTrigger: ({ state }) => Boolean(findTraitPair(state, 'greedy', 'generous')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const pair = findTraitPair(state, 'greedy', 'generous');
      const m1 = pair?.[0] ?? state.minions.find((m) => !m.sideboarded);
      const m2 = pair?.[1] ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const m1Name = m1 ? m1.name : 'a Greedy courtier';
      const m2Name = m2 ? m2.name : 'a Generous courtier';
      const spell = getFallbackSpellCard(state, 'great_hall');
      const policyNote = getActiveCastlePolicyNote(state);

      const choices: EventChoice[] = [
        {
          label: `Side with ${m2Name}—share the Treasure bowl with the entire Great Hall!`,
          sub: `${m2Name} beams (+20 Opinion), all minions cheer (+6 Opinion), ${m1Name} hisses (-16 Opinion).`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 8,
          run: () => {
            if (m2) addMemory(m2, `Backed my generous feast!`, 20, 5);
            if (m1) addMemory(m1, `Gave away my shiny Treasure pile`, -16, 4);
            state.minions
              .filter((m) => !m.sideboarded && m.id !== m1?.id)
              .forEach((m) => addMemory(m, `Great Hall Treasure sharing`, 6, 3));
            return `${m2Name} happily hands out shiny gold tokens like party favors while ${m1Name} clutches an empty coin purse in visible distress.`;
          },
        },
        {
          label: `Back ${m1Name} and tax every freebie in the banquet hall`,
          sub: `Authority +7, you gain Drunk on Treasure (3t), ${m1Name} grins (+18 Opinion), ${m2Name} frowns (-16 Opinion).`,
          tags: ['greedy', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            if (m1) addMemory(m1, `Defended sound Treasury greed!`, 18, 5);
            if (m2) addMemory(m2, `Taxed my charity banquet`, -16, 4);
            return `"Nothing in Commander is truly free!" ${m1Name} high-fives you over a clinking jar of {1} taxes while ${m2Name} sighs deeply.`;
          },
        },
        {
          label: `Make them co-chair a "Fiscally Responsible Potluck"`,
          sub: `Stress -8, Authority +4, improves their pair opinion (+14)!`,
          tags: ['cautious', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'humble']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1 && m2) {
              const key = [m1.id, m2.id].sort().join('::');
              state.pairMods[key] = clamp((state.pairMods[key] || 0) + 14, -60, 60);
              addMemory(m1, `Fair Great Hall compromise`, 8, 4);
              addMemory(m2, `Fair Great Hall compromise`, 8, 4);
            }
            return `Everyone brings one dish and keeps their own Treasure tokens. Miraculously, ${m1Name} and ${m2Name} stop throwing bread rolls at each other.`;
          },
        },
      ];

      return {
        id: 'court_clash_greedy_generous',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Great Hall Clash: Greed vs. Generosity`,
        body: `Dinner in the Great Hall${policyNote} has erupted into an ideological food fight: ${m2Name} tried to hand out complimentary Treasure tokens from the sideboard, and ${m1Name} dove across the table screaming about "reckless mana inflation."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'court_clash_chaotic_perfectionist',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 12,
    canTrigger: ({ state }) => Boolean(findTraitPair(state, 'chaotic', 'perfectionist')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const pair = findTraitPair(state, 'chaotic', 'perfectionist');
      const m1 = pair?.[0] ?? state.minions.find((m) => !m.sideboarded);
      const m2 = pair?.[1] ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const m1Name = m1 ? m1.name : 'a Chaotic courtier';
      const m2Name = m2 ? m2.name : 'a Perfectionist courtier';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Enforce ${m2Name}'s color-coded seating chart down to the millimeter`,
          sub: `Authority +7, ${m2Name} is thrilled (+20 Opinion), ${m1Name} rebels (-16 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m2) {
              addMemory(m2, `Upheld immaculate Great Hall order!`, 20, 5);
              addTempTrait(m2, 'vibing', 3);
            }
            if (m1) addMemory(m1, `Crushed my spontaneous fun`, -16, 4);
            return `Every goblet sits at an exact 90-degree angle. ${m2Name} wipes away a tear of joy while ${m1Name} quietly balances a spoon on their nose in protest.`;
          },
        },
        {
          label: `Embrace ${m1Name}'s musical-chairs chaos!`,
          sub: `Stress -12, ${m1Name} cheers (+20 Opinion), ${m2Name} twitches (-16 Opinion), Authority -2.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']) - 12,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (m1) {
              addMemory(m1, `Approved my Great Hall chaos!`, 20, 5);
              addTempTrait(m1, 'greaves_zoomies', 2);
            }
            if (m2) addMemory(m2, `Let the table turn into anarchy`, -16, 4);
            return `You flip a coin and yell "SWITCH SEATS!" Half the court scrambles laughing while ${m2Name} clutches a ruler like a life preserver.`;
          },
        },
        {
          label: `Split the Great Hall down the middle with velvet tape: "Order" vs. "Chaos"`,
          sub: `Authority +4, Stress -6, both sides oddly respect the boundary (+8 Opinion each).`,
          tags: ['scheming', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) addMemory(m1, `Gave me my own Chaos Zone`, 8, 4);
            if (m2) addMemory(m2, `Gave me a Chaos-Free Sanctuary`, 8, 4);
            return `Left side: symmetrical forks and quiet nodding. Right side: juggling flaming pretzels. Truly a castle for all playstyles.`;
          },
        },
      ];

      return {
        id: 'court_clash_chaotic_perfectionist',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Order vs. Chaos at the Banquet Table`,
        body: `${m2Name} spent three hours arranging the Great Hall's +1/+1 counters and silverware in pristine geometric rows—only for ${m1Name} to sprint through tossing confetti and spinning every goblet upside-down. Both are glaring at you for a verdict.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'court_clash_bloodthirsty_pacifist',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 12,
    canTrigger: ({ state }) => Boolean(findTraitPair(state, 'bloodthirsty', 'pacifist')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const pair = findTraitPair(state, 'bloodthirsty', 'pacifist');
      const m1 = pair?.[0] ?? state.minions.find((m) => !m.sideboarded);
      const m2 = pair?.[1] ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const m1Name = m1 ? m1.name : 'a Bloodthirsty courtier';
      const m2Name = m2 ? m2.name : 'a Pacifist courtier';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Schedule double Combat Drills with ${m1Name}`,
          sub: `Authority +8, ${m1Name} roars (+20 Opinion), ${m2Name} despairs (-18 Opinion).`,
          tags: ['bold', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Approved double Combat Phases!`, 20, 5);
            if (m2) addMemory(m2, `Refused my peaceful ramp petition`, -18, 5);
            return `Battle drums rattle the goblets! ${m1Name} sharpens two axes at once while ${m2Name} retreats to the herb garden.`;
          },
        },
        {
          label: `Support ${m2Name}'s "No Turning Sideways Before Noon" peace treaty`,
          sub: `Stress -12, ${m2Name} glows (+20 Opinion), ${m1Name} gets Goaded (-16 Opinion).`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'cautious']) - 12,
          run: () => {
            if (m2) {
              addMemory(m2, `Passed my morning peace treaty!`, 20, 5);
              addTempTrait(m2, 'vibing', 3);
            }
            if (m1) {
              addMemory(m1, `Banned morning combat!`, -16, 4);
              addTempTrait(m1, 'goaded', 2);
            }
            return `Morning tea flows peacefully across the Great Hall, though ${m1Name} spends the whole time aggressively arm-wrestling a statue.`;
          },
        },
        {
          label: `Channel ${m1Name}'s energy into chopping firewood for ${m2Name}'s tea kettle`,
          sub: `Authority +5, Stress -6, both somehow gain +10 Opinion and +12 pair rapport!`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1 && m2) {
              const key = [m1.id, m2.id].sort().join('::');
              state.pairMods[key] = clamp((state.pairMods[key] || 0) + 12, -60, 60);
              addMemory(m1, `Glorious firewood combat!`, 10, 4);
              addMemory(m2, `Finally had enough tea firewood`, 10, 4);
            }
            return `${m1Name} obliterates a cord of oak logs in record time while ${m2Name} pours them a steaming cup of chamomile. Unexpected harmony!`;
          },
        },
      ];

      return {
        id: 'court_clash_bloodthirsty_pacifist',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Combat Phase vs. Tea Time`,
        body: `${m1Name} wants to replace morning announcements with full-contact courtyard brawling, while ${m2Name} is holding up a hand-painted banner reading "CAN'T WE ALL JUST RAMP?" The Great Hall is waiting for your royal decree.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'court_pair_rivalry_feud',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 13,
    canTrigger: ({ state }) => Boolean(findPairByOpinion(state, 'rival', -20)),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const pair = findPairByOpinion(state, 'rival', -20);
      const m1 = pair?.a ?? state.minions.find((m) => !m.sideboarded);
      const m2 = pair?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const m1Name = m1 ? m1.name : 'your first rival';
      const m2Name = m2 ? m2.name : 'your second rival';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Mediate their petty feud with a mandatory Trust-Fall Workshop`,
          sub: `Improves their pair opinion by +24, Stress -6, Authority +4.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1 && m2) {
              const key = [m1.id, m2.id].sort().join('::');
              state.pairMods[key] = clamp((state.pairMods[key] || 0) + 24, -60, 60);
              addMemory(m1, `Mediated my rivalry with ${m2Name}`, 8, 4);
              addMemory(m2, `Mediated my rivalry with ${m1Name}`, 8, 4);
            }
            return `After only two suspiciously late catches, ${m1Name} and ${m2Name} grudgingly admit they both hate getting counterspelled more than they hate each other.`;
          },
        },
        {
          label: `Stoke their rivalry quietly—busy rivals don't plot against the Throne`,
          sub: `Authority +8, slows active plots, worsens their pair feud (-16).`,
          tags: ['scheming', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 15);
            });
            if (m1 && m2) {
              const key = [m1.id, m2.id].sort().join('::');
              state.pairMods[key] = clamp((state.pairMods[key] || 0) - 16, -60, 60);
            }
            return `Divide and conquer! You casually mention that ${m2Name} insulted ${m1Name}'s mana value, then sip wine while they bicker all week.`;
          },
        },
        {
          label: `Tell both of them to knock it off or spend a turn in the Dungeons`,
          sub: `Authority +6, both get Tapped Out (-10 Opinion each), restores instant silence.`,
          tags: ['lawful', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              addMemory(m1, `Threatened me with the Dungeons`, -10, 4);
              addTempTrait(m1, 'tapped_out', 2);
            }
            if (m2) {
              addMemory(m2, `Threatened me with the Dungeons`, -10, 4);
              addTempTrait(m2, 'tapped_out', 2);
            }
            return `One cold glance toward the Dungeon trapdoor stops the screaming match dead in its tracks.`;
          },
        },
      ];

      return {
        id: 'court_pair_rivalry_feud',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Bitter Feud in the Great Hall: ${m1Name} vs. ${m2Name}`,
        body: `The simmering hatred between ${m1Name} and ${m2Name} just boiled over! ${m1Name} glued ${m2Name}'s chair to the floor, and ${m2Name} retaliated by replacing ${m1Name}'s morning coffee with swamp water.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'court_pair_alliance_toast',
    wing: 'great_hall',
    source: 'court',
    cooldown: 4,
    baseWeight: 11,
    canTrigger: ({ state }) => Boolean(findPairByOpinion(state, 'ally', 25)),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const pair = findPairByOpinion(state, 'ally', 25);
      const m1 = pair?.a ?? state.minions.find((m) => !m.sideboarded);
      const m2 = pair?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const m1Name = m1 ? m1.name : 'a loyal ally';
      const m2Name = m2 ? m2.name : 'their close friend';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Raise your goblet and toast their friendship before the whole Court!`,
          sub: `Both gain +16 Opinion & Unbothered & Vibing, Stress -12, Authority +5.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) {
              addMemory(m1, `Toasted my alliance with ${m2Name}!`, 16, 5);
              addTempTrait(m1, 'vibing', 3);
            }
            if (m2) {
              addMemory(m2, `Toasted my alliance with ${m1Name}!`, 16, 5);
              addTempTrait(m2, 'vibing', 3);
            }
            return `Goblets clink! The warmth in the Great Hall melts half your Stress away while ${m1Name} and ${m2Name} swear to guard your flanks.`;
          },
        },
        {
          label: `Commission them as an official "Synergy Duo" to boost Court Authority`,
          sub: `Authority +9, both gain Main Character Aura (+12 Opinion each).`,
          tags: ['ambitious', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 3);
              addMemory(m1, `Named us an official Synergy Duo!`, 12, 4);
            }
            if (m2) {
              addTempTrait(m2, 'inspiring_aura', 3);
              addMemory(m2, `Named us an official Synergy Duo!`, 12, 4);
            }
            return `Matching cloaks and coordinated triggers! The rest of the 99 starts taking notes on their teamwork.`;
          },
        },
        {
          label: `Keep a suspicious eye on their little clique—too much bonding looks like a faction`,
          sub: `Authority +5, gain Hexproof Ego (2t), cools their enthusiasm (-8 Opinion each).`,
          tags: ['cautious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 2);
            if (m1) addMemory(m1, `Acted paranoid about my friendship`, -8, 4);
            if (m2) addMemory(m2, `Acted paranoid about my friendship`, -8, 4);
            return `You nod coolly from the Throne. Better cautious than blindsided by a two-creature coup.`;
          },
        },
      ];

      return {
        id: 'court_pair_alliance_toast',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Inseparable Allies: ${m1Name} & ${m2Name}`,
        body: `Close friends ${m1Name} and ${m2Name} have become the undisputed heart of the Great Hall—finishing each other's triggers, swapping snacks, and rallying the table with infectious morale. They raise twin goblets toward the Throne Room.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
