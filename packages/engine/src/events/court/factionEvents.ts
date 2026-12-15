import { pairKeyOf, syncFactionsAndRelations } from '../../factions.js';
import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { Entity, EventChoice, EventDefinition, GameState, MinionRelation } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  makeFeaturedCardFromEntity,
  stressDeltaFor,
} from '../helpers.js';

function findActiveRelationPair(
  state: GameState,
  kind: 'alliance' | 'rivalry',
): { rel: MinionRelation; a: Entity; b: Entity } | null {
  const rels = state.relations ?? [];
  for (const rel of rels) {
    if (rel.kind !== kind) continue;
    const a = state.minions.find((m) => m.id === rel.memberIds[0] && !m.sideboarded);
    const b = state.minions.find((m) => m.id === rel.memberIds[1] && !m.sideboarded);
    if (a && b) return { rel, a, b };
  }
  return null;
}

export const FACTION_WAR_EVENTS: EventDefinition[] = [
  {
    id: 'faction_sol_ring_mana_theft',
    wing: 'treasury',
    source: 'court',
    cooldown: 4,
    baseWeight: 13,
    canTrigger: ({ state }) => Boolean(findActiveRelationPair(state, 'rivalry')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const found = findActiveRelationPair(state, 'rivalry');
      const a = found?.a ?? state.minions.find((m) => !m.sideboarded);
      const b = found?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== a?.id);
      const aName = a ? a.name : 'a scheming rival';
      const bName = b ? b.name : 'an indignant rival';
      const spell = getFallbackSpellCard(state, 'treasury');

      const choices: EventChoice[] = [
        {
          label: `Mediate the Sol Ring theft and force ${aName} to share the {2} fairly`,
          sub: `Cools Rivalry, Stress -6, both ${aName} & ${bName} gain +12 Opinion.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 6,
          run: () => {
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) + 32, -60, 60);
              state.relations = (state.relations ?? []).filter(
                (r) => !(r.id === key && r.kind === 'rivalry'),
              );
              addMemory(a, `Fairly mediated Sol Ring dispute`, 12, 4);
              addMemory(b, `Recovered my stolen Sol Ring mana`, 12, 4);
              syncFactionsAndRelations(state, { silent: true });
            }
            return `You split the sparkling {2} cleanly across both mugs. ${aName} and ${bName} grumble, shake hands, and pause their feud.`;
          },
        },
        {
          label: `Fine ${aName} {2} straight into the Command Vault and side with ${bName}`,
          sub: `Authority +9, ${bName} cheers (+14 Opinion), ${aName} seethes (-12 Opinion).`,
          tags: ['lawful', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            if (a) addMemory(a, `Fined me over a Sol Ring prank`, -12, 4);
            if (b) addMemory(b, `Backed me in the Sol Ring feud`, 14, 4);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - 10, -60, 60);
            }
            return `The Treasury ledger grows fatter while ${bName} gives ${aName} the smuggest possible victory wink.`;
          },
        },
        {
          label: `Stoke the rivalry—tell ${bName} to go steal it back!`,
          sub: `Authority +5, deepens Rivalry, slows active Coalition mutiny by 15%.`,
          tags: ['chaotic', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'scheming']) - 4,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - 14, -60, 60);
            }
            (state.coalitions ?? []).forEach((c) => {
              c.progress = Math.max(0, c.progress - 15);
            });
            return `A frantic mana-rock chase erupts through the Treasury vaults—nobody has time to plot against the Throne when they're busy chasing each other!`;
          },
        },
      ];

      return {
        id: 'faction_sol_ring_mana_theft',
        wing: 'treasury',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(a ?? cmdr),
        spell,
        m1: a,
        m2: b,
        headline: `Rivalry Feud: ${aName} Stole ${bName}'s Sol Ring Mana!`,
        body: `Their bitter rivalry just hit a new petty low: ${aName} snuck into the Treasury before breakfast and siphoned {2} straight off ${bName}'s favorite mana rock! ${bName} is demanding immediate Sovereign justice.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: a, m2: b }),
      };
    },
  },
  {
    id: 'faction_combat_trigger_sabotage',
    wing: 'armory',
    source: 'court',
    cooldown: 4,
    baseWeight: 13,
    canTrigger: ({ state }) => Boolean(findActiveRelationPair(state, 'rivalry')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const found = findActiveRelationPair(state, 'rivalry');
      const a = found?.a ?? state.minions.find((m) => !m.sideboarded);
      const b = found?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== a?.id);
      const aName = a ? a.name : 'a rival minion';
      const bName = b ? b.name : 'a furious minion';
      const spell = getFallbackSpellCard(state, 'armory');

      const choices: EventChoice[] = [
        {
          label: `Let ${aName} and ${bName} settle it in a supervised Armory arena bout`,
          sub: `Authority +7, both get Goaded, rivalry intensifies (-10 pair opinion).`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']) - 4,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (a) addTempTrait(a, 'goaded', 2);
            if (b) addTempTrait(b, 'goaded', 2);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - 10, -60, 60);
            }
            return `Wooden practice swords fly across the Armory yard! The 99 cheers wildly while the two rivals blow off steam.`;
          },
        },
        {
          label: `Assign ${aName} and ${bName} to polish shields together until they make peace`,
          sub: `Cools Rivalry, Stress -6, both gain +10 Opinion.`,
          tags: ['humble', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'lawful']) - 6,
          run: () => {
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) + 30, -60, 60);
              state.relations = (state.relations ?? []).filter(
                (r) => !(r.id === key && r.kind === 'rivalry'),
              );
              addMemory(a, `Learned teamwork in Armory cleanup`, 10, 4);
              addMemory(b, `Commander fixed our combat-trigger feud`, 10, 4);
              syncFactionsAndRelations(state, { silent: true });
            }
            return `Three hours of elbow grease later, ${aName} and ${bName} are grudgingly trading combat-phase tips instead of insults.`;
          },
        },
        {
          label: `Dock ${aName}'s priority privileges and hand ${bName} the first combat slot`,
          sub: `Authority +6, ${bName} beams (+14 Opinion), ${aName} fumes (-12 Opinion) & gets Tapped Out.`,
          tags: ['lawful', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (a) {
              addMemory(a, `Docked my combat priority`, -12, 4);
              addTempTrait(a, 'tapped_out', 2);
            }
            if (b) addMemory(b, `Protected my combat triggers`, 14, 4);
            return `${aName} sulks sideways on the Armory bench while ${bName} leads the charge.`;
          },
        },
      ];

      return {
        id: 'faction_combat_trigger_sabotage',
        wing: 'armory',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(b ?? cmdr),
        spell,
        m1: a,
        m2: b,
        headline: `Combat Sabotage: ${aName} Stepped on ${bName}'s Triggers!`,
        body: `During morning drills outside the Armory, rival ${aName} deliberately yelled "Move to blockers!" right over ${bName}'s attack triggers—nearly starting a full-blown melee in the training yard!`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: a, m2: b }),
      };
    },
  },
  {
    id: 'faction_alliance_solidarity_pact',
    wing: 'great_hall',
    source: 'court',
    cooldown: 5,
    baseWeight: 11,
    canTrigger: ({ state }) => Boolean(findActiveRelationPair(state, 'alliance')),
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const found = findActiveRelationPair(state, 'alliance');
      const a = found?.a ?? state.minions.find((m) => !m.sideboarded);
      const b = found?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== a?.id);
      const aName = a ? a.name : 'an allied minion';
      const bName = b ? b.name : 'their sworn ally';
      const pactLabel = found?.rel.label ?? 'Court Alliance';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Publicly bless their ${pactLabel} with a Great Hall toast`,
          sub: `Authority +7, Stress -8, both ${aName} & ${bName} gain +12 Opinion & Unbothered & Vibing.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (a) {
              addMemory(a, `Commander blessed our ${pactLabel}`, 12, 5);
              addTempTrait(a, 'vibing', 3);
            }
            if (b) {
              addMemory(b, `Commander blessed our ${pactLabel}`, 12, 5);
              addTempTrait(b, 'vibing', 3);
            }
            return `Clinking matching goblets, ${aName} and ${bName} swear that any deck blessed with camaraderie like this is unbeatable.`;
          },
        },
        {
          label: `Recruit the allied duo as your elite Throne Room tandem patrol`,
          sub: `Authority +10, both gain Main Character Aura, slows active plots by 20%.`,
          tags: ['lawful', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 20);
            });
            if (a) {
              addMemory(a, `Honored as elite tandem guard`, 10, 4);
              addTempTrait(a, 'inspiring_aura', 3);
            }
            if (b) {
              addMemory(b, `Honored as elite tandem guard`, 10, 4);
              addTempTrait(b, 'inspiring_aura', 3);
            }
            return `${aName} and ${bName} patrol the corridors in dazzling sync—any schemers immediately duck behind tapestries.`;
          },
        },
        {
          label: `Quietly whisper that ${aName} is taking all the credit (divide & conquer)`,
          sub: `Authority +6, Stress +6, strains their Alliance (-30 pair opinion).`,
          tags: ['scheming', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cautious']) + 6,
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - 30, -60, 60);
              syncFactionsAndRelations(state, { silent: true });
            }
            return `A tiny seed of doubt takes root between ${aName} and ${bName}. No clique grows too big under your watchful eye.`;
          },
        },
      ];

      return {
        id: 'faction_alliance_solidarity_pact',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(a ?? cmdr),
        spell,
        m1: a,
        m2: b,
        headline: `Allied Front: ${aName} & ${bName} Seal Their ${pactLabel}`,
        body: `Inseparable allies ${aName} and ${bName} march down the Great Hall in matching sleeves, announcing a formal ${pactLabel}—wherever one goes during Spell Events, the other has their back!`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: a, m2: b }),
      };
    },
  },
  {
    id: 'faction_clique_turf_war',
    wing: 'great_hall',
    source: 'court',
    cooldown: 5,
    baseWeight: 12,
    canTrigger: ({ state }) =>
      Boolean(findActiveRelationPair(state, 'rivalry')) &&
      state.minions.filter((m) => !m.sideboarded).length >= 3,
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const found = findActiveRelationPair(state, 'rivalry');
      const a = found?.a ?? state.minions.find((m) => !m.sideboarded);
      const b = found?.b ?? state.minions.find((m) => !m.sideboarded && m.id !== a?.id);
      const aName = a ? a.name : 'Faction A';
      const bName = b ? b.name : 'Faction B';
      const spell = getFallbackSpellCard(state, 'great_hall');

      const choices: EventChoice[] = [
        {
          label: `Broker a Great Hall Peace Accord across every lunch table`,
          sub: `Authority +5, Stress -10, dissolves Rivalry, all active minions +8 Opinion.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) + 36, -60, 60);
              state.relations = (state.relations ?? []).filter(
                (r) => !(r.id === key && r.kind === 'rivalry'),
              );
              syncFactionsAndRelations(state, { silent: true });
            }
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Great Hall Peace Accord`, 8, 4));
            return `Chalk lines are scrubbed off the stone floor as rival cliques swap snacks instead of insults.`;
          },
        },
        {
          label: `Slam the Command Gavel and impose strict Great Hall Martial Law`,
          sub: `Authority +12, Stress +10, ${aName} & ${bName} both grumble (-10 Opinion each).`,
          tags: ['bold', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'lawful']) + 10,
          run: () => {
            state.authority = clamp(state.authority + 12, 0, 100);
            if (a) addMemory(a, `Cracked down on our clique turf war`, -10, 4);
            if (b) addMemory(b, `Cracked down on our clique turf war`, -10, 4);
            return `Dead silence blankets the banquet tables. Nobody dares toss another mana-roll while you're watching.`;
          },
        },
        {
          label: `Sell {1} ringside seats and let the cliques tire themselves out`,
          sub: `Authority +8, Stress -6, deepens Rivalry & cuts Coalition mutiny progress by 20%.`,
          tags: ['greedy', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'chaotic']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (a && b) {
              const key = pairKeyOf(a.id, b.id);
              state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - 16, -60, 60);
            }
            (state.coalitions ?? []).forEach((c) => {
              c.progress = Math.max(0, c.progress - 20);
            });
            return `You pocket a tidy heap of {1} admissions while rival factions spend all their energy arguing over napkin territory instead of plotting mutiny!`;
          },
        },
      ];

      return {
        id: 'faction_clique_turf_war',
        wing: 'great_hall',
        source: 'court',
        featuredCard: makeFeaturedCardFromEntity(a ?? cmdr),
        spell,
        m1: a,
        m2: b,
        headline: `Faction Turf War: ${aName} vs. ${bName} Splits the Great Hall!`,
        body: `The rivalry between ${aName} and ${bName} just boiled over into a full Great Hall clique war—minions have drawn chalk borders across the banquet tables and are catapulting mana-biscuits across the room!`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: a, m2: b }),
      };
    },
  },
  {
    id: 'faction_coalition_ultimatum',
    wing: 'throne_room',
    source: 'crisis',
    cooldown: 4,
    baseWeight: 18,
    canTrigger: ({ state }) => (state.coalitions?.length ?? 0) > 0,
    weight: ({ state }) => {
      const coal = state.coalitions?.[0];
      if (!coal) return 1;
      return coal.progress >= 45 ? 1.8 : 1.15;
    },
    build: (ctx) => {
      const { state } = ctx;
      const cmdr = state.commander;
      const coalition = state.coalitions?.[0];
      const members = (coalition?.memberIds ?? [])
        .map((id) => state.minions.find((m) => m.id === id && !m.sideboarded))
        .filter((m): m is Entity => Boolean(m));
      const m1 = members[0] ?? state.minions.find((m) => !m.sideboarded);
      const m2 = members[1] ?? state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
      const cName = coalition?.name ?? 'The 99 Rebellion Coalition';
      const leadName = m1 ? m1.name : 'the rebel spokesperson';
      const defectorName = m2 ? m2.name : 'a wavering member';
      const spell = getFallbackSpellCard(state, 'throne_room');

      const choices: EventChoice[] = [
        {
          label: `Grant sweeping Court concessions to appease "${cName}"`,
          sub: `Authority -8, Stress -10, Coalition progress -45%, all ${members.length || 3} members +18 Opinion.`,
          tags: ['humble', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'generous']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 8, 0, 100);
            if (coalition) {
              coalition.progress = Math.max(0, coalition.progress - 45);
            }
            members.forEach((m) => addMemory(m, `Commander met Coalition demands`, 18, 5));
            syncFactionsAndRelations(state, { silent: true });
            return `Signing their scroll of grievances right on the dais takes the wind straight out of "${cName}"—half the banners drop on the spot!`;
          },
        },
        {
          label: `Pull ${defectorName} aside with a golden Treasure bribe to break Coalition quorum`,
          sub: `Stress +6, ${defectorName} flips (+28 Opinion & Drunk on Treasure), Coalition progress -30%.`,
          tags: ['scheming', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'greedy']) + 6,
          run: () => {
            if (m2) {
              addMemory(m2, `Lucrative deal to leave the Coalition`, 28, 5);
              addTempTrait(m2, 'drunk_on_treasure', 3);
            }
            if (coalition) {
              coalition.progress = Math.max(0, coalition.progress - 30);
            }
            syncFactionsAndRelations(state, { silent: true });
            return `One gleaming Treasure satchel later, ${defectorName} quietly pockets their protest sign and walks back to your side of the Throne Room!`;
          },
        },
        {
          label: `Refuse every demand—stare down "${cName}" from the Throne`,
          sub: `Authority +12, Stress +14, Coalition members seethe (-10 Opinion) & ${leadName} gets Goaded.`,
          tags: ['bold', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'cruel']) + 14,
          run: () => {
            state.authority = clamp(state.authority + 12, 0, 100);
            members.forEach((m) => addMemory(m, `Defied our Coalition ultimatum`, -10, 4));
            if (m1) addTempTrait(m1, 'goaded', 3);
            return `Your thunderous refusal rattles the stained glass! Nobody dares storm the dais today, though "${cName}" vows they aren't done yet.`;
          },
        },
      ];

      return {
        id: 'faction_coalition_ultimatum',
        wing: 'throne_room',
        source: 'crisis',
        featuredCard: makeFeaturedCardFromEntity(m1 ?? cmdr),
        spell,
        m1,
        m2,
        headline: `Faction Crisis: "${cName}" Demands Concessions!`,
        body: `United by a shared grudge, ${members.length || 3} hostile minions—led by ${leadName} and backed by ${defectorName}—march into the Throne Room behind "${cName}" (${coalition?.progress ?? 40}% mutiny readiness) demanding immediate change!`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
