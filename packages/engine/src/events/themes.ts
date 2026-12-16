import { addMemory, addTempTrait } from '../mutations.js';
import { clamp, hashStr } from '../utils.js';
import type { EventChoice, EventDefinition, SpellCard } from '../types.js';
import { injectCommanderBonusChoice } from './bonusChoices.js';
import {
  getSpellWing,
  makeFeaturedCardFromSpell,
  resolveEventCast,
  stressDeltaFor,
} from './helpers.js';

function pickBeat(spell: SpellCard, options: string[]): string {
  const idx = (hashStr(spell.name.toLowerCase()) + (spell.timesCast || 0)) % options.length;
  return options[idx];
}

function hasColor(spell: SpellCard, color: 'W' | 'U' | 'B' | 'R' | 'G' | 'C'): boolean {
  return spell.colors.includes(color);
}

/**
 * 10 color- and tone-aware Thematic / Flavor Motif Event templates (#24).
 * Fires automatically for custom decklist cards matching motif tags (Tier 4:
 * below exact signature staples, above generic mechanical wing templates).
 */
export const THEME_MOTIF_EVENTS: EventDefinition[] = [
  {
    id: 'theme_feast',
    wing: 'great_hall',
    source: 'spell',
    cooldown: 3,
    baseWeight: 15,
    requiredThemeTags: ['feast'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const isGothic = hasColor(spell, 'B');
      const isHarvest = hasColor(spell, 'G') || hasColor(spell, 'W');
      const isRowdy = hasColor(spell, 'R') && !isGothic;

      let headline: string;
      let body: string;
      if (isGothic) {
        headline = pickBeat(spell, [
          `Candlelit Crimson Banquet: ${spell.name}`,
          `Suspiciously Gothic Supper: ${spell.name}`,
        ]);
        body = pickBeat(spell, [
          `The Great Hall table is draped in black velvet for ${spell.name}, overflowing with ruby-red goblets. ${m1Name} and ${m2Name} whisper nervously—trying to figure out whether they're honored guests or the main course!`,
          `Tall black tapers flicker over ${spell.name} in the Great Hall dining room. ${m1Name} eyes the crimson soup ladle suspiciously while ${m2Name} keeps one foot pointed toward the door.`,
        ]);
      } else if (isRowdy) {
        headline = pickBeat(spell, [
          `Flaming Tavern Revelry: ${spell.name}`,
          `Great Hall Food Fight: ${spell.name}`,
        ]);
        body = pickBeat(spell, [
          `Someone lit the centerpiece on fire to kick off ${spell.name}! ${m1Name} is juggling spicy meat pies across the Great Hall while ${m2Name} ducks flying gravy boats.`,
          `Rowdy tavern ballads shake the banquet rafters during ${spell.name}—${m1Name} challenges ${m2Name} to a spicy-pepper eating contest right in front of the Throne.`,
        ]);
      } else if (isHarvest) {
        headline = pickBeat(spell, [
          `Grand Harvest Table: ${spell.name}`,
          `Second Breakfast Debate: ${spell.name}`,
        ]);
        body = pickBeat(spell, [
          `An overflowing harvest spread for ${spell.name} stretches down the entire Great Hall! ${m1Name} and ${m2Name} immediately start a passionate culinary rivalry over whether second breakfast counts as a separate Main Phase.`,
          `Freshly baked pies and golden cider arrive for ${spell.name}. ${m1Name} demands the seat of honor while ${m2Name} sneaks extra slices into their card sleeves.`,
        ]);
      } else {
        headline = `Royal Banquet Drama: ${spell.name}`;
        body = `The Great Hall dining table groans under the lavish spread of ${spell.name}. ${m1Name} and ${m2Name} are already squabbling over the seating chart and who gets first toast!`;
      }

      const choices: EventChoice[] = [
        {
          label: isGothic
            ? `Raise a crimson goblet and reassure the Court nobody is on the menu`
            : `Host a lavish toast and invite the whole 99 to feast`,
          sub: `Stress -10, Authority +4, all active minions +8 Opinion; ${m1Name} gets Unbothered & Vibing.`,
          tags: ['generous', 'dramatic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'dramatic']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Feasted at ${spell.name}`, 8, 4));
            if (m1) addTempTrait(m1, 'vibing', 3);
            return `Glasses clink across the Great Hall! Even the most nervous minions relax once dessert rolls out.`;
          },
        },
        {
          label: `Seat ${m1Name} at your right hand and let ${m2Name} handle kitchen duty`,
          sub: `Authority +7, ${m1Name} beams (+16 Opinion), ${m2Name} fumes (-12 Opinion).`,
          tags: ['ambitious', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Guest of honor at ${spell.name}`, 16, 4);
            if (m2) addMemory(m2, `Stuck on dishes during ${spell.name}`, -12, 4);
            return `Banquet politics at their finest: ${m1Name} glows beside the Throne while ${m2Name} scrubs platters aggressively.`;
          },
        },
        {
          label: `Charge {1} corkage fees for fancy goblets to pad the Treasury`,
          sub: `Authority +9, Stress -4, ${m1Name} grumbles (-6 Opinion) & gets Drunk on Treasure.`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 4,
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            if (m1) {
              addMemory(m1, `Taxed my banquet goblet`, -6, 3);
              addTempTrait(m1, 'drunk_on_treasure', 2);
            }
            return `Nothing says royal hospitality quite like a polite {1} tableware surcharge.`;
          },
        },
      ];

      return {
        id: 'theme_feast',
        wing: 'great_hall',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_blood_ritual',
    wing: 'sanctum',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['blood_ritual'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['lifegain_drain', 'lifelink', 'death_trigger'],
      });

      const isRakdos = hasColor(spell, 'R');
      const headline = pickBeat(spell, [
        `Crimson Chalice Ritual: ${spell.name}`,
        `Sanctum Blood Tithe: ${spell.name}`,
      ]);
      const body = isRakdos
        ? `Sparks and crimson mist swirl around ${spell.name} in the Sanctum! ${m1Name} enthusiastically offers to light the ritual braziers while ${m2Name} insists there should be a signed waiver first.`
        : `Gothic candles circle ${spell.name} on the Sanctum altar. ${m1Name} eyes the ornate chalice with dramatic fascination while ${m2Name} steps backward slowly into the shadows.`;

      const choices: EventChoice[] = [
        {
          label: `Lead the ritual dramatically—everyone pays a tiny 1-life symbolic drop`,
          sub: `Authority +10, Stress +6, ${m1Name} admires your nerve (+14 Opinion), ${m2Name} shudders (-8 Opinion).`,
          tags: ['bold', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']) + 6,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) {
              addMemory(m1, `Glorious gothic ritual (${spell.name})`, 14, 4);
              addTempTrait(m1, 'inspiring_aura', 2);
            }
            if (m2) addMemory(m2, `Creeped out by ${spell.name}`, -8, 3);
            return `The Sanctum glows ruby-red as ${spell.name} seals the pact. Dramatic, efficient, and only mildly terrifying!`;
          },
        },
        {
          label: `Swap the ritual chalice for pomegranate juice and keep everyone calm`,
          sub: `Stress -10, Authority +2, ${m2Name} sighs in relief (+16 Opinion).`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 2, 0, 100);
            if (m2) {
              addMemory(m2, `Kept ${spell.name} family-friendly`, 16, 4);
              addTempTrait(m2, 'vibing', 2);
            }
            return `Surprisingly tasty antioxidants! ${m1Name} pouts about "ruining the vibe," but the rest of the 99 approves.`;
          },
        },
        {
          label: `Let ${m1Name} run the Sanctum ceremony while you watch from the balcony`,
          sub: `Authority +5, Stress -6, ${m1Name} feels trusted (+12 Opinion).`,
          tags: ['cautious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'scheming']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) addMemory(m1, `Entrusted me with ${spell.name}`, 12, 4);
            return `${m1Name} chants with theatrical flair while you keep your sleeves spotless above the fray.`;
          },
        },
      ];

      return {
        id: 'theme_blood_ritual',
        wing: 'sanctum',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_heist_bribe',
    wing: 'treasury',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['heist_bribe'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['treasure_maker', 'tax_stax'],
      });

      const headline = pickBeat(spell, [
        `Treasury Vault Caper: ${spell.name}`,
        `Shady Gold Ledger: ${spell.name}`,
      ]);
      const body = pickBeat(spell, [
        `Coin bags are clinking suspiciously behind the Treasury vault doors thanks to ${spell.name}! ${m1Name} is sketching a heist blueprint on a napkin while ${m2Name} calculates the bribe exchange rate in {1} increments.`,
        `Word of ${spell.name} sets off a full-blown Treasure frenzy in the Treasury. ${m1Name} offers you a "completely legal" side cut while ${m2Name} guards the strongbox.`,
      ]);

      const choices: EventChoice[] = [
        {
          label: `Take a Sovereign 30% cut of the ${spell.name} Treasure haul`,
          sub: `Authority +9, Stress -6, ${m1Name} grins (+14 Opinion) & gets Drunk on Treasure.`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            if (m1) {
              addMemory(m1, `Partnered on ${spell.name} heist`, 14, 4);
              addTempTrait(m1, 'drunk_on_treasure', 3);
            }
            return `Gold tokens cascade into the Throne Vault! Nothing strengthens a dynasty like creative accounting.`;
          },
        },
        {
          label: `Audit the vault openly and return every stray coin to the 99`,
          sub: `Authority +5, Stress -8, ${m2Name} applauds (+16 Opinion), ${m1Name} sulks (-8 Opinion).`,
          tags: ['honest', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'lawful']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Kept the Treasury honest`, 16, 4);
            if (m1) addMemory(m1, `Ruined my ${spell.name} caper`, -8, 3);
            return `Every single Treasure token is counted down to the last {1}. The Honest faction couldn't be prouder.`;
          },
        },
        {
          label: `Use the windfall to buy everyone deluxe sleeves in the Great Hall`,
          sub: `Stress -10, all active minions +8 Opinion.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 10,
          run: () => {
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Shared ${spell.name} loot`, 8, 4));
            return `Fresh glossy sleeves for the entire deck! Morale skyrockets across every wing.`;
          },
        },
      ];

      return {
        id: 'theme_heist_bribe',
        wing: 'treasury',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_duel_trial',
    wing: 'throne_room',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['duel_trial'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['first_strike', 'double_strike', 'vigilance'],
      });

      const isMartial = hasColor(spell, 'R') || hasColor(spell, 'G');
      const headline = isMartial
        ? `Courtyard Honor Duel: ${spell.name}`
        : `High Court Tribunal: ${spell.name}`;
      const body = isMartial
        ? `${spell.name} turns the Castle Grounds into an impromptu dueling pit! ${m1Name} throws down a leather gauntlet at ${m2Name} while the whole 99 gathers around chanting "Fight! Fight!"`
        : `The Throne Room gavel slams for ${spell.name}! ${m1Name} has hauled ${m2Name} before your bench over an outrageous rules-lawyering dispute, and the entire Court awaits your verdict.`;

      const choices: EventChoice[] = [
        {
          label: `Preside with theatrical gravity and declare ${m1Name} the victor`,
          sub: `Authority +8, ${m1Name} cheers (+16 Opinion & Main Character Aura), ${m2Name} fumes (-12 Opinion).`,
          tags: ['bold', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) {
              addMemory(m1, `Won my case in ${spell.name}`, 16, 4);
              addTempTrait(m1, 'inspiring_aura', 2);
            }
            if (m2) addMemory(m2, `Lost the ${spell.name} ruling`, -12, 4);
            return `Your gavel echoes across the marble floor as ${m1Name} takes a triumphant victory lap!`;
          },
        },
        {
          label: `Rule it a draw and order both ${m1Name} & ${m2Name} to shake hands`,
          sub: `Stress -8, Authority +4, both gain +10 Opinion.`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) addMemory(m1, `Fair compromise in ${spell.name}`, 10, 4);
            if (m2) addMemory(m2, `Fair compromise in ${spell.name}`, 10, 4);
            return `Diplomatic perfection—neither creature loses face, and the Court applauds your wisdom.`;
          },
        },
        {
          label: `Demand trial by foam-sword combat for maximum entertainment`,
          sub: `Authority +6, Stress -10, both get Goaded.`,
          tags: ['chaotic', 'dramatic'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'dramatic']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) addTempTrait(m1, 'goaded', 2);
            if (m2) addTempTrait(m2, 'goaded', 2);
            return `Foam swords whistle through the air while the whole Court laughs itself breathless!`;
          },
        },
      ];

      return {
        id: 'theme_duel_trial',
        wing: isMartial ? 'grounds' : 'throne_room',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_storm_cataclysm',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['storm_cataclysm'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['flying', 'indestructible'],
      });

      const headline = pickBeat(spell, [
        `Battlement Weather Emergency: ${spell.name}`,
        `Arcane Storm Lockdown: ${spell.name}`,
      ]);
      const body = pickBeat(spell, [
        `Crackling mana-lightning from ${spell.name} rattles every shutter on the Castle Grounds! ${m1Name} is trying to fly a kite in the storm while ${m2Name} frantically drags mana rocks indoors.`,
        `Howling winds from ${spell.name} blow two tapestries right off the battlements! ${m1Name} shouts weather forecasts over the thunder while ${m2Name} bolts the Great Hall doors.`,
      ]);

      const choices: EventChoice[] = [
        {
          label: `Open the Throne Room storm shelters for the entire 99`,
          sub: `Stress -10, Authority +6, all active minions +9 Opinion.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'cautious']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Sheltered us from ${spell.name}`, 9, 4));
            return `Blankets, cocoa, and sturdy stone arches keep everyone dry until the storm passes.`;
          },
        },
        {
          label: `Harness the storm's raw mana onto the lightning rod for extra clout`,
          sub: `Authority +11, Stress +6, ${m1Name} is thrilled (+14 Opinion) & gets Mildly On Fire.`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) + 6,
          run: () => {
            state.authority = clamp(state.authority + 11, 0, 100);
            if (m1) {
              addMemory(m1, `Rode the lightning of ${spell.name}!`, 14, 4);
              addTempTrait(m1, 'on_fire', 2);
            }
            return `Blue-red arcs dance across the spire! Every minion stares up in wide-eyed awe.`;
          },
        },
        {
          label: `Assign ${m2Name} to inspect roof tiles while you wait it out calmly`,
          sub: `Authority +5, Stress -6, ${m2Name} feels overworked (-8 Opinion).`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) {
              addMemory(m2, `Sent onto the roof during ${spell.name}`, -8, 3);
              addTempTrait(m2, 'overworked', 2);
            }
            return `The battlements hold firm, though ${m2Name} comes back down dripping wet and grumbling.`;
          },
        },
      ];

      return {
        id: 'theme_storm_cataclysm',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_necromancy',
    wing: 'crypts',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['necromancy'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['graveyard_recursion', 'death_trigger'],
      });

      const headline = pickBeat(spell, [
        `Unapproved Crypts Reunion: ${spell.name}`,
        `Midnight Resurrection Shift: ${spell.name}`,
      ]);
      const body = pickBeat(spell, [
        `Green candlelight spills up from the Crypts as ${spell.name} echoes through the catacombs! ${m1Name} drags a slightly mossy welcome mat to the stairs while ${m2Name} complains about graveyard dust on the banquet rug.`,
        `Someone read ${spell.name} aloud near the Crypts stairwell—now half the catacombs are filing back into the Great Hall asking where the snacks went! ${m1Name} cheers while ${m2Name} grabs a broom.`,
      ]);

      const choices: EventChoice[] = [
        {
          label: `Welcome everyone back from the Crypts with a fresh coat of polish`,
          sub: `Authority +6, Stress -8, clears In the Graveyard on ${m1Name} & gives +14 Opinion.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              m1.tempTraits = m1.tempTraits.filter((t) => t.id !== 'in_the_graveyard');
              addMemory(m1, `Warm welcome back via ${spell.name}`, 14, 5);
            }
            return `Nothing says "we're a family" like pulling your favorites straight back out of the Crypts!`;
          },
        },
        {
          label: `Enforce strict Crypts hygiene—every reanimated guest must wipe their boots`,
          sub: `Authority +8, ${m2Name} approves (+12 Opinion), ${m1Name} gets Graveyard Mulch.`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m2) addMemory(m2, `Kept graveyard moss off the carpets`, 12, 4);
            if (m1) addTempTrait(m1, 'reanimated_odor', 2);
            return `The velvet rugs stay spotless, even if ${m1Name} trails a few stubborn pine needles.`;
          },
        },
        {
          label: `Embrace the spooky ambiance and host a Crypts midnight mixer`,
          sub: `Stress -10, Authority +4, all active minions +7 Opinion.`,
          tags: ['chaotic', 'dramatic'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'dramatic']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Spooky ${spell.name} mixer`, 7, 4));
            return `Ghostly lantern light and unexpectedly great acoustics turn the catacombs into tonight's hottest lounge.`;
          },
        },
      ];

      return {
        id: 'theme_necromancy',
        wing: 'crypts',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_alchemy_brew',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['alchemy_brew'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const headline = pickBeat(spell, [
        `Cellar Alchemy Experiment: ${spell.name}`,
        `Suspiciously Glowing Tonic: ${spell.name}`,
      ]);
      const body = `A neon-colored cauldron for ${spell.name} is bubbling furiously beneath the Grand Library! ${m1Name} insists one sip grants unimaginable synergy, while ${m2Name} swears the soup just blinked at them.`;

      const choices: EventChoice[] = [
        {
          label: `Let ${m1Name} test a careful spoonful under controlled Library supervision`,
          sub: `Authority +7, ${m1Name} gains Main Character Aura (+14 Opinion), Stress -4.`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) - 4,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) {
              addMemory(m1, `Powered up by ${spell.name}!`, 14, 4);
              addTempTrait(m1, 'inspiring_aura', 3);
            }
            return `${m1Name} glows faint electric teal and instantly alphabetizes two shelves in three seconds flat!`;
          },
        },
        {
          label: `Label the flasks properly and lock the cauldron behind a {1} safety ward`,
          sub: `Authority +6, Stress -8, ${m2Name} breathes easy (+14 Opinion).`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m2) addMemory(m2, `Enforced cellar alchemy safety`, 14, 4);
            return `Zero accidental transformations today—the Grand Library insurers send you a thank-you basket.`;
          },
        },
        {
          label: `Bottle the glowing brew as "Limited Edition Sovereign Espresso"`,
          sub: `Authority +9, Stress -6, ${m1Name} & ${m2Name} get Unbothered & Vibing.`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            if (m1) addTempTrait(m1, 'vibing', 2);
            if (m2) addTempTrait(m2, 'vibing', 2);
            return `Slightly sparkling, mildly minty, and wildly popular across the entire Castle!`;
          },
        },
      ];

      return {
        id: 'theme_alchemy_brew',
        wing: getSpellWing(spell),
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_diplomacy_vow',
    wing: 'throne_room',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['diplomacy_vow'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const headline = pickBeat(spell, [
        `Royal Treaty & Fine Print: ${spell.name}`,
        `Throne Room Council Vote: ${spell.name}`,
      ]);
      const body = `Wax seals and gilded parchment cover the Throne Room table for ${spell.name}! ${m1Name} is eagerly campaigning for everyone's vote while ${m2Name} holds a magnifying glass up to paragraph fourteen of the fine print.`;

      const choices: EventChoice[] = [
        {
          label: `Sign ${spell.name} openly and celebrate a grand Court accord`,
          sub: `Authority +8, Stress -8, ${m1Name} & ${m2Name} both gain +12 Opinion.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Signed ${spell.name} together`, 12, 4);
            if (m2) addMemory(m2, `Transparent terms on ${spell.name}`, 12, 4);
            return `Golden wax seals drop cleanly onto the treaty—and for once, everybody actually agrees on the rules!`;
          },
        },
        {
          label: `Slip a cheeky Commander-privilege clause into the footnote`,
          sub: `Authority +11, Stress -4, slows active plots by 20%, ${m2Name} squints (-8 Opinion).`,
          tags: ['scheming', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'ambitious']) - 4,
          run: () => {
            state.authority = clamp(state.authority + 11, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 20);
            });
            if (m2) addMemory(m2, `Snuck fine print into ${spell.name}`, -8, 3);
            return `"Section 9(c): Commander always gets the comfiest chair." Nobody notices until after the applause!`;
          },
        },
        {
          label: `Let the 99 cast a binding ballot and honor the majority`,
          sub: `Stress -10, all active minions +8 Opinion.`,
          tags: ['humble', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'loyal']) - 10,
          run: () => {
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `My vote counted on ${spell.name}`, 8, 4));
            return `Ballots rain into the Sol Ring urn—democracy in the 99 wins rave reviews!`;
          },
        },
      ];

      return {
        id: 'theme_diplomacy_vow',
        wing: 'throne_room',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_arcane_time',
    wing: 'library',
    source: 'spell',
    cooldown: 4,
    baseWeight: 14,
    requiredThemeTags: ['arcane_time'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const headline = `Chronomancy Glitch: ${spell.name} Loops Tuesday Twice!`;
      const body = `Because you queued ${spell.name} in the Grand Library, the Castle clocks just spun backward and declared an extra turn before lunch! ${m1Name} is thrilled to eat twice, while ${m2Name} is dizzy from déjà vu.`;

      const choices: EventChoice[] = [
        {
          label: `Use the extra turn to get ahead on Throne Room administration`,
          sub: `Authority +10, +1 AP this turn, Stress +4, ${m1Name} applauds (+10 Opinion).`,
          tags: ['ambitious', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'cautious']) + 4,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            state.ap = Math.min(state.maxAp + 1, state.ap + 1);
            if (m1) addMemory(m1, `Productive extra turn via ${spell.name}`, 10, 4);
            return `With nobody else allowed to take a turn yet, you breeze through a whole week's paperwork in five minutes (+1 AP)!`;
          },
        },
        {
          label: `Declare the bonus turn an official Castle Nap Hour`,
          sub: `Stress -16, Authority +4, all active minions +8 Opinion.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 16,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Extra-turn nap hour (${spell.name})`, 8, 4));
            return `Best use of an extra turn in Magic history: everyone untaps refreshed and smiling.`;
          },
        },
        {
          label: `Show off an elaborate 12-minute combo monologue while time is frozen`,
          sub: `Authority +6, ${m2Name} gets Combo Monologuing (-6 Opinion), Stress -6.`,
          tags: ['dramatic', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['dramatic', 'chaotic']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m2) {
              addMemory(m2, `Trapped in an extra-turn monologue`, -6, 3);
              addTempTrait(m2, 'monologuing', 2);
            }
            return `The rest of the table stares blankly as you explain why your third extra turn is strictly necessary.`;
          },
        },
      ];

      return {
        id: 'theme_arcane_time',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'theme_wild_hunt',
    wing: 'grounds',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredThemeTags: ['wild_hunt'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['trample', 'haste'],
        preferArchetypes: ['colossus'],
      });

      const headline = `Royal Hunt & Stampede: ${spell.name}`;
      const body = `Hunting horns blast across the Castle Grounds for ${spell.name}! ${m1Name} is revving up for a thunderous trample charge across the hedges while ${m2Name} hurries to move the royal garden gnomes out of the stampede path.`;

      const choices: EventChoice[] = [
        {
          label: `Lead the thunderous charge from the front!`,
          sub: `Authority +10, Stress -8, ${m1Name} roars (+16 Opinion & Main Character Aura).`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) {
              addMemory(m1, `Charged beside Commander in ${spell.name}!`, 16, 5);
              addTempTrait(m1, 'inspiring_aura', 3);
            }
            return `Hooves and battle cries shake the whole estate—not a single blocker survives the enthusiasm!`;
          },
        },
        {
          label: `Route the hunt cleanly around the prized castle hedges`,
          sub: `Authority +5, Stress -6, ${m2Name} cheers (+14 Opinion & Unbothered & Vibing).`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) {
              addMemory(m2, `Saved the castle hedges during ${spell.name}`, 14, 4);
              addTempTrait(m2, 'vibing', 2);
            }
            return `Thrilling trample energy, zero landscaping invoices—everyone wins!`;
          },
        },
        {
          label: `Host a roaring campfire feast right after the hunt`,
          sub: `Stress -12, all active minions +8 Opinion.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 12,
          run: () => {
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Post-${spell.name} campfire feast`, 8, 4));
            return `Stories of heroic combat steps echo beneath the stars while the whole 99 bonds.`;
          },
        },
      ];

      return {
        id: 'theme_wild_hunt',
        wing: 'grounds',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline,
        body,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
