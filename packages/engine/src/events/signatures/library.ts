import { addMemory, addTempTrait } from '../../mutations.js';
import { getEffectiveStats } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type { EventDefinition } from '../../types.js';
import {
  getSpellWing,
  hasTrait,
  makeFeaturedCardFromSpell,
  resolveEventCast,
  stressDeltaFor,
} from '../helpers.js';

export const LIBRARY_SIGNATURE_EVENTS: EventDefinition[] = [
  {
    id: 'sig_turnip_farm_exile',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['swords to plowshares', 'path to exile'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      return {
        id: 'sig_turnip_farm_exile',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: 'The Turnip Farm Retirement Package',
        body: `A glowing white scroll arrives offering ${m1Name} an all-expenses-paid retirement to a peaceful sunlit turnip farm in Exile. ${m1Name} is already packing a straw hat and humming happily.`,
        choices: [
          {
            label: `Tear up the scroll ("Nobody retires from this deck!")`,
            sub: `${m1Name} loses their dream vacation (-22 Opinion), Authority +6.`,
            tags: ['ambitious', 'cruel'],
            stressDelta: stressDeltaFor(cmdr, ['ambitious', 'cruel']),
            run: () => {
              if (m1) {
                addMemory(m1, 'Ruined my turnip farm retirement', -22, 5);
                addTempTrait(m1, 'goaded', 2);
              }
              state.authority = clamp(state.authority + 6, 0, 100);
              return `You snatch the straw hat right off ${m1Name}'s head. "We have three opponents left! You can farm turnips in the off-season!"`;
            },
          },
          {
            label: `Give ${m1Name} a paid weekend off at the farm`,
            sub: `${m1Name} becomes Unbothered & Vibing (+22 Opinion). You gain Mana-Screwed (2t) covering their shift.`,
            tags: ['generous', 'honest'],
            stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']),
            run: () => {
              if (m1) {
                addTempTrait(m1, 'vibing', 4);
                addMemory(m1, 'Approved my turnip PTO', 22, 6);
              }
              addTempTrait(cmdr, 'tapped_out', 2);
              return `${m1Name} returns tanned, glowing, and carrying a basket of artisanal turnips. Worth the backache.`;
            },
          },
          {
            label: `Redirect the spell at ${m2Name} instead—surprise vacation!`,
            sub: `${m2Name} gets Tapped Out & confused (-12 Opinion); ${m1Name} laughs (+14 Opinion).`,
            tags: ['chaotic', 'scheming'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'scheming']),
            run: () => {
              if (m2) {
                addTempTrait(m2, 'tapped_out', 2);
                addMemory(m2, 'Exiled to a farm by mistake', -12, 4);
              }
              if (m1) addMemory(m1, 'Pranked a rival with exile', 14, 4);
              return `${m2Name} blinks and suddenly finds themselves holding a hoe next to a confused goat. Nobody knows how you forged the paperwork that fast.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_boardwipe_drill',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: [
      'blasphemous act',
      'wrath of god',
      'damnation',
      'farewell',
      'toxic deluge',
      'cyclonic rift',
    ],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      return {
        id: 'sig_boardwipe_drill',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Boardwipe Drill: ${spell.name}!`,
        body: `Sirens blare across the battlefield—${spell.name} is hovering on the stack! ${m1Name} is diving behind a sofa cushion, ${m2Name} is frantically stuffing snacks into a go-bag, and everyone is yelling at YOU to do something.`,
        choices: [
          {
            label: `Hold the line and shield the minions personally`,
            sub: `You get Mildly On Fire (2t), but ALL minions gain +14 Opinion! Authority +8.`,
            tags: ['bold', 'loyal', 'generous'],
            stressDelta: stressDeltaFor(cmdr, ['bold', 'loyal']),
            run: () => {
              addTempTrait(cmdr, 'on_fire', 2);
              state.authority = clamp(state.authority + 8, 0, 100);
              state.minions
                .filter((m) => !m.sideboarded)
                .forEach((m) => addMemory(m, `Shielded us from ${spell.name}!`, 14, 5));
              return `Your eyebrows are completely singed off, yet the entire 99 erupts into applause. Even the cynics admit that was badass.`;
            },
          },
          {
            label: `Dive into the Command Zone bunker first and lock the hatch`,
            sub: `You gain Boardwipe Paranoid (4t). Minions are furious (-14 Opinion across the board), Authority -10.`,
            tags: ['cautious', 'scheming'],
            stressDelta: stressDeltaFor(cmdr, ['cautious', 'scheming']),
            run: () => {
              addTempTrait(cmdr, 'boardwipe_paranoid', 4);
              state.authority = clamp(state.authority - 10, 0, 100);
              state.minions
                .filter((m) => !m.sideboarded)
                .forEach((m) => addMemory(m, 'Left us outside during a boardwipe', -14, 5));
              return `Safe and dry inside the bunker! Unfortunately, ${m1Name} pressed their nose against the peephole and saw you eating crackers while it rained fire.`;
            },
          },
          {
            label: `Yell "IT'S JUST A DRILL!" and hand out panic whistles`,
            sub: `A few minions get Tapped Out from adrenaline, Authority +2, +8 Stress.`,
            tags: ['chaotic', 'lawful'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic']) + 8,
            run: () => {
              if (m1) {
                addTempTrait(m1, 'tapped_out', 2);
                addMemory(m1, 'False-alarm boardwipe drill', -8, 4);
              }
              state.authority = clamp(state.authority + 2, 0, 100);
              return `False alarm! ${m1Name} faints sideways onto the rug while ${m2Name} blows their new plastic whistle directly into your ear.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_elk_transformation',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['oko, thief of crowns', 'beast within', 'generous gift'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name } = resolveEventCast(ctx);
      const spellKey = spell.name.toLowerCase();
      const form = spellKey.includes('oko')
        ? '3/3 Elk'
        : spellKey.includes('gift')
          ? '3/3 Elephant'
          : '3/3 Beast';

      return {
        id: 'sig_elk_transformation',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Surprise! Someone's a ${form}!`,
        body: `A stray shimmer of ${spell.name} ricochets off a chandelier and hits ${m1Name} dead center. With a polite *poof*, ${m1Name} loses all their text box abilities and is now a bewildered ${form} staring at their own hooves.`,
        choices: [
          {
            label: `Pretend not to notice and compliment their "new haircut"`,
            sub: `${m1Name} becomes a 3/3 Elk (3t) and is deeply offended (-14 Opinion), but everyone else laughs.`,
            tags: ['chaotic', 'scheming'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'scheming']),
            run: () => {
              if (m1) {
                addTempTrait(m1, 'turned_into_elk', 3);
                addMemory(m1, 'Mocked my Elk transformation', -14, 4);
              }
              if (m2) addMemory(m2, 'Hilarious Elk joke', 10, 3);
              return `"Honestly, antlers really frame your face," you say. ${m1Name} responds by aggressively headbutting a potted fern.`;
            },
          },
          {
            label: `Spend your afternoon researching a counter-spell`,
            sub: `You get Tapped Out (2t), but save ${m1Name} (+24 Opinion) and gain +5 Authority.`,
            tags: ['generous', 'loyal'],
            stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']),
            run: () => {
              addTempTrait(cmdr, 'tapped_out', 2);
              if (m1) addMemory(m1, 'Un-Elked me right away!', 24, 6);
              state.authority = clamp(state.authority + 5, 0, 100);
              return `Three dusty grimoires later, ${m1Name} pops back to normal—still mysteriously craving clover, yet eternally grateful.`;
            },
          },
          {
            label: `Feed them apples and enter them in the county fair`,
            sub: `${m1Name} becomes a 3/3 Elk (3t) AND Unbothered & Vibing (3t). Weirdly wholesome!`,
            tags: ['generous', 'chaotic'],
            stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 8,
            run: () => {
              if (m1) {
                addTempTrait(m1, 'turned_into_elk', 3);
                addTempTrait(m1, 'vibing', 3);
                addMemory(m1, 'Won blue ribbon as an Elk', 12, 4);
              }
              return `Turns out ${m1Name} enjoys having zero responsibilities and unlimited Honeycrisp apples. They win First Place!`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_demonic_tutor_deal',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['demonic tutor', 'vampiric tutor', 'black market connections'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const cStats = getEffectiveStats(cmdr);
      const { m1, m2, m1Name } = resolveEventCast(ctx);

      return {
        id: 'sig_demonic_tutor_deal',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Shady Back-Alley Deal: ${spell.name}`,
        body: `A slick demon in a pinstripe suit materializes behind the bookshelf, offering you the EXACT solution to all your problems via ${spell.name}. The catch? They want embarrassing childhood gossip about ${m1Name}—or a chunk of your sanity.`,
        choices: [
          {
            label: `Sell out ${m1Name}'s embarrassing diary for pure power`,
            sub: `You gain Main Character Aura (+10 Authority), ${m1Name} holds a bitter grudge (-28 Opinion).`,
            tags: ['scheming', 'cruel', 'ambitious'],
            stressDelta: stressDeltaFor(cmdr, ['scheming', 'cruel', 'ambitious']),
            run: () => {
              addTempTrait(cmdr, 'inspiring_aura', 3);
              state.authority = clamp(state.authority + 10, 0, 100);
              if (m1) addMemory(m1, 'Sold my diary to a demon!', -28, 6);
              return `The demon cackles while reading ${m1Name}'s teenage poetry aloud. You got your combo piece, though ${m1Name} is now sharpening a spoon.`;
            },
          },
          {
            label: `Pay the life/stress cost yourself and protect your minion`,
            sub: `+16 Stress, but ${m1Name} is deeply touched (+22 Opinion) and Authority +5.`,
            tags: ['loyal', 'honest'],
            stressDelta: stressDeltaFor(cmdr, ['loyal', 'honest']) + 16,
            run: () => {
              if (m1) addMemory(m1, 'Refused to sell me out to a demon', 22, 6);
              state.authority = clamp(state.authority + 5, 0, 100);
              return `You sign in your own metaphorical migraine blood. ${m1Name} salutes sharply: "If anyone ever casts Swords to Plowshares at you, I'm jumping in front."`;
            },
          },
          {
            label: `Haggle the demon into taking your junk commons instead`,
            sub: `Power / Toughness bluff! Success = Drunk on Treasure & +8 Authority; Failure = Mana-Screwed.`,
            tags: ['greedy', 'bold'],
            stressDelta: stressDeltaFor(cmdr, ['greedy', 'bold']),
            run: () => {
              const traitBonus = hasTrait(cmdr, 'greedy') || hasTrait(cmdr, 'scheming') ? 2 : 0;
              const roll =
                Math.max(cStats.power.total, cStats.toughness.total) +
                traitBonus +
                Math.floor(Math.random() * 5);
              if (roll >= 7) {
                addTempTrait(cmdr, 'drunk_on_treasure', 3);
                state.authority = clamp(state.authority + 8, 0, 100);
                return `You somehow convince an ancient pit lord that three bent foil commons are "vintage collectibles." Legend!`;
              }
              addTempTrait(cmdr, 'mana_screwed', 3);
              return `The demon reads the fine print, laughs in your face, and replaces your next three draws with tapped Guildgates.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_counterspell_finger_wag',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['counterspell', 'fierce guardianship', 'arcane denial', 'deflecting swat'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name } = resolveEventCast(ctx);

      return {
        id: 'sig_counterspell_finger_wag',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `The Smug "${spell.name}" Finger Wag`,
        body: `${m1Name} spent twenty minutes preparing a passionate presentation for the weekly deck meeting. Right as they reached their big climax, someone casually held up two fingers and whispered, "${spell.name}." The room goes dead silent.`,
        choices: [
          {
            label: `Back up the counter—rules are rules!`,
            sub: `You gain Hexproof Ego (3t), Authority +6, ${m1Name} fumes (-20 Opinion).`,
            tags: ['lawful', 'ambitious'],
            stressDelta: stressDeltaFor(cmdr, ['lawful', 'ambitious']),
            run: () => {
              addTempTrait(cmdr, 'hexproof_ego', 3);
              state.authority = clamp(state.authority + 6, 0, 100);
              if (m1) {
                addMemory(m1, 'Countered my big speech', -20, 5);
                addTempTrait(m1, 'goaded', 2);
              }
              return `"Nothing personal, ${m1Name}, it just didn't resolve." ${m1Name} aggressively crumples their cue cards.`;
            },
          },
          {
            label: `Let ${m1Name} finish their speech and applaud loudly`,
            sub: `${m1Name} beams (+20 Opinion), -8 Stress, Authority -3.`,
            tags: ['generous', 'honest'],
            stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 8,
            run: () => {
              if (m1) {
                addMemory(m1, 'Let my big moment resolve!', 20, 5);
                addTempTrait(m1, 'vibing', 3);
              }
              state.authority = clamp(state.authority - 3, 0, 100);
              return `It turns out the presentation was 40 slides about why the castle needs a better toaster, and honestly? Solid points.`;
            },
          },
          {
            label: `Interrupt BOTH of them to explain your own 7-card combo`,
            sub: `You gain Combo Monologuing (3t, -14 General Opinion) and +4 Authority.`,
            tags: ['chaotic', 'ambitious'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'ambitious']),
            run: () => {
              addTempTrait(cmdr, 'monologuing', 3);
              state.authority = clamp(state.authority + 4, 0, 100);
              return `"Wait, wait, before that resolves—if I hold priority and tap THIS..." Three minions visibly dissociate.`;
            },
          },
        ],
      };
    },
  },
];
