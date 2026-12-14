import { resolveCastleWing } from '../classifier.js';
import { TRAITS } from '../data/traits.js';
import { addMemory, addTempTrait } from '../mutations.js';
import { computeOpinion, getEffectiveStats } from '../opinion.js';
import { clamp } from '../utils.js';
import type {
  CastleFlagValue,
  CastleWing,
  CastleWingMeta,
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

export function pickMinionsForEvent(state: GameState, count = 2, preferHostile = false): Entity[] {
  const active = state.minions.filter((m) => !m.sideboarded);
  if (active.length === 0) return [];
  const sorted = [...active].sort((a, b) => {
    const oa = computeOpinion(a, state.commander, state).score;
    const ob = computeOpinion(b, state.commander, state).score;
    return preferHostile ? oa - ob : Math.random() - 0.5;
  });
  const picked: Entity[] = [];
  if (preferHostile && sorted.length > 0) {
    picked.push(sorted[0]);
    const rest = sorted.slice(1).sort(() => Math.random() - 0.5);
    while (picked.length < count && rest.length) {
      const next = rest.shift();
      if (next) picked.push(next);
    }
  } else {
    const shuffled = [...active].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }
  return picked;
}

export function resolveEventCast(ctx: EventBuildContext): {
  m1: Entity | undefined;
  m2: Entity | undefined;
  m1Name: string;
  m2Name: string;
} {
  let m1 = ctx.m1;
  let m2 = ctx.m2;
  if (!m1 && !m2) {
    const picked = pickMinionsForEvent(ctx.state, 2, Math.random() < 0.35);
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

export function injectCommanderBonusChoice(
  state: GameState,
  spell: SpellCard,
  choices: EventChoice[],
): EventChoice[] {
  const cmdr = state.commander;
  const cStats = getEffectiveStats(cmdr);
  if (hasTrait(cmdr, 'greedy') && choices.length < 4) {
    choices.push({
      special: 'Greedy Trait',
      label: `Sell tickets to watch ${spell.name} unfold`,
      sub: 'Peak hustle! Gain Drunk on Treasure (3t), +5 Authority, -10 Stress.',
      tags: ['greedy'],
      stressDelta: -10,
      run: () => {
        addTempTrait(cmdr, 'drunk_on_treasure', 3);
        state.authority = clamp(state.authority + 5, 0, 100);
        return `You set up a velvet rope and charge two Treasure tokens for front-row seats. Capitalism wins again.`;
      },
    });
  } else if (cStats.power.total >= 5 && choices.length < 4) {
    choices.push({
      special: `Power ${cStats.power.total}`,
      label: `Flex your ${cStats.power.total}/${cStats.toughness.total} frame until ${spell.name} resolves in your favor`,
      sub: 'Pure combat clout! +9 Authority, Bloodthirsty/Reckless minions cheer.',
      tags: ['bold'],
      stressDelta: stressDeltaFor(cmdr, ['bold']),
      run: () => {
        state.authority = clamp(state.authority + 9, 0, 100);
        state.minions
          .filter(
            (m) =>
              !m.sideboarded &&
              (m.permTraits.includes('bloodthirsty') || m.permTraits.includes('reckless')),
          )
          .forEach((m) => addMemory(m, 'Solved a spell by flexing!', 12, 4));
        return `The stack trembles under the sheer weight of your ${cStats.power.total}/${cStats.toughness.total} stat line and quietly resolves exactly the way you wanted.`;
      },
    });
  }
  return choices;
}
