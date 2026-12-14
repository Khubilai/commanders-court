import { computeOpinion } from '../opinion.js';
import type {
  CourtEvent,
  EventBuildContext,
  EventDefinition,
  GameState,
  PendingFollowUp,
  SpellCard,
} from '../types.js';
import { ARCHETYPE_EVENTS } from './archetypes.js';
import { getSpellWing } from './helpers.js';
import { ARMORY_SIGNATURE_EVENTS } from './signatures/armory.js';
import { LIBRARY_SIGNATURE_EVENTS } from './signatures/library.js';
import { SANCTUM_SIGNATURE_EVENTS } from './signatures/sanctum.js';
import { TREASURY_SIGNATURE_EVENTS } from './signatures/treasury.js';
import { WING_PACK_EVENTS } from './wings/index.js';

export const DEFAULT_EVENT_REGISTRY: EventDefinition[] = [
  ...TREASURY_SIGNATURE_EVENTS,
  ...ARMORY_SIGNATURE_EVENTS,
  ...LIBRARY_SIGNATURE_EVENTS,
  ...SANCTUM_SIGNATURE_EVENTS,
  ...WING_PACK_EVENTS,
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
  /** Specificity tier: 4 = signature spellName, 3 = tag/maybe_castle match, 2 = wing match, 1 = category fallback */
  tier: number;
}

function matchesSpell(state: GameState, spell: SpellCard, def: EventDefinition): SpellMatchResult {
  if (def.isFollowUpOnly) return { matched: false, tier: 0 };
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

  let matched = false;
  if (def.spellNames && def.requiredCategories) {
    matched = spellNameHit || categoryHit;
  } else if (def.spellNames) {
    matched = spellNameHit;
  } else if (def.requiredTags || def.requiredCategories || def.requiredWing) {
    matched = categoryHit && tagHit;
  }

  if (!matched) return { matched: false, tier: 0 };

  if (def.canTrigger && !def.canTrigger({ state, spell })) {
    return { matched: false, tier: 0 };
  }

  let tier = 1;
  if (spellNameHit || (!!def.spellNames && matched)) {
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
  registry?: EventDefinition[];
  rng?: () => number;
}

interface WeightedCandidate {
  spell: SpellCard;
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

export function directNextEvent(
  state: GameState,
  options: DirectEventOptions = {},
): CourtEvent | null {
  const registry = options.registry ?? getEventRegistry();
  const rng = options.rng ?? Math.random;

  // Ensure new campaign state fields exist even on partially constructed test states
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

  // 2. Due follow-up events take priority over regular turn draws
  const followUpEvent = resolveFollowUpEvent(state, registry);
  if (followUpEvent) {
    return followUpEvent;
  }

  if (!state.spells || state.spells.length === 0) {
    return null;
  }

  // 3. Weighted candidate scoring across deck spells
  const minCast = Math.min(...state.spells.map((s) => s.timesCast));
  const activeMinions = state.minions.filter((m) => !m.sideboarded);
  const hostileCount = activeMinions.filter(
    (m) => computeOpinion(m, state.commander, state).score <= -20,
  ).length;
  const highDrama = state.stress >= 50 || hostileCount >= 2 || state.plots.length > 0;

  const candidates: WeightedCandidate[] = state.spells.map((spell) => {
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

    return { spell, def, weight: Math.max(0.1, weight), onCooldown };
  });

  // Cooldown enforcement: never repeat an event inside its cooldown window if another candidate is eligible
  const eligibleOffCooldown = candidates.filter((c) => !c.onCooldown);
  const pool = eligibleOffCooldown.length > 0 ? eligibleOffCooldown : candidates;

  const chosen = pickWeighted(pool, rng);
  chosen.spell.timesCast += 1;
  const ev = chosen.def.build({ state, spell: chosen.spell });
  state.eventHistory[ev.id] = state.turn;
  return ev;
}
