import { computeOpinion } from '../opinion.js';
import type {
  CourtEvent,
  Entity,
  EventBuildContext,
  EventDefinition,
  EventSource,
  GameState,
  PendingFollowUp,
  SpellCard,
} from '../types.js';
import { ARCHETYPE_EVENTS } from './archetypes.js';
import { CASTLE_CHAIN_EVENTS } from './chains/index.js';
import { COURT_AND_CRISIS_EVENTS, buildCreatureEvent } from './court/index.js';
import { getSpellWing } from './helpers.js';
import { ARMORY_SIGNATURE_EVENTS } from './signatures/armory.js';
import { LIBRARY_SIGNATURE_EVENTS } from './signatures/library.js';
import { SANCTUM_SIGNATURE_EVENTS } from './signatures/sanctum.js';
import { STAPLE_SIGNATURE_EVENTS } from './signatures/staples.js';
import { TREASURY_SIGNATURE_EVENTS } from './signatures/treasury.js';
import { THEME_MOTIF_EVENTS } from './themes.js';
import { WING_PACK_EVENTS } from './wings/index.js';

export const DEFAULT_EVENT_REGISTRY: EventDefinition[] = [
  ...TREASURY_SIGNATURE_EVENTS,
  ...ARMORY_SIGNATURE_EVENTS,
  ...LIBRARY_SIGNATURE_EVENTS,
  ...SANCTUM_SIGNATURE_EVENTS,
  ...STAPLE_SIGNATURE_EVENTS,
  ...THEME_MOTIF_EVENTS,
  ...WING_PACK_EVENTS,
  ...CASTLE_CHAIN_EVENTS,
  ...COURT_AND_CRISIS_EVENTS,
  ...ARCHETYPE_EVENTS,
];

const customRegisteredEvents: EventDefinition[] = [];

export function registerEventDefinition(def: EventDefinition): void {
  const idx = customRegisteredEvents.findIndex((d) => d.id === def.id);
  if (idx >= 0) {
    customRegisteredEvents[idx] = def;
  } else {
    customRegisteredEvents.push(def);
  }
}

export function getEventRegistry(): EventDefinition[] {
  return [...customRegisteredEvents, ...DEFAULT_EVENT_REGISTRY];
}

export function isEventOnCooldown(state: GameState, def: Pick<EventDefinition, 'id' | 'cooldown'>): boolean {
  if (def.cooldown <= 0) return false;
  const lastTurn = state.eventHistory?.[def.id];
  if (lastTurn === undefined) return false;
  return state.turn - lastTurn < def.cooldown;
}

function matchesFlags(state: GameState, def: EventDefinition): boolean {
  if (!def.requiredFlags || def.requiredFlags.length === 0) return true;
  return def.requiredFlags.every((flag) => Boolean(state.castleFlags?.[flag]));
}

interface SpellMatchResult {
  matched: boolean;
  /** Specificity tier: 5 = signature staple, 4 = theme motif, 3 = function tag/maybe_castle, 2 = wing, 1 = category fallback */
  tier: number;
}

function matchesSpell(state: GameState, spell: SpellCard, def: EventDefinition): SpellMatchResult {
  if (def.isFollowUpOnly) return { matched: false, tier: 0 };
  if (def.source !== 'spell') return { matched: false, tier: 0 };
  if (!matchesFlags(state, def)) return { matched: false, tier: 0 };

  const spellWing = getSpellWing(spell);

  // Cards visiting from The Maybe Castle only trigger Maybe Castle audition events
  if (spellWing === 'maybe_castle' && def.requiredWing !== 'maybe_castle') {
    return { matched: false, tier: 0 };
  }
  if (def.requiredWing && def.requiredWing !== spellWing) {
    return { matched: false, tier: 0 };
  }

  const spellKey = spell.name.trim().toLowerCase();
  const spellNameHit = !!def.spellNames?.some((n) => n.toLowerCase() === spellKey);
  const categoryHit = !def.requiredCategories || def.requiredCategories.includes(spell.cat);
  const tags = spell.functionTags || [];
  const tagHit = !def.requiredTags || def.requiredTags.some((t) => tags.includes(t));
  const themes = spell.themeTags || [];
  const themeHit = !def.requiredThemeTags || def.requiredThemeTags.some((t) => themes.includes(t));

  let matched = false;
  if (def.spellNames && def.requiredCategories) {
    matched = spellNameHit || categoryHit;
  } else if (def.spellNames) {
    matched = spellNameHit;
  } else if (def.requiredThemeTags) {
    matched = categoryHit && tagHit && themeHit;
  } else if (def.requiredTags || def.requiredCategories || def.requiredWing) {
    matched = categoryHit && tagHit;
  }

  if (!matched) return { matched: false, tier: 0 };

  if (def.canTrigger && !def.canTrigger({ state, spell })) {
    return { matched: false, tier: 0 };
  }

  let tier = 1;
  if (spellNameHit || (!!def.spellNames && matched)) {
    tier = 5;
  } else if (def.requiredThemeTags && def.requiredThemeTags.length > 0) {
    tier = 4;
  } else if (def.requiredWing === 'maybe_castle' || (def.requiredTags && def.requiredTags.length > 0)) {
    tier = 3;
  } else if (def.requiredWing) {
    tier = 2;
  }

  return { matched: true, tier };
}

function pickDefinitionFromTier(
  state: GameState,
  pool: EventDefinition[],
  rng?: () => number,
): EventDefinition {
  const offCooldown = pool.filter((d) => !isEventOnCooldown(state, d));
  const candidates = offCooldown.length > 0 ? offCooldown : pool;
  if (candidates.length === 1) return candidates[0];

  // Prefer unseen definitions first so players experience variety before repeats
  const unseen = candidates.filter((d) => state.eventHistory?.[d.id] === undefined);
  const effective = unseen.length > 0 ? unseen : candidates;
  if (effective.length === 1) return effective[0];

  const rollFn = rng ?? Math.random;
  const total = effective.reduce((sum, d) => sum + Math.max(0.1, d.baseWeight), 0);
  let roll = rollFn() * total;
  for (const def of effective) {
    roll -= Math.max(0.1, def.baseWeight);
    if (roll <= 0) return def;
  }
  return effective[effective.length - 1];
}

export function selectDefinitionForSpell(
  state: GameState,
  spell: SpellCard,
  registry: EventDefinition[] = getEventRegistry(),
  rng?: () => number,
): EventDefinition {
  let bestTier = 0;
  let bestPool: EventDefinition[] = [];

  for (const def of registry) {
    const res = matchesSpell(state, spell, def);
    if (!res.matched) continue;
    if (res.tier > bestTier) {
      bestTier = res.tier;
      bestPool = [def];
    } else if (res.tier === bestTier) {
      bestPool.push(def);
    }
  }

  if (bestPool.length > 0) {
    return pickDefinitionFromTier(state, bestPool, rng);
  }

  // Guaranteed fallback to sorcery archetype
  return (
    registry.find((d) => d.id === 'arch_sorcery_grand_ritual') ??
    ARCHETYPE_EVENTS.find((d) => d.id === 'arch_sorcery_grand_ritual') ??
    ARCHETYPE_EVENTS[0]
  );
}

export function buildSpellEvent(
  state: GameState,
  spell: SpellCard,
  registry: EventDefinition[] = getEventRegistry(),
  rng?: () => number,
): CourtEvent {
  const def = selectDefinitionForSpell(state, spell, registry, rng);
  return def.build({ state, spell });
}

function resolveFollowUpEvent(
  state: GameState,
  registry: EventDefinition[],
): CourtEvent | null {
  if (!Array.isArray(state.pendingFollowUps) || state.pendingFollowUps.length === 0) {
    return null;
  }
  const dueIdx = state.pendingFollowUps.findIndex((f) => f.dueTurn <= state.turn);
  if (dueIdx === -1) return null;

  const followUp: PendingFollowUp = state.pendingFollowUps[dueIdx];
  const def = registry.find((d) => d.id === followUp.eventId);
  state.pendingFollowUps.splice(dueIdx, 1);

  if (!def) return null;
  if (!matchesFlags(state, def)) return null;

  const spell =
    (followUp.spellId ? state.spells.find((s) => s.id === followUp.spellId) : undefined) ??
    state.spells[0];
  const m1 = followUp.m1Id
    ? state.minions.find((m) => m.id === followUp.m1Id && !m.sideboarded)
    : undefined;
  const m2 = followUp.m2Id
    ? state.minions.find((m) => m.id === followUp.m2Id && !m.sideboarded)
    : undefined;

  const ctx: EventBuildContext = { state, spell, m1, m2, followUp };
  if (def.canTrigger && !def.canTrigger(ctx)) {
    return null;
  }

  const built = def.build(ctx);
  const event: CourtEvent = {
    ...built,
    source: 'followup',
  };
  state.eventHistory[event.id] = state.turn;
  return event;
}

export interface DirectEventOptions {
  specificSpell?: SpellCard | null;
  specificCreature?: Entity | null;
  registry?: EventDefinition[];
  rng?: () => number;
  preferSource?: EventSource;
  includeCourtOnTurn1?: boolean;
}

interface WeightedEventCandidate {
  kind: 'spell' | 'non_spell';
  spell?: SpellCard;
  def: EventDefinition;
  weight: number;
  onCooldown: boolean;
}

function pickWeighted<T extends { weight: number }>(items: T[], rng: () => number): T {
  const total = items.reduce((sum, item) => sum + Math.max(0.01, item.weight), 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= Math.max(0.01, item.weight);
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

function collectNonSpellCandidates(
  state: GameState,
  registry: EventDefinition[],
  sources: EventSource[],
): WeightedEventCandidate[] {
  const out: WeightedEventCandidate[] = [];
  for (const def of registry) {
    if (def.isFollowUpOnly) continue;
    if (!sources.includes(def.source)) continue;
    if (!matchesFlags(state, def)) continue;
    if (def.canTrigger && !def.canTrigger({ state })) continue;

    const onCooldown = isEventOnCooldown(state, def);
    let weight = def.baseWeight;

    const lastSeen = state.eventHistory[def.id];
    if (lastSeen !== undefined && state.turn - lastSeen <= Math.max(1, def.cooldown)) {
      weight *= 0.5;
    }
    if (def.weight) {
      weight *= Math.max(0.1, def.weight({ state }));
    }

    out.push({
      kind: 'non_spell',
      def,
      weight: Math.max(0.1, weight),
      onCooldown,
    });
  }
  return out;
}

export function directNextEvent(
  state: GameState,
  options: DirectEventOptions = {},
): CourtEvent | null {
  const registry = options.registry ?? getEventRegistry();
  const rng = options.rng ?? Math.random;

  // Ensure campaign state fields exist even on partially constructed test states
  if (!state.eventHistory) state.eventHistory = {};
  if (!state.castleFlags) state.castleFlags = {};
  if (!state.itemCustody) state.itemCustody = {};
  if (!state.pendingFollowUps) state.pendingFollowUps = [];

  // 1. Explicit spell trigger (e.g., player clicked a spell in Spellbook or Castle modal)
  if (options.specificSpell) {
    const spell = options.specificSpell;
    spell.timesCast += 1;
    const def = selectDefinitionForSpell(state, spell, registry, rng);
    const ev = def.build({ state, spell });
    state.eventHistory[ev.id] = state.turn;
    return ev;
  }

  // 1b. Explicit creature trigger (opinion-driven Creature Event for a targeted active creature)
  if (options.specificCreature) {
    const ev = buildCreatureEvent(state, options.specificCreature, { rng });
    if (ev) {
      state.eventHistory[ev.id] = state.turn;
    }
    return ev;
  }

  // 2. Due follow-up events take priority over regular turn draws
  if (!options.preferSource || options.preferSource === 'followup') {
    const followUpEvent = resolveFollowUpEvent(state, registry);
    if (followUpEvent) {
      return followUpEvent;
    }
  }

  // 3. Urgent state-triggered Crisis events (off cooldown) interrupt calm turns when active
  const crisisCandidates = collectNonSpellCandidates(state, registry, ['crisis']).filter(
    (c) => !c.onCooldown,
  );
  if (options.preferSource === 'crisis') {
    if (crisisCandidates.length === 0) return null;
    const chosen = pickWeighted(crisisCandidates, rng);
    const ev = chosen.def.build({ state });
    state.eventHistory[ev.id] = state.turn;
    return ev;
  }

  // 4. Court & Creature non-spell events
  const allowCourt =
    state.turn >= 2 ||
    Boolean(options.includeCourtOnTurn1) ||
    options.preferSource === 'court' ||
    options.preferSource === 'creature';
  const courtSources: EventSource[] =
    options.preferSource === 'court'
      ? ['court']
      : options.preferSource === 'creature'
        ? ['creature']
        : ['court', 'creature'];
  const courtCandidates = allowCourt
    ? collectNonSpellCandidates(state, registry, courtSources).filter((c) => !c.onCooldown)
    : [];

  if (options.preferSource === 'court' || options.preferSource === 'creature') {
    if (courtCandidates.length === 0) return null;
    const chosen = pickWeighted(courtCandidates, rng);
    const ev = chosen.def.build({ state });
    state.eventHistory[ev.id] = state.turn;
    return ev;
  }

  // 5. Weighted candidate scoring across deck spells
  const spellCandidates: WeightedEventCandidate[] = [];
  if (state.spells && state.spells.length > 0) {
    const minCast = Math.min(...state.spells.map((s) => s.timesCast));
    const activeMinions = state.minions.filter((m) => !m.sideboarded);
    const hostileCount = activeMinions.filter(
      (m) => computeOpinion(m, state.commander, state).score <= -20,
    ).length;
    const highDrama = state.stress >= 50 || hostileCount >= 2 || state.plots.length > 0;

    for (const spell of state.spells) {
      const def = selectDefinitionForSpell(state, spell, registry, rng);
      const onCooldown = isEventOnCooldown(state, def);

      let weight = def.baseWeight;
      // Prefer less-frequently cast spells so the whole Spellbook cycles cleanly
      const castDelta = spell.timesCast - minCast;
      if (castDelta === 0) weight *= 1.8;
      else if (castDelta === 1) weight *= 0.85;
      else weight *= 0.4;

      // Slight boost for dramatic tags during tense turns
      const tags = spell.functionTags || [];
      if (highDrama && (tags.includes('boardwipe') || tags.includes('tax_stax') || tags.includes('sacrifice'))) {
        weight *= 1.25;
      }

      // Penalize recently seen event IDs even after cooldown expires
      const lastSeen = state.eventHistory[def.id];
      if (lastSeen !== undefined && state.turn - lastSeen <= Math.max(1, def.cooldown)) {
        weight *= 0.5;
      }

      if (def.weight) {
        weight *= Math.max(0.1, def.weight({ state, spell }));
      }

      spellCandidates.push({
        kind: 'spell',
        spell,
        def,
        weight: Math.max(0.1, weight),
        onCooldown,
      });
    }
  }

  // Combine pools: urgent Crises first when active, then off-cooldown Spells, then Court/Creature drama
  const eligibleSpellsOffCooldown = spellCandidates.filter((c) => !c.onCooldown);
  let pool: WeightedEventCandidate[];
  if (options.preferSource === 'spell') {
    pool = eligibleSpellsOffCooldown.length > 0 ? eligibleSpellsOffCooldown : spellCandidates;
  } else {
    const combinedOffCooldown = [
      ...crisisCandidates,
      ...eligibleSpellsOffCooldown,
      ...courtCandidates,
    ];
    pool = combinedOffCooldown.length > 0 ? combinedOffCooldown : spellCandidates;
  }

  if (pool.length === 0) {
    return null;
  }

  const chosen = pickWeighted(pool, rng);
  if (chosen.kind === 'spell' && chosen.spell) {
    chosen.spell.timesCast += 1;
    const ev = chosen.def.build({ state, spell: chosen.spell });
    state.eventHistory[ev.id] = state.turn;
    return ev;
  }

  const ev = chosen.def.build({ state });
  state.eventHistory[ev.id] = state.turn;
  return ev;
}
