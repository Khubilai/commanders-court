import { areOppositeTraits } from './classifier.js';
import { TRAITS } from './data/traits.js';
import { checkZeroToughnessDeaths, getRawEffectiveToughness } from './graveyard.js';
import { clamp } from './utils.js';
import type { ChronicleTone, Entity, GameState, ToggleTraitResult } from './types.js';

export const MAX_PERMANENT_TRAITS = 4;

export function getConflictingPermTrait(entity: Pick<Entity, 'permTraits'>, traitId: string): string | null {
  for (const existing of entity.permTraits) {
    if (areOppositeTraits(existing, traitId)) {
      return existing;
    }
  }
  return null;
}

export function togglePermanentTrait(
  state: GameState,
  target: 'commander' | string,
  traitId: string,
): ToggleTraitResult {
  const trait = TRAITS[traitId];
  if (!trait || trait.kind !== 'permanent') {
    return {
      ok: false,
      reason: 'invalid_trait',
      traitId,
      message: 'Only permanent traits can be edited.',
    };
  }

  const isCommander = target === 'commander' || target === state.commander.id;
  const entity = isCommander
    ? state.commander
    : state.minions.find((m) => m.id === target);

  if (!entity) {
    return {
      ok: false,
      reason: 'not_found',
      traitId,
      message: 'Character not found in the Court.',
    };
  }

  const existingIdx = entity.permTraits.indexOf(traitId);
  if (existingIdx !== -1) {
    const beforeToughness = getRawEffectiveToughness(entity);
    entity.permTraits.splice(existingIdx, 1);
    const message = `Custom traits: ${entity.name} shed the ${trait.name} trait.`;
    logChronicle(state, message, 'neutral');
    if (
      trait.stats?.toughness !== undefined &&
      trait.stats.toughness > 0 &&
      beforeToughness > 0 &&
      getRawEffectiveToughness(entity) <= 0
    ) {
      checkZeroToughnessDeaths(state, { newlyPenalizedEntityIds: [entity.id] });
    }
    return {
      ok: true,
      action: 'removed',
      traitId,
      message,
    };
  }

  if (entity.permTraits.length >= MAX_PERMANENT_TRAITS) {
    return {
      ok: false,
      reason: 'max_reached',
      traitId,
      message: `${entity.name} already has ${MAX_PERMANENT_TRAITS} permanent traits. Remove one before adding ${trait.name}.`,
    };
  }

  const conflictTraitId = getConflictingPermTrait(entity, traitId);
  if (conflictTraitId) {
    const conflictName = TRAITS[conflictTraitId]?.name ?? conflictTraitId;
    return {
      ok: false,
      reason: 'opposite_conflict',
      traitId,
      conflictTraitId,
      message: `${trait.name} contradicts ${conflictName}. Remove ${conflictName} first.`,
    };
  }

  const beforeToughness = getRawEffectiveToughness(entity);
  entity.permTraits.push(traitId);
  const message = `Custom traits: ${entity.name} is now ${trait.name}!`;
  logChronicle(state, message, 'neutral');
  if (
    trait.stats?.toughness !== undefined &&
    trait.stats.toughness < 0 &&
    beforeToughness > 0 &&
    getRawEffectiveToughness(entity) <= 0
  ) {
    checkZeroToughnessDeaths(state, { newlyPenalizedEntityIds: [entity.id] });
  }
  return {
    ok: true,
    action: 'added',
    traitId,
    message,
  };
}

export function addTempTrait(entity: Entity, traitId: string, turns?: number): void {
  const def = TRAITS[traitId];
  if (!def) return;
  const duration = turns || def.defaultDuration || 3;
  const existing = entity.tempTraits.find((t) => t.id === traitId);
  if (existing) {
    existing.turns = Math.max(existing.turns, duration);
  } else {
    entity.tempTraits.push({ id: traitId, turns: duration });
  }
}

export function addMemory(minion: Entity, label: string, delta: number, turns = 4): void {
  const existing = minion.memories.find((m) => m.label === label);
  if (existing) {
    existing.delta = clamp(existing.delta + delta, -50, 50);
    existing.turns = Math.max(existing.turns, turns);
  } else {
    minion.memories.push({ label, delta, turns });
    if (minion.memories.length > 6) minion.memories.shift();
  }
}

export function logChronicle(state: GameState, text: string, tone: ChronicleTone = 'neutral'): void {
  state.chronicle.unshift({ turn: state.turn, text, tone });
  if (state.chronicle.length > 80) state.chronicle.pop();
}
