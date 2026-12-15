import { entityHasAbility } from '../../creatureProfile.js';
import { addMemory, addTempTrait } from '../../mutations.js';
import { computeOpinion } from '../../opinion.js';
import { clamp } from '../../utils.js';
import type { Entity, EventChoice, EventDefinition, GameState } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  stressDeltaFor,
} from '../helpers.js';

function findStrongOpinionMinion(
  state: GameState,
  mode: 'high' | 'low',
  threshold: number,
): Entity | undefined {
  const active = state.minions.filter((m) => !m.sideboarded);
  let best: { entity: Entity; score: number } | undefined;
  for (const m of active) {
    const score = computeOpinion(m, state.commander, state).score;
    if (mode === 'high' && score >= threshold) {
      if (!best || score > best.score) best = { entity: m, score };
    } else if (mode === 'low' && score <= threshold) {
      if (!best || score < best.score) best = { entity: m, score };
    }
  }
  return best?.entity;
}

/**
 * Clean hook module for opinion-driven Creature Events (extensible in #17).
 */
export const CREATURE_HOOK_EVENTS: EventDefinition[] = [
  {
    id: 'creature_devoted_fan_tribute',
    wing: 'great_hall',
    source: 'creature',
    cooldown: 4,
    baseWeight: 11,
    canTrigger: ({ state }) => Boolean(findStrongOpinionMinion(state, 'high', 45)),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const fan = findStrongOpinionMinion(state, 'high', 45) ?? state.minions.find((m) => !m.sideboarded);
      const other = state.minions.find((m) => !m.sideboarded && m.id !== fan?.id);
      const fName = fan ? fan.name : 'a devoted minion';
      const spell = getFallbackSpellCard(state, 'great_hall');

      let giftFlavor = 'artisanal mana-espresso and a hand-calligraphed ode to your mana curve';
      if (fan) {
        if (entityHasAbility(fan, 'treasure_maker')) {
          giftFlavor = 'a gleaming Treasury satchel of freshly minted Treasure tokens';
        } else if (entityHasAbility(fan, 'card_draw')) {
          giftFlavor = 'a rare illuminated scroll pulled straight from the Grand Library';
        } else if (entityHasAbility(fan, 'flying')) {
          giftFlavor = 'aerial scouting charts drawn from atop the highest castle battlements';
        } else if (entityHasAbility(fan, 'mana_dork')) {
          giftFlavor = 'double-shot turn-one mana-espresso tapped fresh at dawn';
        }
      }

      const choices: EventChoice[] = [
        {
          label: `Accept ${fName}'s glowing tribute with genuine gratitude`,
          sub: `Authority +7, Stress -12, ${fName} beams (+14 Opinion) & gets Main Character Aura.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (fan) {
              addMemory(fan, `Treasured my handmade tribute!`, 14, 5);
              addTempTrait(fan, 'inspiring_aura', 3);
            }
            return `${fName} practically floats three inches off the stone floor after you hang their hand-stitched mana banner right beside the Throne.`;
          },
        },
        {
          label: `Share the tribute platter with the whole Great Hall in ${fName}'s honor`,
          sub: `All active minions gain +8 Opinion, Stress -8, Authority +4.`,
          tags: ['loyal', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['loyal', 'generous']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Shared ${fName}'s glorious tribute`, 8, 4));
            return `A spontaneous celebration breaks out across the Court! Nothing beats loyal vibes.`;
          },
        },
        {
          label: `Ask ${fName} to quietly keep an ear out for whispers in the hallways`,
          sub: `Authority +6, slows active plots by 20%, ${fName} feels like a trusted confidant (+10 Opinion).`,
          tags: ['scheming', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 20);
            });
            if (fan) addMemory(fan, `Trusted me with castle secrets`, 10, 4);
            return `${fName} salutes solemnly and immediately brings you two juicy rumors before dessert.`;
          },
        },
      ];

      return {
        id: 'creature_devoted_fan_tribute',
        wing: 'great_hall',
        source: 'creature',
        featuredCard: makeFeaturedCardFromEntity(fan ?? cmdr),
        spell,
        m1: fan,
        m2: other,
        headline: `Devoted Tribute from ${fName}`,
        body: `Absolutely beaming with loyalty, ${fName} approaches the dais carrying a freshly polished tribute basket—complete with ${giftFlavor}.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: fan, m2: other }),
      };
    },
  },
  {
    id: 'creature_hostile_grievance',
    wing: 'great_hall',
    source: 'creature',
    cooldown: 4,
    baseWeight: 12,
    canTrigger: ({ state }) => Boolean(findStrongOpinionMinion(state, 'low', -25)),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const critic =
        findStrongOpinionMinion(state, 'low', -25) ?? state.minions.find((m) => !m.sideboarded);
      const other = state.minions.find((m) => !m.sideboarded && m.id !== critic?.id);
      const cName = critic ? critic.name : 'a furious minion';
      const spell = getFallbackSpellCard(state, 'great_hall');

      let complaintFlavor = 'doing all the heavy lifting in this 99';
      if (critic) {
        if (entityHasAbility(critic, 'mana_dork')) {
          complaintFlavor = 'getting tapped sideways every single turn since Turn 1 with zero overtime pay';
        } else if (entityHasAbility(critic, 'death_trigger') || entityHasAbility(critic, 'graveyard_recursion')) {
          complaintFlavor = 'being treated like disposable Crypt fodder for your Aristocrats loops';
        } else if (entityHasAbility(critic, 'deathtouch')) {
          complaintFlavor = 'having to chump-block giant dragons just because they have Deathtouch';
        } else if (entityHasAbility(critic, 'defender')) {
          complaintFlavor = 'standing motionless at the drawbridge while everyone else goes on adventures';
        }
      }

      const choices: EventChoice[] = [
        {
          label: `Hear ${cName} out calmly and offer a genuine olive branch`,
          sub: `${cName} softens (+22 Opinion), Stress -6, Authority -2.`,
          tags: ['honest', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'humble']) - 6,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (critic) addMemory(critic, `Actually listened to my grievance`, 22, 5);
            return `You pull up a chair and let ${cName} vent uninterrupted. Halfway through, their glare melts into a reluctant nod.`;
          },
        },
        {
          label: `Shut down the outburst in front of the whole Great Hall`,
          sub: `Authority +8, ${cName} seethes (-14 Opinion) & gets Goaded.`,
          tags: ['bold', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (critic) {
              addMemory(critic, `Humiliated me during my grievance`, -14, 5);
              addTempTrait(critic, 'goaded', 2);
            }
            return `Your sharp gavel silences the hall immediately. Nobody interrupts the Sovereign—though ${cName}'s jaw clenches hard enough to crack marble.`;
          },
        },
        {
          label: `Toss ${cName} a shiny Treasure token and tell them to take the afternoon off`,
          sub: `${cName} grumbles less (+14 Opinion) & gets Vibing; Stress -8.`,
          tags: ['greedy', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'generous']) - 8,
          run: () => {
            if (critic) {
              addMemory(critic, `Paid off my grievance with Treasure`, 14, 4);
              addTempTrait(critic, 'vibing', 2);
            }
            return `${cName} catches the spinning gold coin mid-air, mutters "fine, whatever," and heads straight for the sunny courtyard.`;
          },
        },
      ];

      return {
        id: 'creature_hostile_grievance',
        wing: 'great_hall',
        source: 'creature',
        featuredCard: makeFeaturedCardFromEntity(critic ?? cmdr),
        spell,
        m1: critic,
        m2: other,
        headline: `Public Grievance: ${cName} Calls Out the Throne`,
        body: `Fed up with recent rulings, ${cName} slaps a crumpled list of complaints right onto the Great Hall banquet table and demands to know why they're ${complaintFlavor}.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: critic, m2: other }),
      };
    },
  },
];
