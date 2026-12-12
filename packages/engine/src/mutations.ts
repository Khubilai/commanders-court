import { TRAITS } from './data/traits.js';
import { clamp } from './utils.js';
import type { ChronicleTone, Entity, GameState } from './types.js';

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
