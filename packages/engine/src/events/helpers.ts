import { resolveCastleWing } from '../classifier.js';
import { getEntityProfile } from '../creatureProfile.js';
import { TRAITS } from '../data/traits.js';
import { computeOpinion, computePairOpinion } from '../opinion.js';
import type {
  CastleFlagValue,
  CastleWing,
  CastleWingMeta,
  CreatureAbilityTag,
  CreatureStatArchetype,
  Entity,
  EventBuildContext,
  EventChoice,
  EventFeaturedCard,
  GameState,
  PendingFollowUp,
  SpellCard,
} from '../types.js';

export const CASTLE_WINGS: Record<CastleWing, CastleWingMeta> = {
  throne_room: {
    id: 'throne_room',
    label: 'Throne Room',
    shortLabel: 'Throne Room',
    icon: '👑',
    loreRole: 'Command Zone — Sovereign seat of Authority & Stress',
  },
  great_hall: {
    id: 'great_hall',
    label: 'The Great Hall',
    shortLabel: 'Great Hall',
    icon: '⚔️',
    loreRole: 'Living quarters of your Creature minions and court intrigue',
  },
  library: {
    id: 'library',
    label: 'The Grand Library',
    shortLabel: 'Grand Library',
    icon: '📜',
    loreRole: 'Instants & Sorceries shelved as arcane scrolls and rituals',
  },
  treasury: {
    id: 'treasury',
    label: 'The Treasury',
    shortLabel: 'Treasury',
    icon: '💰',
    loreRole: 'Artifacts, mana rocks, and relics hoarded in the vault',
  },
  armory: {
    id: 'armory',
    label: 'The Armory',
    shortLabel: 'Armory',
    icon: '🛡️',
    loreRole: 'Equipment racked and maintained until issued (or stolen)',
  },
  stables: {
    id: 'stables',
    label: 'The Stables',
    shortLabel: 'Stables',
    icon: '🐎',
    loreRole: 'Vehicles parked in the outer yard waiting to be crewed',
  },
  sanctum: {
    id: 'sanctum',
    label: 'Edicts & Tapestries',
    shortLabel: 'Sanctum',
    icon: '✨',
    loreRole: 'Enchantments woven into castle laws, wards, and walls',
  },
  grounds: {
    id: 'grounds',
    label: 'Castle Grounds',
    shortLabel: 'Castle Grounds',
    icon: '🏰',
    loreRole: 'Surrounding realm, mana veins, and notable estate landmarks',
  },
  guest_wing: {
    id: 'guest_wing',
    label: 'The Guest Wing',
    shortLabel: 'Guest Wing',
    icon: '🌟',
    loreRole: 'Visiting Planeswalker dignitaries and Multiverse VIPs',
  },
  maybe_castle: {
    id: 'maybe_castle',
    label: 'The Maybe Castle',
    shortLabel: 'Maybe Castle',
    icon: '🏡',
    loreRole: 'Neighboring annex where prospective cards audition for the 99',
  },
  dungeons: {
    id: 'dungeons',
    label: 'The Dungeons',
    shortLabel: 'Dungeons',
    icon: '⛓️',
    loreRole: 'Time-out barracks where benched minions cool off',
  },
  crypts: {
    id: 'crypts',
    label: 'The Crypts',
    shortLabel: 'Crypts',
    icon: '🪦',
    loreRole: 'Catacombs where fallen creatures rest until reanimation',
  },
};

export interface MinionPickCriteria {
  preferAbilities?: CreatureAbilityTag[];
  preferArchetypes?: CreatureStatArchetype[];
}

function matchesMinionCriteria(entity: Entity, criteria?: MinionPickCriteria): boolean {
  if (!criteria) return false;
  const profile = getEntityProfile(entity);
  if (
    criteria.preferAbilities?.length &&
    criteria.preferAbilities.some((tag) => profile.abilityTags.includes(tag))
  ) {
    return true;
  }
  if (
    criteria.preferArchetypes?.length &&
    criteria.preferArchetypes.includes(profile.statArchetype)
  ) {
    return true;
  }
  return false;
}

export function pickMinionsForEvent(
  state: GameState,
  count = 2,
  preferHostile = false,
  criteria?: MinionPickCriteria,
): Entity[] {
  const active = state.minions.filter((m) => !m.sideboarded);
  if (active.length === 0) return [];

  const matched = criteria ? active.filter((m) => matchesMinionCriteria(m, criteria)) : [];
  const unmatched = criteria ? active.filter((m) => !matchesMinionCriteria(m, criteria)) : active;

  const sortPool = (pool: Entity[]) =>
    [...pool].sort((a, b) => {
      if (preferHostile) {
        const oa = computeOpinion(a, state.commander, state).score;
        const ob = computeOpinion(b, state.commander, state).score;
        return oa - ob;
      }
      return Math.random() - 0.5;
    });

  const ordered = [...sortPool(matched), ...sortPool(unmatched)];
  return ordered.slice(0, Math.min(count, ordered.length));
}

export function resolveEventCast(
  ctx: EventBuildContext,
  criteria?: MinionPickCriteria,
): {
  m1: Entity | undefined;
  m2: Entity | undefined;
  m1Name: string;
  m2Name: string;
} {
  let m1 = ctx.m1;
  let m2 = ctx.m2;
  if (!m1 && !m2) {
    const picked = pickMinionsForEvent(ctx.state, 2, Math.random() < 0.35, criteria);
    m1 = picked[0];
    m2 = picked[1];
  } else if (!m2) {
    const alt = ctx.state.minions.find((m) => !m.sideboarded && m.id !== m1?.id);
    m2 = alt;
  }
  return {
    m1,
    m2,
    m1Name: m1 ? m1.name : 'a wandering 1/1 Token',
    m2Name: m2 ? m2.name : 'an unnamed Creature from the 99',
  };
}

export function hasTrait(entity: Entity, traitId: string): boolean {
  return entity.permTraits.includes(traitId) || entity.tempTraits.some((x) => x.id === traitId);
}

export function stressDeltaFor(cmdr: Entity, tags: string[] = []): number {
  let delta = 0;
  for (const tid of cmdr.permTraits) {
    const t = TRAITS[tid];
    if (!t) continue;
    if (t.stressFit?.some((tag) => tags.includes(tag))) delta -= 12;
    if (t.stressClash?.some((tag) => tags.includes(tag))) delta += 16;
  }
  return delta;
}

export function getSpellWing(spell: SpellCard): CastleWing {
  return spell.wing ?? resolveCastleWing(spell.cat, spell.types, { name: spell.name });
}

export function makeFeaturedCardFromSpell(spell: SpellCard): EventFeaturedCard {
  return {
    name: spell.name,
    cat: spell.cat,
    colors: [...spell.colors],
    types: spell.types,
    artUrl: spell.artUrl,
    imageUrl: spell.imageUrl ?? null,
    manaCost: spell.manaCost ?? null,
  };
}

export function makeFeaturedCardFromEntity(entity: Entity): EventFeaturedCard {
  return {
    name: entity.name,
    cat: 'creature',
    colors: [...entity.colors],
    types: entity.types,
    artUrl: entity.artUrl,
    imageUrl: entity.imageUrl ?? null,
    manaCost: entity.manaCost ?? null,
  };
}

export function setCastleFlag(state: GameState, key: string, value: CastleFlagValue): void {
  state.castleFlags[key] = value;
}

export function getCastleFlag(state: GameState, key: string): CastleFlagValue | undefined {
  return state.castleFlags[key];
}

export function assignItemCustody(state: GameState, itemName: string, holderId: string): void {
  const cleanKey = itemName.trim().toLowerCase();
  if (!cleanKey) return;
  state.itemCustody[cleanKey] = holderId;
}

export function getItemCustodyHolder(state: GameState, itemName: string): Entity | null {
  const holderId = state.itemCustody[itemName.trim().toLowerCase()];
  if (!holderId) return null;
  if (state.commander.id === holderId) return state.commander;
  return state.minions.find((m) => m.id === holderId && !m.sideboarded) ?? null;
}

export function queueFollowUp(
  state: GameState,
  input: Omit<PendingFollowUp, 'id'> & { id?: string },
): PendingFollowUp {
  const entry: PendingFollowUp = {
    id: input.id ?? `fu_${input.eventId}_${input.dueTurn}_${state.pendingFollowUps.length}`,
    eventId: input.eventId,
    dueTurn: Math.max(state.turn + 1, Math.floor(input.dueTurn)),
    spellId: input.spellId,
    m1Id: input.m1Id,
    m2Id: input.m2Id,
    payload: input.payload ? { ...input.payload } : undefined,
  };
  const exists = state.pendingFollowUps.some(
    (f) => f.eventId === entry.eventId && f.dueTurn === entry.dueTurn,
  );
  if (!exists) {
    state.pendingFollowUps.push(entry);
  }
  return entry;
}

export interface ResolvedChainActors {
  m1: Entity | undefined;
  m2: Entity | undefined;
  m1Name: string;
  m2Name: string;
  m1Replaced: boolean;
  m2Replaced: boolean;
  originalM1Name: string | null;
  originalM2Name: string | null;
  m1AbsenceNote: string;
  m2AbsenceNote: string;
}

/**
 * Resolves actors for multi-turn follow-up events, degrading gracefully if a
 * previously cast minion was benched into the Dungeons (sideboarded) or removed.
 */
export function resolveChainActors(ctx: EventBuildContext): ResolvedChainActors {
  const { state, followUp } = ctx;
  const active = state.minions.filter((m) => !m.sideboarded);

  const resolveSlot = (
    explicitEntity: Entity | undefined,
    savedId: string | undefined,
    payloadNameKey: string,
    excludeId?: string,
  ): {
    entity: Entity | undefined;
    replaced: boolean;
    originalName: string | null;
    absenceNote: string;
  } => {
    if (explicitEntity && !explicitEntity.sideboarded && explicitEntity.id !== excludeId) {
      return {
        entity: explicitEntity,
        replaced: false,
        originalName: explicitEntity.name,
        absenceNote: '',
      };
    }

    if (savedId) {
      const found = state.minions.find((m) => m.id === savedId);
      if (found && !found.sideboarded && found.id !== excludeId) {
        return {
          entity: found,
          replaced: false,
          originalName: found.name,
          absenceNote: '',
        };
      }
      const fallback = active.find((m) => m.id !== excludeId);
      const rawPayloadName = followUp?.payload?.[payloadNameKey];
      const originalName =
        found?.name ?? (typeof rawPayloadName === 'string' && rawPayloadName ? rawPayloadName : null);
      const absenceNote = found?.sideboarded
        ? ` (stepping in while ${found.name} cools off in the Dungeons)`
        : originalName
          ? ` (filling in after ${originalName} vanished from the Court)`
          : '';
      return {
        entity: fallback,
        replaced: true,
        originalName,
        absenceNote,
      };
    }

    const fallback = active.find((m) => m.id !== excludeId);
    return {
      entity: fallback,
      replaced: false,
      originalName: fallback?.name ?? null,
      absenceNote: '',
    };
  };

  const slot1 = resolveSlot(ctx.m1, followUp?.m1Id, 'originalM1Name');
  const slot2 = resolveSlot(ctx.m2, followUp?.m2Id, 'originalM2Name', slot1.entity?.id);

  return {
    m1: slot1.entity,
    m2: slot2.entity,
    m1Name: slot1.entity ? slot1.entity.name : 'a wandering 1/1 Token',
    m2Name: slot2.entity ? slot2.entity.name : 'an unnamed Creature from the 99',
    m1Replaced: slot1.replaced,
    m2Replaced: slot2.replaced,
    originalM1Name: slot1.originalName,
    originalM2Name: slot2.originalName,
    m1AbsenceNote: slot1.absenceNote,
    m2AbsenceNote: slot2.absenceNote,
  };
}

export function getFallbackSpellCard(state: GameState, wing: CastleWing = 'great_hall'): SpellCard {
  return (
    state.spells[0] ?? {
      id: `sp_court_${wing}`,
      name: state.commander.name,
      cat: 'creature',
      colors: [...state.commander.colors],
      types: state.commander.types,
      artUrl: state.commander.artUrl,
      imageUrl: state.commander.imageUrl,
      manaCost: state.commander.manaCost,
      timesCast: 0,
      wing,
      functionTags: [],
    }
  );
}

export function findTraitPair(
  state: GameState,
  traitA: string,
  traitB: string,
): [Entity, Entity] | null {
  const active = state.minions.filter((m) => !m.sideboarded);
  for (const a of active) {
    if (!hasTrait(a, traitA)) continue;
    for (const b of active) {
      if (b.id === a.id) continue;
      if (hasTrait(b, traitB)) return [a, b];
    }
  }
  return null;
}

export function findPairByOpinion(
  state: GameState,
  mode: 'rival' | 'ally',
  threshold: number,
): { a: Entity; b: Entity; score: number } | null {
  const active = state.minions.filter((m) => !m.sideboarded);
  let best: { a: Entity; b: Entity; score: number } | null = null;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const score = computePairOpinion(a, b, state.pairMods);
      if (mode === 'rival' && score <= threshold) {
        if (!best || score < best.score) best = { a, b, score };
      } else if (mode === 'ally' && score >= threshold) {
        if (!best || score > best.score) best = { a, b, score };
      }
    }
  }
  return best;
}

export function getActiveCastlePolicyNote(state: GameState): string {
  const notes: string[] = [];
  if (state.castleFlags?.quiet_hours_enforced) notes.push('Quiet Hours');
  if (state.castleFlags?.taco_tuesday_declared) notes.push('Tax-Free Taco Tuesday');
  if (state.castleFlags?.armory_rationed) notes.push('Armory Rationing');
  if (state.castleFlags?.library_lockdown) notes.push('Grand Library Lockdown');
  if (state.castleFlags?.rooftop_hot_tub) notes.push('the Rooftop Mana Hot Tub');
  if (state.castleFlags?.clamp_union_charter) notes.push('the Minion Safety Charter');
  if (notes.length === 0) return '';
  return ` (still buzzing after your decree on ${notes.slice(0, 2).join(' and ')})`;
}
