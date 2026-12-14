import { addMemory, addTempTrait } from '../../mutations.js';
import { getEffectiveStats } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  assignItemCustody,
  makeFeaturedCardFromSpell,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const STABLES_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_stables_midnight_joyride',
    wing: 'stables',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredWing: 'stables',
    requiredTags: ['vehicle'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Hop into the passenger seat and take ${spell.name} for a lap yourself`,
          sub: `You gain Greaves Zoomies (3t), Stress -12, ${m1Name} cheers (+20 Opinion), ${m2Name} gasps (-10 Opinion).`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']) - 12,
          run: () => {
            addTempTrait(cmdr, 'greaves_zoomies', 3);
            assignItemCustody(state, spell.name, cmdr.id);
            if (m1) addMemory(m1, `Midnight joyride in ${spell.name}!`, 20, 5);
            if (m2) addMemory(m2, `Tore up the courtyard lawn`, -10, 4);
            return `You peel out across the moonlit courtyard doing donuts around the fountain. Three rosebushes don't make it, yet your mood has never been better.`;
          },
        },
        {
          label: `Confiscate the ignition keys and ground ${m1Name}`,
          sub: `Authority +7, ${m2Name} thanks you (+14 Opinion), ${m1Name} sulks (-16 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            setCastleFlag(state, 'stables_curfew_active', true);
            if (m2) addMemory(m2, `Stopped the midnight ${spell.name} racket`, 14, 4);
            if (m1) {
              addMemory(m1, `Took away my ${spell.name} keys`, -16, 5);
              addTempTrait(m1, 'tapped_out', 2);
            }
            return `You hang the keys to ${spell.name} on a high hook behind the Throne. Quiet returns to the Stables, save for ${m1Name} making sad engine noises.`;
          },
        },
        {
          label: `Make ${m1Name} wash and wax ${spell.name} by sunrise`,
          sub: `Authority +5, ${m1Name} becomes Overworked (-8 Opinion), Stables gleam!`,
          tags: ['lawful', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'honest']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) {
              addTempTrait(m1, 'overworked', 2);
              addMemory(m1, `Made me scrub ${spell.name} at dawn`, -8, 4);
            }
            if (m2) addMemory(m2, `Fair Stable punishment`, 8, 3);
            return `By breakfast, ${spell.name} sparkles like a newly opened mythic foil and ${m1Name} smells strongly of lemon soap.`;
          },
        },
      ];

      return {
        id: 'wing_stables_midnight_joyride',
        wing: 'stables',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Midnight Joyride in ${spell.name}!`,
        body: `At 2 AM, the entire castle wakes up to the roar of ${spell.name} tearing out of the Stables. ${m1Name} somehow crewed it solo and is doing high-speed laps around the outer moat while ${m2Name} waves a lantern yelling about castle insurance premiums.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_stables_crew_debate',
    wing: 'stables',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'stables',
    requiredTags: ['vehicle'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const p1 = m1 ? getEffectiveStats(m1).power.total : 1;
      const p2 = m2 ? getEffectiveStats(m2).power.total : 2;

      const choices: EventChoice[] = [
        {
          label: `Name the beefier minion official driver (${p1 >= p2 ? m1Name : m2Name})`,
          sub: `Highest Power takes the wheel (+18 Opinion & custody); the other gets salty (-12 Opinion). Authority +5.`,
          tags: ['lawful', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'bold']),
          run: () => {
            const driver = p1 >= p2 ? m1 : m2;
            const bench = p1 >= p2 ? m2 : m1;
            state.authority = clamp(state.authority + 5, 0, 100);
            if (driver) {
              addMemory(driver, `Named official pilot of ${spell.name}!`, 18, 5);
              assignItemCustody(state, spell.name, driver.id);
            }
            if (bench) addMemory(bench, `Failed the ${spell.name} Crew check`, -12, 4);
            return `Crew math doesn't lie! ${driver ? driver.name : m1Name} slips on driving goggles while ${bench ? bench.name : m2Name} mutters about "Power discrimination."`;
          },
        },
        {
          label: `Have BOTH of them tap together to co-pilot ${spell.name}`,
          sub: `Teamwork! Both minions gain +10 Opinion and Tapped Out (2t); Stress -8.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            if (m1) {
              addMemory(m1, `Co-piloted ${spell.name}`, 10, 4);
              addTempTrait(m1, 'tapped_out', 2);
            }
            if (m2) {
              addMemory(m2, `Co-piloted ${spell.name}`, 10, 4);
              addTempTrait(m2, 'tapped_out', 2);
            }
            return `${m1Name} works the pedals while ${m2Name} steers from a booster cushion. Surprisingly smooth—once they stop fighting over the horn.`;
          },
        },
        {
          label: `Install a "Must Be This Strong to Crew" cardboard cutout at the Stables`,
          sub: `Authority +6, you gain Combo Monologuing (2t) explaining Crew rules.`,
          tags: ['lawful', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            addTempTrait(cmdr, 'monologuing', 2);
            return `You tape a bright red line on the Stables post and deliver a fifteen-minute seminar on tapping creatures at instant speed. Problem solved!`;
          },
        },
      ];

      return {
        id: 'wing_stables_crew_debate',
        wing: 'stables',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Stables Licensure: Who Can Crew ${spell.name}?`,
        body: `A fierce argument has broken out in the Carriage House over who qualifies to crew ${spell.name}. ${m1Name} (Power ${p1}) claims they "can totally reach the steering wheel if they stand on a crate," while ${m2Name} (Power ${p2}) refuses to ride shotgun with an amateur.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_stables_parking_crisis',
    wing: 'stables',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredWing: 'stables',
    requiredTags: ['vehicle'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Issue a massive royal parking ticket to ${m1Name}`,
          sub: `Authority +7, you gain Drunk on Treasure (2t), ${m1Name} fumes (-14 Opinion).`,
          tags: ['lawful', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            addTempTrait(cmdr, 'drunk_on_treasure', 2);
            if (m1) addMemory(m1, `Ticketed me for parking ${spell.name}`, -14, 4);
            if (m2) addMemory(m2, `Cleared the drawbridge!`, 12, 4);
            return `You slap a glowing {3} parking citation onto ${spell.name}'s windshield. The bakery cart finally rolls across the drawbridge to cheering crowds.`;
          },
        },
        {
          label: `Expand the Stables with dedicated VIP parking stalls`,
          sub: `All active minions gain +8 Opinion, Stress -8, Authority -3.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'cautious']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            setCastleFlag(state, 'stables_expanded', true);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Upgraded the Stables for ${spell.name}`, 8, 4));
            return `Fresh white gravel, painted lines, and a cozy canopy for ${spell.name}. ${m1Name} still parks crooked, but at least the drawbridge is clear.`;
          },
        },
        {
          label: `Have ${m2Name} shove ${spell.name} into the moat "just to make a point"`,
          sub: `Authority +4, ${m2Name} loves the chaos (+14 Opinion), ${m1Name} is horrified (-18 Opinion).`,
          tags: ['chaotic', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m2) {
              addMemory(m2, `Let me push ${spell.name} into the moat!`, 14, 4);
              addTempTrait(m2, 'vibing', 2);
            }
            if (m1) addMemory(m1, `Dumped ${spell.name} in the moat`, -18, 5);
            return `*SPLASH!* Luckily ${spell.name} floats—mostly. Nobody ever double-parks on your drawbridge again.`;
          },
        },
      ];

      return {
        id: 'wing_stables_parking_crisis',
        wing: 'stables',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Courtyard Gridlock: ${spell.name} Blocked the Drawbridge`,
        body: `Someone left ${spell.name} double-parked diagonally right across the castle drawbridge with its hazard lanterns blinking. Now the morning bread wagon is stuck outside, ${m2Name} is honking a brass horn, and ${m1Name} insists they were "only running inside for two minutes."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
