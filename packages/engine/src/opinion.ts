import { getEntityProfile } from './creatureProfile.js';
import { STAT_DEFS, TRAITS } from './data/traits.js';
import { capitalize, clamp } from './utils.js';
import type {
  EffectiveStats,
  Entity,
  GameState,
  MoodLabel,
  OpinionBreakdownItem,
  OpinionResult,
} from './types.js';

export function getEffectiveStats(entity: Entity): EffectiveStats {
  let baseOverride: Partial<Record<'power' | 'toughness', number>> | null = null;
  let overrideLabel: string | null = null;
  for (const temp of entity.tempTraits) {
    const t = TRAITS[temp.id];
    if (t?.baseOverride) {
      baseOverride = t.baseOverride;
      overrideLabel = `${t.name} (${temp.turns}t)`;
    }
  }

  const out = {} as EffectiveStats;
  for (const s of STAT_DEFS) {
    const printed = entity.baseStats[s.key] ?? 2;
    const overriddenVal = baseOverride?.[s.key];
    const overridden = overriddenVal !== undefined;
    const base = overridden ? overriddenVal : printed;
    const printedText =
      s.key === 'power' ? (entity.printedPower ?? null) : (entity.printedToughness ?? null);

    let mod = 0;
    const sources: EffectiveStats[typeof s.key]['sources'] = [
      { label: 'Printed', delta: printed, kind: 'base' },
    ];
    if (overridden && overrideLabel) {
      sources.push({ label: `${overrideLabel} (Base P/T)`, delta: overriddenVal, kind: 'override' });
    }
    for (const tid of entity.permTraits) {
      const t = TRAITS[tid];
      const delta = t?.stats?.[s.key];
      if (delta) {
        mod += delta;
        sources.push({ label: t.name, delta, kind: 'mod' });
      }
    }
    for (const temp of entity.tempTraits) {
      const t = TRAITS[temp.id];
      const delta = t?.stats?.[s.key];
      if (delta) {
        mod += delta;
        sources.push({ label: `${t.name} (${temp.turns}t)`, delta, kind: 'mod' });
      }
    }
    out[s.key] = {
      printed,
      base,
      mod,
      total: Math.max(0, base + mod),
      overridden,
      printedText,
      sources,
    };
  }
  return out;
}

export function extractSubtypes(typeLine: string): string[] {
  const parts = (typeLine || '').split(/—|-/);
  if (parts.length < 2) return [];
  return parts[1]
    .trim()
    .split(/\s+/)
    .map((s) => s.toLowerCase())
    .filter((s) => s.length > 2);
}

const VOCATION_SUBTYPES = new Set([
  'warrior', 'wizard', 'rogue', 'knight', 'noble', 'shaman',
  'scout', 'soldier', 'druid', 'cleric', 'ally',
]);

export function computeOpinion(
  minion: Entity,
  commander: Entity,
  state?: Pick<GameState, 'authority'> | null,
): OpinionResult {
  const breakdown: OpinionBreakdownItem[] = [];
  let total = 0;
  const add = (label: string, delta: number, category: OpinionBreakdownItem['category'] = 'trait') => {
    if (!delta) return;
    total += delta;
    breakdown.push({ label, delta, category });
  };

  // 1. Tribal kinship
  const mSubs = extractSubtypes(minion.types);
  const cSubs = extractSubtypes(commander.types);
  const sharedTribes = mSubs.filter((t) => cSubs.includes(t) && !VOCATION_SUBTYPES.has(t));
  if (sharedTribes.length > 0) {
    add(`Fellow ${capitalize(sharedTribes[0])}`, 16, 'kinship');
  } else if (mSubs.some((t) => cSubs.includes(t))) {
    const sharedClass = mSubs.find((t) => cSubs.includes(t));
    if (sharedClass) add(`Shared vocation (${capitalize(sharedClass)})`, 8, 'kinship');
  }

  // 2. Mana Color Identity chemistry
  const mCols = minion.colors.filter((c) => c !== 'C');
  const cCols = commander.colors.filter((c) => c !== 'C');
  if (mCols.length > 0 && cCols.length > 0) {
    const shared = mCols.filter((c) => cCols.includes(c));
    if (shared.length === mCols.length) add('Mana identity harmony', 8, 'kinship');
    else if (shared.length === 0) add('Awkward off-color splash', -10, 'kinship');
  }

  // 3. Permanent Trait Chemistry (Minion's traits judging Commander's traits)
  for (const mtid of minion.permTraits) {
    const mt = TRAITS[mtid];
    if (!mt) continue;
    for (const ctid of commander.permTraits) {
      const ct = TRAITS[ctid];
      if (!ct) continue;
      if (mtid === ctid && mt.sameOpinion) {
        add(`Both ${mt.name}`, mt.sameOpinion, 'trait');
      } else {
        if (mt.likes && mt.likes[ctid]) {
          add(`${mt.name} admires your ${ct.name}`, mt.likes[ctid], 'trait');
        }
        if (mt.dislikes && mt.dislikes[ctid]) {
          add(`${mt.name} clashes with your ${ct.name}`, mt.dislikes[ctid], 'trait');
        }
      }
    }
  }

  // 4. Commander's General Opinion traits (permanent + temporary!)
  for (const ctid of commander.permTraits) {
    const ct = TRAITS[ctid];
    if (ct?.general) add(`Commander is ${ct.name}`, ct.general, 'commander');
  }
  for (const temp of commander.tempTraits) {
    const ct = TRAITS[temp.id];
    if (ct?.general) add(`Commander: ${ct.name} (${temp.turns}t)`, ct.general, 'temp');
  }

  // 5. Minion's own temporary mood modifiers
  for (const temp of minion.tempTraits) {
    if (temp.id === 'skullclamped') add('Forced to wear Skullclamp', -22, 'temp');
    if (temp.id === 'turned_into_elk') add('Blames you for being a 3/3 Elk', -16, 'temp');
    if (temp.id === 'overworked') add('Overworked carrying the mana base', -14, 'temp');
    if (temp.id === 'drunk_on_treasure') add('Drunk on Treasure (loves everyone)', 14, 'temp');
    if (temp.id === 'vibing') add('Unbothered & Vibing', 12, 'temp');
    if (temp.id === 'goaded') add('Goaded & irritated', -10, 'temp');
    if (temp.id === 'in_the_graveyard') {
      const mProf = getEntityProfile(minion);
      const likesCrypts =
        minion.permTraits.includes('undying') ||
        mProf.abilityTags.includes('death_trigger') ||
        mProf.abilityTags.includes('graveyard_recursion');
      add(
        likesCrypts
          ? 'Chilling in the Crypts (In the Graveyard)'
          : 'Sent to the Crypts (In the Graveyard)',
        likesCrypts ? -12 : -26,
        'temp',
      );
    }
  }

  // 6. Court Office role (reacts to MTG stats & abilities)
  if (minion.role) {
    const profile = getEntityProfile(minion);
    const effStats = getEffectiveStats(minion);
    const hasAb = (tag: (typeof profile.abilityTags)[number]) => profile.abilityTags.includes(tag);

    if (minion.role === 'lieutenant') {
      if (
        hasAb('lord_buffer') ||
        hasAb('vigilance') ||
        profile.statArchetype === 'colossus' ||
        effStats.power.total + effStats.toughness.total >= 8
      ) {
        add('Proud Right-Hand Lieutenant (born leader)', 28, 'role');
      } else if (profile.statArchetype === 'wall_defender' || effStats.power.total === 0) {
        add('Right-Hand Lieutenant (strictly administrative)', 20, 'role');
      } else {
        add('Appointed Right-Hand Lieutenant', 22, 'role');
      }
    } else if (minion.role === 'jester') {
      const hatesJester = minion.permTraits.some((t) =>
        ['arrogant', 'stoic', 'pious', 'ambitious'].includes(t),
      );
      if (hatesJester && !hasAb('flash') && !hasAb('token_maker')) {
        add('Humiliated as Court Jester', -24, 'role');
      } else if (hasAb('flash') || hasAb('token_maker') || minion.permTraits.includes('chaotic')) {
        add('Thriving as Court Jester', 20, 'role');
      } else if (hasAb('deathtouch') || hasAb('menace')) {
        add('Intimidating Court Jester (nervous applause)', 12, 'role');
      } else {
        add('Delighted as Court Jester', 15, 'role');
      }
    } else if (minion.role === 'clamp_volunteer') {
      if (
        hasAb('death_trigger') ||
        hasAb('graveyard_recursion') ||
        minion.permTraits.includes('undying')
      ) {
        add('Pragmatic Skullclamp Volunteer (loves value)', -8, 'role');
      } else if (hasAb('indestructible') || effStats.toughness.total >= 4) {
        add('Skullclamp Volunteer (wears it as a jaunty hat)', -14, 'role');
      } else if (effStats.toughness.total <= 1) {
        add('Terrified 1-Toughness Skullclamp Volunteer', -42, 'role');
      } else {
        add('Designated Skullclamp Volunteer', -32, 'role');
      }
    }
  }

  // 7. Memories from interactions & events
  for (const mem of minion.memories) {
    add(`${mem.label} (${mem.turns}t)`, mem.delta, 'memory');
  }

  // 8. Commander Authority passive respect/contempt
  if (state) {
    if (state.authority >= 85) add('Commands awe in the Command Zone', 8, 'authority');
    else if (state.authority <= 25) add('Weak grip on the Command Zone', -14, 'authority');
  }

  const score = clamp(total, -100, 100);
  return { score, raw: total, breakdown };
}

export function computePairOpinion(
  mA: Entity,
  mB: Entity,
  pairMods?: Record<string, number> | null,
): number {
  let score = 0;
  const mSubsA = extractSubtypes(mA.types);
  const mSubsB = extractSubtypes(mB.types);
  if (mSubsA.some((t) => mSubsB.includes(t))) score += 14;
  for (const tidA of mA.permTraits) {
    const tA = TRAITS[tidA];
    if (!tA) continue;
    for (const tidB of mB.permTraits) {
      if (tidA === tidB && tA.sameOpinion) score += tA.sameOpinion;
      if (tA.likes?.[tidB]) score += tA.likes[tidB];
      if (tA.dislikes?.[tidB]) score += tA.dislikes[tidB];
    }
  }
  const pairKey = [mA.id, mB.id].sort().join('::');
  if (pairMods?.[pairKey]) score += pairMods[pairKey];
  return clamp(score, -100, 100);
}

export function opinionMoodLabel(score: number): MoodLabel {
  if (score >= 70) return { label: 'Devoted Fanatic', color: 'var(--success)' };
  if (score >= 35) return { label: 'Loyal Ally', color: 'var(--success)' };
  if (score >= 10) return { label: 'Cordial', color: 'var(--chart-2)' };
  if (score > -15) return { label: 'Ambivalent', color: 'var(--muted-foreground)' };
  if (score > -45) return { label: 'Grumbling', color: 'var(--warning)' };
  if (score > -75) return { label: 'Furious Rival', color: 'var(--error)' };
  return { label: 'Plotting Mutiny', color: 'var(--error)' };
}
