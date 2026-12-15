import { addMemory, addTempTrait } from '../../mutations.js';
import { getEffectiveStats } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  assignItemCustody,
  getCastleFlag,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const ARMORY_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_armory_stolen_gear',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'armory',
    requiredTags: ['equipment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const rationedNote = getCastleFlag(state, 'armory_rationed')
        ? ' Despite your strict Armory Rationing decree, someone picked the brass padlock anyway!'
        : '';

      const choices: EventChoice[] = [
        {
          label: `Let ${m1Name} keep ${spell.name} on an official "field test"`,
          sub: `${m1Name} gains Greaves Zoomies (+20 Opinion) & item custody; ${m2Name} fumes (-12 Opinion).`,
          tags: ['bold', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'generous']),
          run: () => {
            if (m1) {
              addTempTrait(m1, 'greaves_zoomies', 3);
              addMemory(m1, `Let me borrow ${spell.name} from the Armory`, 20, 5);
              assignItemCustody(state, spell.name, m1.id);
              queueFollowUp(state, {
                eventId: 'chain_unreturned_equipment_rental',
                dueTurn: state.turn + 2,
                spellId: spell.id,
                m1Id: m1.id,
                m2Id: m2?.id,
                payload: { originalM1Name: m1Name, originalM2Name: m2Name },
              });
            }
            if (m2) addMemory(m2, `Ignored my Armory theft report`, -12, 4);
            return `${m1Name} struts out of the Armory wearing ${spell.name} like they invented combat math, while ${m2Name} aggressively updates the clipboard.`;
          },
        },
        {
          label: `Confiscate ${spell.name} and put a padlock on the Armory rack`,
          sub: `Authority +7, ${m2Name} approves (+14 Opinion), ${m1Name} pouts (-16 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            assignItemCustody(state, spell.name, cmdr.id);
            setCastleFlag(state, 'armory_padlocked', true);
            setCastleFlag(state, 'armory_rationed', true);
            if (m2) addMemory(m2, `Protected the Armory rack`, 14, 4);
            if (m1) addMemory(m1, `Confiscated ${spell.name} from me`, -16, 5);
            return `You march ${spell.name} straight back onto the oak wall rack and slap a giant brass padlock over it. Nobody equips without a {2} requisition slip.`;
          },
        },
        {
          label: `Charge ${m1Name} a nightly rental fee in Treasure`,
          sub: `You gain Drunk on Treasure (3t), Authority +4, ${m1Name} grumbles (-8 Opinion).`,
          tags: ['greedy', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'scheming']) - 4,
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 4, 0, 100);
            if (m1) {
              assignItemCustody(state, spell.name, m1.id);
              addMemory(m1, `Charged me rent for ${spell.name}`, -8, 4);
            }
            return `If ${m1Name} wants to swing with ${spell.name}, the Armory now takes a 15% convenience fee. The Quartermaster weeps tears of capitalist joy.`;
          },
        },
      ];

      return {
        id: 'wing_armory_stolen_gear',
        wing: 'armory',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Missing from the Armory: ${spell.name}`,
        body: `The velvet cushion for ${spell.name} in the Armory is suspiciously empty—replaced by a crude stick-figure drawing labeled "IOU."${rationedNote} Moments later, ${m2Name} drags ${m1Name} into the Throne Room loudly rattling with freshly polished steel.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_armory_knighting',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredWing: 'armory',
    requiredTags: ['equipment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Knight ${m1Name} with ${spell.name} before the whole Great Hall`,
          sub: `${m1Name} gets Main Character Aura (+24 Opinion) & custody; Authority +6; ${m2Name} envies them (-10 Opinion).`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 4);
              addMemory(m1, `Knighted me with ${spell.name}!`, 24, 6);
              assignItemCustody(state, spell.name, m1.id);
              queueFollowUp(state, {
                eventId: 'chain_unreturned_equipment_rental',
                dueTurn: state.turn + 2,
                spellId: spell.id,
                m1Id: m1.id,
                m2Id: m2?.id,
                payload: { originalM1Name: m1Name, originalM2Name: m2Name },
              });
            }
            if (m2) addMemory(m2, `Passed over for the ${spell.name} ceremony`, -10, 4);
            return `Trumpets blare! You bestow ${spell.name} upon ${m1Name} with solemn pomp. ${m1Name} promptly tries to salute and knocks over two candelabras.`;
          },
        },
        {
          label: `Equip ${spell.name} yourself and give a dramatic monologue`,
          sub: `You gain Hexproof Ego (3t) & +8 Authority, though both minions eye-roll (-8 Opinion).`,
          tags: ['ambitious', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'bold']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            assignItemCustody(state, spell.name, cmdr.id);
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Hoarded ${spell.name} for themselves`, -8, 4);
            if (m2) addMemory(m2, `Voltron Commander power trip`, -8, 4);
            return `"Twenty-one Commander damage doesn't deal itself!" you announce, strapping on ${spell.name}. Half the court whispers about Voltron egos.`;
          },
        },
        {
          label: `Hold an Armory lottery so any minion can wear it for a week`,
          sub: `All active minions gain +8 Opinion, -8 Stress, Authority -3.`,
          tags: ['chaotic', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Fair ${spell.name} Armory raffle`, 8, 4));
            return `Names go into an overturned helmet. Morale skyrockets—even if watching a 1/1 try to drag ${spell.name} down the stairs is mildly hazardous.`;
          },
        },
      ];

      return {
        id: 'wing_armory_knighting',
        wing: 'armory',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Armory Honors: Who Wields ${spell.name}?`,
        body: `The castle smiths have finished buffing ${spell.name} to a blinding mirror shine. Both ${m1Name} and ${m2Name} have already knelt dramatically on the Armory carpet waiting to be named your official champion.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_armory_cursed_trial',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredWing: 'armory',
    requiredTags: ['equipment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Have ${m1Name} poke ${spell.name} with a broomstick to test its equip cost`,
          sub: `Chaos test! Either ${m1Name} bonds with it (+18 Opinion & Aura) or catches Mildly On Fire.`,
          tags: ['chaotic', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'cruel']),
          run: () => {
            if (Math.random() < 0.55) {
              if (m1) {
                addTempTrait(m1, 'inspiring_aura', 3);
                addMemory(m1, `Tamed the humming ${spell.name}!`, 18, 5);
                assignItemCustody(state, spell.name, m1.id);
              }
              state.authority = clamp(state.authority + 5, 0, 100);
              return `One nervous poke later, ${spell.name} stops sparking and clicks snugly onto ${m1Name}. Turns out it just needed its runes dusted!`;
            }
            if (m1) {
              addTempTrait(m1, 'on_fire', 2);
              addMemory(m1, `Used me as an Armory crash-test dummy`, -16, 5);
            }
            return `*ZAP!* The broomstick vaporizes and ${m1Name}'s hair smells like ozone for the next two turns.`;
          },
        },
        {
          label: `Inspect ${spell.name}'s arcane enchantments personally`,
          sub: `You get Tapped Out (2t), but Authority +7 and ${m2Name} admires your courage (+14 Opinion).`,
          tags: ['bold', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'honest']),
          run: () => {
            addTempTrait(cmdr, 'tapped_out', 2);
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m2) addMemory(m2, `Personally inspected ${spell.name}`, 14, 4);
            return `You roll up your sleeves, tighten a loose mana-rivet, and silence the eerie hum. Exhausting, sure, yet the whole Armory applauds.`;
          },
        },
        {
          label: `Seal ${spell.name} in a lead-lined display crate for now`,
          sub: `Safe and sensible! Stress -10, Cautious minions nod (+10 Opinion), Authority -2.`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            setCastleFlag(state, 'armory_crate_sealed', true);
            state.minions
              .filter((m) => !m.sideboarded && m.permTraits.includes('cautious'))
              .forEach((m) => addMemory(m, `Safely quarantined ${spell.name}`, 10, 4));
            return `You nail a "DO NOT EQUIP BEFORE COFFEE" warning label onto the crate. Crisis deferred until someone inevitably ignores the sign.`;
          },
        },
      ];

      return {
        id: 'wing_armory_cursed_trial',
        wing: 'armory',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `The Ominous Hum of ${spell.name}`,
        body: `Late at night, ${spell.name} begins vibrating violently on its Armory rack and glowing an unsettling shade of magenta. ${m1Name} swears it's "totally normal flavor text," while ${m2Name} has already retreated behind an overturned shield.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_armory_sparring_dispute',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredWing: 'armory',
    requiredTags: ['equipment'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const p1 = m1 ? getEffectiveStats(m1).power.total : 2;
      const p2 = m2 ? getEffectiveStats(m2).power.total : 2;

      const choices: EventChoice[] = [
        {
          label: `Let ${m1Name} and ${m2Name} duel in the Armory courtyard for custody`,
          sub: `Higher Power (${m1Name}: ${p1} vs ${m2Name}: ${p2}) wins custody & Aura; loser gets Goaded.`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']),
          run: () => {
            const m1Wins = p1 >= p2;
            const winner = m1Wins ? m1 : m2;
            const loser = m1Wins ? m2 : m1;
            if (winner) {
              addTempTrait(winner, 'inspiring_aura', 3);
              addMemory(winner, `Won ${spell.name} in an Armory duel!`, 18, 5);
              assignItemCustody(state, spell.name, winner.id);
            }
            if (loser) {
              addTempTrait(loser, 'goaded', 2);
              addMemory(loser, `Lost the ${spell.name} duel`, -10, 4);
            }
            state.authority = clamp(state.authority + 5, 0, 100);
            return `Wooden practice swords fly! ${winner ? winner.name : m1Name} claims ${spell.name} to thunderous cheers while ${loser ? loser.name : m2Name} demands an immediate rematch.`;
          },
        },
        {
          label: `Ban equipment from sparring drills—pure stats only!`,
          sub: `Authority +7, Stoic/Honest minions approve (+10 Opinion), both duelists grumble (-8 Opinion).`,
          tags: ['lawful', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'honest']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Banned ${spell.name} from sparring`, -8, 4);
            if (m2) addMemory(m2, `Banned ${spell.name} from sparring`, -8, 4);
            return `"If you can't win at base Power and Toughness, you don't deserve ${spell.name}!" Both combatants shuffle back to the racks in sullen silence.`;
          },
        },
        {
          label: `Assign ${spell.name} to whichever minion brings you snacks first`,
          sub: `Stress -10, you gain Unbothered & Vibing (2t), ${m1Name} sprints to the kitchen (+12 Opinion).`,
          tags: ['greedy', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'chaotic']) - 10,
          run: () => {
            addTempTrait(cmdr, 'vibing', 2);
            if (m1) {
              assignItemCustody(state, spell.name, m1.id);
              addMemory(m1, `Bribed my way into ${spell.name}`, 12, 4);
            }
            if (m2) addMemory(m2, `Lost ${spell.name} to a cheese platter`, -12, 4);
            return `${m1Name} returns in fourteen seconds flat with warm pretzels and walks away proudly swinging ${spell.name}. Governance at its finest.`;
          },
        },
      ];

      return {
        id: 'wing_armory_sparring_dispute',
        wing: 'armory',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Sparring Yard Brawl Over ${spell.name}`,
        body: `Morning drills in the Armory have devolved into a shouting match: ${m1Name} says ${spell.name} "synergizes better with my combat triggers," while ${m2Name} insists they called dibs during the Untap Step.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
