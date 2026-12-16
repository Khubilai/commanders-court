import { isInGraveyard } from './graveyard.js';
import { addMemory, addTempTrait, logChronicle } from './mutations.js';
import { computeOpinion, computePairOpinion, extractSubtypes } from './opinion.js';
import { clamp } from './utils.js';
import type {
  ActionResult,
  CoalitionFaction,
  Entity,
  GameState,
  MinionRelation,
} from './types.js';

export const ALLIANCE_OPINION_THRESHOLD = 25;
export const RIVALRY_OPINION_THRESHOLD = -25;
export const ALLIANCE_BREAK_THRESHOLD = 10;
export const RIVALRY_BREAK_THRESHOLD = -10;
export const COALITION_HOSTILE_THRESHOLD = -25;
export const COALITION_MIN_MEMBERS = 3;
export const MAX_RELATIONS_PER_MINION = 3;

export function pairKeyOf(aId: string, bId: string): string {
  return [aId, bId].sort().join('::');
}

export function ensureFactionState(state: GameState): void {
  if (!Array.isArray(state.relations)) state.relations = [];
  if (!Array.isArray(state.coalitions)) state.coalitions = [];
}

export function getRelationsForEntity(state: GameState, entityId: string): MinionRelation[] {
  ensureFactionState(state);
  return state.relations.filter((r) => r.memberIds[0] === entityId || r.memberIds[1] === entityId);
}

export function getRelationBetween(
  state: GameState,
  aId: string,
  bId: string,
): MinionRelation | undefined {
  ensureFactionState(state);
  const key = pairKeyOf(aId, bId);
  return state.relations.find((r) => r.id === key);
}

export function getAlliesForEntity(state: GameState, entityId: string): Entity[] {
  const rels = getRelationsForEntity(state, entityId).filter((r) => r.kind === 'alliance');
  const out: Entity[] = [];
  for (const rel of rels) {
    const peerId = rel.memberIds[0] === entityId ? rel.memberIds[1] : rel.memberIds[0];
    const peer = state.minions.find((m) => m.id === peerId && !m.sideboarded);
    if (peer) out.push(peer);
  }
  return out;
}

export function getRivalsForEntity(state: GameState, entityId: string): Entity[] {
  const rels = getRelationsForEntity(state, entityId).filter((r) => r.kind === 'rivalry');
  const out: Entity[] = [];
  for (const rel of rels) {
    const peerId = rel.memberIds[0] === entityId ? rel.memberIds[1] : rel.memberIds[0];
    const peer = state.minions.find((m) => m.id === peerId && !m.sideboarded);
    if (peer) out.push(peer);
  }
  return out;
}

export function getCoalitionForEntity(
  state: GameState,
  entityId: string,
): CoalitionFaction | null {
  ensureFactionState(state);
  return state.coalitions.find((c) => c.memberIds.includes(entityId)) ?? null;
}

function deriveRelationLabel(a: Entity, b: Entity, kind: 'alliance' | 'rivalry'): string {
  const subsA = extractSubtypes(a.types);
  const subsB = extractSubtypes(b.types);
  const sharedSub = subsA.find((s) => subsB.includes(s));
  if (kind === 'alliance') {
    if (sharedSub) return `${sharedSub} Kinship Pact`;
    if (a.permTraits.some((t) => b.permTraits.includes(t))) return 'Kindred Clique';
    return 'Court Alliance';
  }
  if (sharedSub) return `${sharedSub} Turf Feud`;
  return 'Bitter Rivalry';
}

function deriveCoalitionName(members: Entity[]): string {
  const subCounts = new Map<string, number>();
  for (const m of members) {
    for (const sub of extractSubtypes(m.types)) {
      subCounts.set(sub, (subCounts.get(sub) ?? 0) + 1);
    }
  }
  let topSub: string | null = null;
  let topCount = 0;
  for (const [sub, count] of subCounts.entries()) {
    if (count > topCount) {
      topSub = sub;
      topCount = count;
    }
  }
  if (topSub && topCount >= 2) {
    return `The ${topSub} Grievance Coalition`;
  }
  if (members.some((m) => isInGraveyard(m))) {
    return 'The Crypts & Hall Mutiny Bloc';
  }
  return 'The 99 Rebellion Coalition';
}

export interface SyncFactionsOptions {
  silent?: boolean;
  advanceCoalitions?: boolean;
  maxNewRelations?: number;
}

export interface SyncFactionsResult {
  formedRelations: MinionRelation[];
  dissolvedRelations: MinionRelation[];
  formedCoalition: CoalitionFaction | null;
  triggeredCoalition: CoalitionFaction | null;
}

/**
 * Evaluates pair opinions and Commander hostility across all active (non-sideboarded)
 * minions to maintain Alliances (>= +25), Rivalries (<= -25), and Coalition Factions
 * (3+ hostile minions <= -25 opinion against the Commander).
 */
export function syncFactionsAndRelations(
  state: GameState,
  options: SyncFactionsOptions = {},
): SyncFactionsResult {
  ensureFactionState(state);
  const silent = Boolean(options.silent);
  const maxNew = options.maxNewRelations ?? 3;
  const active = state.minions.filter((m) => !m.sideboarded);
  const activeById = new Map(active.map((m) => [m.id, m]));

  const formedRelations: MinionRelation[] = [];
  const dissolvedRelations: MinionRelation[] = [];

  // 1. Prune invalid or broken relations (using hysteresis so relations don't flicker)
  const keptRelations: MinionRelation[] = [];
  for (const rel of state.relations) {
    const a = activeById.get(rel.memberIds[0]);
    const b = activeById.get(rel.memberIds[1]);
    if (!a || !b) {
      dissolvedRelations.push(rel);
      continue;
    }
    const pairOp = computePairOpinion(a, b, state.pairMods);
    if (rel.kind === 'alliance' && pairOp < ALLIANCE_BREAK_THRESHOLD) {
      dissolvedRelations.push(rel);
      if (!silent) {
        logChronicle(
          state,
          `💔 Alliance dissolved: ${a.name} and ${b.name} drifted apart after cooling relations.`,
          'neutral',
        );
      }
      continue;
    }
    if (rel.kind === 'rivalry' && pairOp > RIVALRY_BREAK_THRESHOLD) {
      dissolvedRelations.push(rel);
      if (!silent) {
        logChronicle(
          state,
          `🕊️ Rivalry ended: ${a.name} and ${b.name} finally buried the hatchet.`,
          'good',
        );
      }
      continue;
    }
    keptRelations.push(rel);
  }
  state.relations = keptRelations;

  // Track relation count per minion so big decks stay readable
  const relCount = new Map<string, number>();
  const existingKeys = new Set<string>();
  for (const rel of state.relations) {
    existingKeys.add(rel.id);
    relCount.set(rel.memberIds[0], (relCount.get(rel.memberIds[0]) ?? 0) + 1);
    relCount.set(rel.memberIds[1], (relCount.get(rel.memberIds[1]) ?? 0) + 1);
  }

  // 2. Discover candidate new Alliances (>= +25) and Rivalries (<= -25), strongest first
  const candidates: Array<{
    a: Entity;
    b: Entity;
    key: string;
    score: number;
    kind: 'alliance' | 'rivalry';
  }> = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const key = pairKeyOf(a.id, b.id);
      if (existingKeys.has(key)) continue;
      const score = computePairOpinion(a, b, state.pairMods);
      if (score >= ALLIANCE_OPINION_THRESHOLD) {
        candidates.push({ a, b, key, score, kind: 'alliance' });
      } else if (score <= RIVALRY_OPINION_THRESHOLD) {
        candidates.push({ a, b, key, score, kind: 'rivalry' });
      }
    }
  }

  candidates.sort((x, y) => Math.abs(y.score) - Math.abs(x.score));

  for (const cand of candidates) {
    if (formedRelations.length >= maxNew) break;
    const countA = relCount.get(cand.a.id) ?? 0;
    const countB = relCount.get(cand.b.id) ?? 0;
    if (countA >= MAX_RELATIONS_PER_MINION || countB >= MAX_RELATIONS_PER_MINION) continue;

    const sortedIds = [cand.a.id, cand.b.id].sort() as [string, string];
    const rel: MinionRelation = {
      id: cand.key,
      kind: cand.kind,
      memberIds: sortedIds,
      formedTurn: state.turn,
      label: deriveRelationLabel(cand.a, cand.b, cand.kind),
    };
    state.relations.push(rel);
    existingKeys.add(cand.key);
    relCount.set(cand.a.id, countA + 1);
    relCount.set(cand.b.id, countB + 1);
    formedRelations.push(rel);

    if (!silent) {
      if (cand.kind === 'alliance') {
        logChronicle(
          state,
          `🤝 New Alliance! ${cand.a.name} and ${cand.b.name} formed a ${rel.label} and swore to defend each other during Spell Events.`,
          'good',
        );
      } else {
        logChronicle(
          state,
          `⚔️ New Rivalry! ${cand.a.name} and ${cand.b.name} ignited a ${rel.label}—expect petty sabotage across the Great Hall!`,
          'warn',
        );
      }
    }
  }

  // 3. Evaluate Coalition Factions (3+ hostile active minions against Commander)
  const hostile = active.filter(
    (m) => computeOpinion(m, state.commander, state).score <= COALITION_HOSTILE_THRESHOLD,
  );
  let formedCoalition: CoalitionFaction | null = null;
  let triggeredCoalition: CoalitionFaction | null = null;

  if (hostile.length >= COALITION_MIN_MEMBERS) {
    if (state.coalitions.length === 0) {
      const coalition: CoalitionFaction = {
        id: `coal_${state.turn}_${hostile.length}`,
        name: deriveCoalitionName(hostile),
        memberIds: hostile.map((m) => m.id),
        progress: 24,
        formedTurn: state.turn,
      };
      state.coalitions.push(coalition);
      formedCoalition = coalition;
      if (!silent) {
        const names = hostile.slice(0, 3).map((m) => m.name).join(', ');
        logChronicle(
          state,
          `⚑ FACTION FORMED! ${hostile.length} hostile minions (${names}${hostile.length > 3 ? ', and more' : ''}) united as "${coalition.name}" with a shared mutiny bar!`,
          'bad',
        );
      }
    } else {
      const primary = state.coalitions[0];
      primary.memberIds = hostile.map((m) => m.id);
      if (options.advanceCoalitions) {
        primary.progress = clamp(primary.progress + 14 + primary.memberIds.length * 4, 0, 100);
        if (primary.progress >= 100) {
          triggeredCoalition = { ...primary, memberIds: [...primary.memberIds] };
          state.authority = clamp(state.authority - 22, 0, 100);
          state.stress = clamp(state.stress + 18, 0, 100);
          addTempTrait(state.commander, 'boardwipe_paranoid', 3);
          state.coalitions.shift();
          logChronicle(
            state,
            `🔥 COALITION MUTINY! "${triggeredCoalition.name}" (${triggeredCoalition.memberIds.length} rebels) stormed the Throne Room together! (-22 Authority, +18 Stress, Boardwipe Paranoid)`,
            'bad',
          );
        }
      }
    }
  } else if (state.coalitions.length > 0) {
    const collapsed = state.coalitions.splice(0, state.coalitions.length);
    if (!silent) {
      for (const c of collapsed) {
        logChronicle(
          state,
          `🎉 Coalition "${c.name}" fractured and collapsed after losing quorum (< 3 hostile minions)!`,
          'good',
        );
      }
    }
  }

  return {
    formedRelations,
    dissolvedRelations,
    formedCoalition,
    triggeredCoalition,
  };
}

/**
 * Checks whether any event-featured minion whose opinion just dropped (or jumped)
 * triggers Alliance Defense or solidarity from an active Allied minion.
 */
export function applyAllianceDefenseReactions(
  state: GameState,
  beforeScores: Map<string, number>,
): string[] {
  ensureFactionState(state);
  const notes: string[] = [];
  const reactedAllies = new Set<string>();

  for (const [minionId, beforeScore] of beforeScores.entries()) {
    const target = state.minions.find((m) => m.id === minionId && !m.sideboarded);
    if (!target) continue;
    const afterScore = computeOpinion(target, state.commander, state).score;
    const delta = afterScore - beforeScore;
    if (delta > -8 && delta < 12) continue;

    const allies = getAlliesForEntity(state, target.id).filter(
      (a) => !beforeScores.has(a.id) && !reactedAllies.has(a.id),
    );
    const ally = allies[0];
    if (!ally) continue;
    reactedAllies.add(ally.id);

    const pKey = pairKeyOf(target.id, ally.id);
    if (delta <= -8) {
      addMemory(ally, `Defended my ally ${target.name}`, -10, 4);
      state.pairMods[pKey] = clamp((state.pairMods[pKey] ?? 0) + 6, -60, 60);
      const msg = `🤝 Alliance Defense: ${ally.name} jumped in to defend their ally ${target.name} (-10 Opinion)!`;
      logChronicle(state, msg, 'warn');
      notes.push(msg);
    } else if (delta >= 12) {
      addMemory(ally, `Cheered for my ally ${target.name}`, 6, 3);
      const msg = `🤝 Alliance Solidarity: ${ally.name} beamed seeing you treat their ally ${target.name} well (+6 Opinion)!`;
      logChronicle(state, msg, 'good');
      notes.push(msg);
    }
  }

  return notes;
}

/**
 * Commander AP action: Mediate a rivalry (or tense feud) between two active minions.
 * Costs 1 AP, cools pair hostility, dissolves an active Rivalry, relieves Stress, and builds goodwill.
 */
export function mediateRivalry(
  state: GameState,
  minionAId: string,
  minionBId: string,
): ActionResult | null {
  ensureFactionState(state);
  if (state.ap <= 0 || minionAId === minionBId) return null;
  const a = state.minions.find((m) => m.id === minionAId && !m.sideboarded);
  const b = state.minions.find((m) => m.id === minionBId && !m.sideboarded);
  if (!a || !b) return null;

  state.ap--;
  const key = pairKeyOf(a.id, b.id);
  const currentOp = computePairOpinion(a, b, state.pairMods);
  // Guarantee enough boost to push an active rivalry cleanly above the break threshold
  const neededBoost = currentOp <= RIVALRY_BREAK_THRESHOLD ? Math.max(35, RIVALRY_BREAK_THRESHOLD - currentOp + 12) : 25;
  state.pairMods[key] = clamp((state.pairMods[key] ?? 0) + neededBoost, -60, 60);

  const hadRivalry = state.relations.some((r) => r.id === key && r.kind === 'rivalry');
  state.relations = state.relations.filter((r) => !(r.id === key && r.kind === 'rivalry'));

  addMemory(a, `Mediated my feud with ${b.name}`, 10, 4);
  addMemory(b, `Mediated my feud with ${a.name}`, 10, 4);
  state.authority = clamp(state.authority + 4, 0, 100);
  state.stress = clamp(state.stress - 6, 0, 100);

  const msg = hadRivalry
    ? `🕊️ You sat ${a.name} and ${b.name} down over Command Tower tea and brokered peace! Their Rivalry dissolved (+10 Opinion each, +4 Authority, -6 Stress).`
    : `🕊️ You smoothed over courtyard tension between ${a.name} and ${b.name} (+10 Opinion each, +4 Authority, -6 Stress).`;
  logChronicle(state, msg, 'good');
  syncFactionsAndRelations(state, { silent: true });
  return { message: msg, tone: 'good' };
}

/**
 * Commander AP action: Stoke a rivalry between two active minions (classic CK3 divide-and-conquer!).
 * Costs 1 AP, deepens/ignites a Rivalry, boosts Commander Authority, and slows any active Coalition Faction mutiny bar.
 */
export function stokeRivalry(
  state: GameState,
  minionAId: string,
  minionBId: string,
): ActionResult | null {
  ensureFactionState(state);
  if (state.ap <= 0 || minionAId === minionBId) return null;
  const a = state.minions.find((m) => m.id === minionAId && !m.sideboarded);
  const b = state.minions.find((m) => m.id === minionBId && !m.sideboarded);
  if (!a || !b) return null;

  state.ap--;
  const key = pairKeyOf(a.id, b.id);
  const currentOp = computePairOpinion(a, b, state.pairMods);
  const drop = currentOp > RIVALRY_OPINION_THRESHOLD ? Math.max(35, currentOp - RIVALRY_OPINION_THRESHOLD + 8) : 25;
  state.pairMods[key] = clamp((state.pairMods[key] ?? 0) - drop, -60, 60);

  // Break any Alliance and ensure a Rivalry exists immediately
  state.relations = state.relations.filter((r) => r.id !== key);
  const sortedIds = [a.id, b.id].sort() as [string, string];
  state.relations.push({
    id: key,
    kind: 'rivalry',
    memberIds: sortedIds,
    formedTurn: state.turn,
    label: deriveRelationLabel(a, b, 'rivalry'),
  });

  state.authority = clamp(state.authority + 8, 0, 100);
  state.stress = clamp(state.stress + 6, 0, 100);

  let coalitionNote = '';
  if (state.coalitions.length > 0) {
    for (const c of state.coalitions) {
      c.progress = Math.max(0, c.progress - 20);
    }
    coalitionNote = ' Distracted by petty drama, the Coalition mutiny bar dropped by 20%!';
  }

  const msg = `🔥 Divide & Conquer! You planted a juicy rumor pitting ${a.name} against ${b.name}, igniting a fierce Rivalry (+8 Authority, +6 Stress).${coalitionNote}`;
  logChronicle(state, msg, 'warn');
  return { message: msg, tone: 'warn' };
}
