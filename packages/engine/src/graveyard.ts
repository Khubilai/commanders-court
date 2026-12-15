import { entityHasAbility } from './creatureProfile.js';
import { TRAITS } from './data/traits.js';
import { getEffectiveStats } from './opinion.js';
import { clamp } from './utils.js';
import type { Entity, GameState } from './types.js';

export interface GraveyardTransition {
  entityId: string;
  entityName: string;
  kind: 'minion_graveyard' | 'commander_zone_bounce';
  clearedTraits: string[];
  rawToughness: number;
  message: string;
}

export function isInGraveyard(entity: Pick<Entity, 'tempTraits'>): boolean {
  return entity.tempTraits.some((t) => t.id === 'in_the_graveyard');
}

export function getRawEffectiveToughness(entity: Entity): number {
  const eff = getEffectiveStats(entity);
  return eff.toughness.base + eff.toughness.mod;
}

export function hasToughnessReducingTempMod(entity: Entity): boolean {
  for (const temp of entity.tempTraits) {
    const def = TRAITS[temp.id];
    if (!def) continue;
    if (def.stats?.toughness !== undefined && def.stats.toughness < 0) {
      return true;
    }
    if (
      def.baseOverride?.toughness !== undefined &&
      def.baseOverride.toughness < entity.baseStats.toughness
    ) {
      return true;
    }
  }
  return false;
}

function appendChronicleEntry(
  state: GameState,
  text: string,
  tone: 'neutral' | 'good' | 'warn' | 'bad',
): void {
  state.chronicle.unshift({ turn: state.turn, text, tone });
  if (state.chronicle.length > 80) state.chronicle.pop();
}

export interface ZeroToughnessCheckOptions {
  /** Entity IDs whose toughness was just actively reduced (e.g. via Custom Trait Editor) */
  newlyPenalizedEntityIds?: string[];
}

/**
 * State-based action check: sends any creature whose effective toughness dropped to 0 or less
 * to the Graveyard (The Crypts), resetting temporary modifiers and applying `in_the_graveyard`
 * (or bouncing the Commander back to the Command Zone with Commander Tax stress).
 *
 * Guards against infinite death loops:
 * 1. Skips minions already `in_the_graveyard`.
 * 2. Requires either an active toughness-reducing temporary modifier OR an explicit new
 *    toughness-lowering mutation (`newlyPenalizedEntityIds`), so printed 0/0 creatures or
 *    1/1s with -1 toughness permanent traits do not loop-die every turn once temp mods reset.
 */
export function checkZeroToughnessDeaths(
  state: GameState,
  options: ZeroToughnessCheckOptions = {},
): GraveyardTransition[] {
  const transitions: GraveyardTransition[] = [];
  const newlyPenalized = new Set(options.newlyPenalizedEntityIds ?? []);

  // 1. Check active (non-sideboarded) minions
  for (const m of state.minions) {
    if (m.sideboarded) continue;
    if (isInGraveyard(m)) continue;

    const rawToughness = getRawEffectiveToughness(m);
    if (rawToughness > 0) continue;

    const triggeredByTemp = hasToughnessReducingTempMod(m);
    const triggeredByNewPenalty = newlyPenalized.has(m.id);
    if (!triggeredByTemp && !triggeredByNewPenalty) continue;

    const clearedTraits = m.tempTraits.map((t) => TRAITS[t.id]?.name ?? t.id);
    const hadSkullclamp = m.tempTraits.some((t) => t.id === 'skullclamped');

    // MTG zone-change reset: wipe active temporary modifiers & drop held Equipment custody
    m.tempTraits = [];
    if (state.itemCustody) {
      for (const [itemKey, holderId] of Object.entries(state.itemCustody)) {
        if (holderId === m.id) {
          delete state.itemCustody[itemKey];
        }
      }
    }

    const likesCrypts =
      m.permTraits.includes('undying') ||
      entityHasAbility(m, 'graveyard_recursion') ||
      entityHasAbility(m, 'death_trigger');
    const duration = likesCrypts ? 2 : (TRAITS.in_the_graveyard?.defaultDuration ?? 3);
    m.tempTraits.push({ id: 'in_the_graveyard', turns: duration });

    let message: string;
    if (hadSkullclamp && likesCrypts) {
      message = `⚰️ ${m.name} hit ${rawToughness} toughness under Skullclamp and happily slipped down into the Crypts (${duration}t)—"Hey, at least you drew two cards!" Active modifiers cleared.`;
    } else if (hadSkullclamp) {
      message = `⚰️ ${m.name} hit ${rawToughness} toughness wearing Skullclamp and tumbled straight into the Graveyard (${duration}t)! Active modifiers cleared; they are glaring up from the Crypts.`;
    } else if (likesCrypts) {
      message = `⚰️ ${m.name} dropped to ${rawToughness} toughness and drifted down to the Crypts (${duration}t). Active modifiers cleared—they already know the stairs back up.`;
    } else {
      message = `⚰️ ${m.name} hit ${rawToughness} toughness and was sent to the Graveyard (${duration}t)! Active modifiers cleared, and they definitely blame ${state.commander.name}.`;
    }

    appendChronicleEntry(state, message, likesCrypts ? 'warn' : 'bad');
    transitions.push({
      entityId: m.id,
      entityName: m.name,
      kind: 'minion_graveyard',
      clearedTraits,
      rawToughness,
      message,
    });
  }

  // 2. Check Commander (Command Zone bounce + Commander Tax instead of rotting in the Crypts!)
  const cmdr = state.commander;
  const cmdrRawToughness = getRawEffectiveToughness(cmdr);
  if (
    cmdrRawToughness <= 0 &&
    (hasToughnessReducingTempMod(cmdr) || newlyPenalized.has(cmdr.id))
  ) {
    const clearedTraits = cmdr.tempTraits.map((t) => TRAITS[t.id]?.name ?? t.id);
    cmdr.tempTraits = [];
    state.stress = clamp(state.stress + 12, 0, 100);
    state.authority = clamp(state.authority - 6, 0, 100);

    const message = `👑 ${cmdr.name} dropped to ${cmdrRawToughness} toughness and bounced straight back to the Command Zone! Active modifiers cleared (+12 Commander Tax Stress, -6 Authority).`;
    appendChronicleEntry(state, message, 'bad');
    transitions.push({
      entityId: cmdr.id,
      entityName: cmdr.name,
      kind: 'commander_zone_bounce',
      clearedTraits,
      rawToughness: cmdrRawToughness,
      message,
    });
  }

  return transitions;
}
