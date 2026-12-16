import { deriveCardFunctionTags, resolveCastleWing } from './classifier.js';
import { TRAITS } from './data/traits.js';
import { buildSpellEvent } from './events/index.js';
import { computeOpinion, getEffectiveStats } from './opinion.js';
import { deriveCardThemeTags } from './themes.js';
import { clamp, fmtSigned } from './utils.js';
import type {
  CastleFlagValue,
  ChronicleEntry,
  ChronicleTone,
  CoalitionFaction,
  Entity,
  GameState,
  ManaColor,
  MinionRelation,
  PendingFollowUp,
  Plot,
  SpellCard,
} from './types.js';

export const CAMPAIGN_SAVE_VERSION = 1;

export interface SerializedCampaignState {
  version: number;
  savedAt: string;
  presetKey: string | null;
  deckName: string;
  turn: number;
  authority: number;
  stress: number;
  ap: number;
  maxAp: number;
  commander: Entity;
  minions: Entity[];
  spells: SpellCard[];
  currentEventSpellId: string | null;
  eventResolved: boolean;
  eventOutcomeText: string;
  plots: Plot[];
  relations?: MinionRelation[];
  coalitions?: CoalitionFaction[];
  pairMods: Record<string, number>;
  chronicle: ChronicleEntry[];
  milestoneShown: string | null;
  eventHistory?: Record<string, number>;
  castleFlags?: Record<string, CastleFlagValue>;
  itemCustody?: Record<string, string>;
  pendingFollowUps?: PendingFollowUp[];
}

export interface DeserializedCampaign {
  state: GameState;
  savedAt: string | null;
  presetKey: string | null;
}

export interface ChronicleMarkdownOptions {
  maxEntries?: number;
  shareUrl?: string | null;
}

export interface SharedChronicleData {
  id?: string;
  deckName: string;
  commanderName: string;
  turns: number;
  entries: ChronicleEntry[];
  createdAt?: string;
}

function cloneEntity(ent: Entity): Entity {
  return {
    id: String(ent.id),
    name: String(ent.name),
    types: String(ent.types || 'Creature'),
    colors: Array.isArray(ent.colors) && ent.colors.length > 0 ? [...ent.colors] : ['C'],
    artUrl: ent.artUrl ?? null,
    imageUrl: ent.imageUrl ?? null,
    manaCost: ent.manaCost ?? null,
    cmc: typeof ent.cmc === 'number' && Number.isFinite(ent.cmc) ? ent.cmc : null,
    oracleText: typeof ent.oracleText === 'string' ? ent.oracleText : null,
    flavorText: typeof ent.flavorText === 'string' ? ent.flavorText : null,
    keywords: Array.isArray(ent.keywords) ? ent.keywords.filter((k) => typeof k === 'string') : undefined,
    abilityTags: Array.isArray(ent.abilityTags) ? [...ent.abilityTags] : undefined,
    statArchetype: ent.statArchetype ?? null,
    baseStats: {
      power: typeof ent.baseStats?.power === 'number' ? ent.baseStats.power : 2,
      toughness: typeof ent.baseStats?.toughness === 'number' ? ent.baseStats.toughness : 2,
    },
    printedPower: ent.printedPower ?? null,
    printedToughness: ent.printedToughness ?? null,
    permTraits: Array.isArray(ent.permTraits) ? ent.permTraits.filter((t) => typeof t === 'string') : [],
    tempTraits: Array.isArray(ent.tempTraits)
      ? ent.tempTraits
          .filter((t) => t && typeof t.id === 'string' && typeof t.turns === 'number')
          .map((t) => ({ id: t.id, turns: t.turns }))
      : [],
    memories: Array.isArray(ent.memories)
      ? ent.memories
          .filter(
            (m) =>
              m &&
              typeof m.label === 'string' &&
              typeof m.delta === 'number' &&
              typeof m.turns === 'number',
          )
          .map((m) => ({ label: m.label, delta: m.delta, turns: m.turns }))
      : [],
    role: ent.role ?? null,
    sideboarded: Boolean(ent.sideboarded),
    interactedThisTurn: Boolean(ent.interactedThisTurn),
    set: typeof ent.set === 'string' ? ent.set : null,
    setName: typeof ent.setName === 'string' ? ent.setName : null,
    collectorNumber: typeof ent.collectorNumber === 'string' ? ent.collectorNumber : null,
    scryfallId: typeof ent.scryfallId === 'string' ? ent.scryfallId : null,
    artist: typeof ent.artist === 'string' ? ent.artist : null,
  };
}

function cloneSpell(spell: SpellCard): SpellCard {
  const cat = spell.cat || 'sorcery';
  const types = String(spell.types || 'Spell');
  const name = String(spell.name);
  const colors: ManaColor[] =
    Array.isArray(spell.colors) && spell.colors.length > 0 ? [...spell.colors] : ['C'];
  const oracleText = typeof spell.oracleText === 'string' ? spell.oracleText : null;
  const flavorText = typeof spell.flavorText === 'string' ? spell.flavorText : null;
  const keywords = Array.isArray(spell.keywords)
    ? spell.keywords.filter((k) => typeof k === 'string')
    : undefined;
  return {
    id: String(spell.id),
    name,
    cat,
    colors,
    types,
    artUrl: spell.artUrl ?? null,
    imageUrl: spell.imageUrl ?? null,
    manaCost: spell.manaCost ?? null,
    cmc: typeof spell.cmc === 'number' && Number.isFinite(spell.cmc) ? spell.cmc : null,
    oracleText,
    flavorText,
    keywords,
    timesCast: typeof spell.timesCast === 'number' && Number.isFinite(spell.timesCast) ? spell.timesCast : 0,
    wing: spell.wing ?? resolveCastleWing(cat, types, { name }),
    functionTags: Array.isArray(spell.functionTags)
      ? [...spell.functionTags]
      : deriveCardFunctionTags(name, cat, types, oracleText || ''),
    themeTags: Array.isArray(spell.themeTags)
      ? [...spell.themeTags]
      : deriveCardThemeTags({ name, cat, types, oracleText, flavorText, keywords, colors }),
    set: typeof spell.set === 'string' ? spell.set : null,
    setName: typeof spell.setName === 'string' ? spell.setName : null,
    collectorNumber: typeof spell.collectorNumber === 'string' ? spell.collectorNumber : null,
    scryfallId: typeof spell.scryfallId === 'string' ? spell.scryfallId : null,
    artist: typeof spell.artist === 'string' ? spell.artist : null,
  };
}

export function serializeGameState(
  state: GameState,
  options: { presetKey?: string | null; savedAt?: string } = {},
): SerializedCampaignState {
  return {
    version: CAMPAIGN_SAVE_VERSION,
    savedAt: options.savedAt ?? new Date().toISOString(),
    presetKey: options.presetKey ?? null,
    deckName: state.deckName,
    turn: state.turn,
    authority: state.authority,
    stress: state.stress,
    ap: state.ap,
    maxAp: state.maxAp,
    commander: cloneEntity(state.commander),
    minions: state.minions.map(cloneEntity),
    spells: state.spells.map(cloneSpell),
    currentEventSpellId: state.currentEvent?.spell?.id ?? null,
    eventResolved: state.eventResolved,
    eventOutcomeText: state.eventOutcomeText,
    plots: state.plots.map((p) => ({
      id: p.id,
      leaderId: p.leaderId,
      title: p.title,
      progress: p.progress,
    })),
    relations: (state.relations ?? []).map((r) => ({
      id: r.id,
      kind: r.kind,
      memberIds: [r.memberIds[0], r.memberIds[1]],
      formedTurn: r.formedTurn,
      label: r.label,
    })),
    coalitions: (state.coalitions ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      memberIds: [...c.memberIds],
      progress: c.progress,
      formedTurn: c.formedTurn,
    })),
    pairMods: { ...state.pairMods },
    chronicle: state.chronicle.map((c) => ({
      turn: c.turn,
      text: c.text,
      tone: c.tone,
    })),
    milestoneShown: state.milestoneShown,
    eventHistory: { ...(state.eventHistory ?? {}) },
    castleFlags: { ...(state.castleFlags ?? {}) },
    itemCustody: { ...(state.itemCustody ?? {}) },
    pendingFollowUps: (state.pendingFollowUps ?? []).map((f) => ({
      id: f.id,
      eventId: f.eventId,
      dueTurn: f.dueTurn,
      spellId: f.spellId,
      m1Id: f.m1Id,
      m2Id: f.m2Id,
      payload: f.payload ? { ...f.payload } : undefined,
    })),
  };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEntityLike(value: unknown): value is Entity {
  if (!isObjectRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.length > 0
  );
}

function isValidTone(value: unknown): value is ChronicleTone {
  return value === 'neutral' || value === 'good' || value === 'warn' || value === 'bad';
}

export function deserializeGameState(raw: unknown): DeserializedCampaign | null {
  if (!isObjectRecord(raw)) return null;
  if (typeof raw.deckName !== 'string' || !raw.deckName.trim()) return null;
  if (typeof raw.turn !== 'number' || !Number.isFinite(raw.turn) || raw.turn < 1) return null;
  if (!isValidEntityLike(raw.commander)) return null;
  if (!Array.isArray(raw.minions) || !Array.isArray(raw.spells)) return null;

  const minions = raw.minions.filter(isValidEntityLike).map(cloneEntity);
  const spells = raw.spells
    .filter((s): s is SpellCard => isObjectRecord(s) && typeof s.id === 'string' && typeof s.name === 'string')
    .map(cloneSpell);

  const plots: Plot[] = Array.isArray(raw.plots)
    ? raw.plots
        .filter(
          (p): p is Plot =>
            isObjectRecord(p) &&
            typeof p.id === 'string' &&
            typeof p.leaderId === 'string' &&
            typeof p.title === 'string' &&
            typeof p.progress === 'number',
        )
        .map((p) => ({ id: p.id, leaderId: p.leaderId, title: p.title, progress: p.progress }))
    : [];

  const pairMods: Record<string, number> = {};
  if (isObjectRecord(raw.pairMods)) {
    for (const [key, val] of Object.entries(raw.pairMods)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        pairMods[key] = val;
      }
    }
  }

  const eventHistory: Record<string, number> = {};
  if (isObjectRecord(raw.eventHistory)) {
    for (const [key, val] of Object.entries(raw.eventHistory)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        eventHistory[key] = val;
      }
    }
  }

  const castleFlags: Record<string, CastleFlagValue> = {};
  if (isObjectRecord(raw.castleFlags)) {
    for (const [key, val] of Object.entries(raw.castleFlags)) {
      if (typeof val === 'boolean' || typeof val === 'string' || (typeof val === 'number' && Number.isFinite(val))) {
        castleFlags[key] = val;
      }
    }
  }

  const itemCustody: Record<string, string> = {};
  if (isObjectRecord(raw.itemCustody)) {
    for (const [key, val] of Object.entries(raw.itemCustody)) {
      if (typeof val === 'string' && val.trim()) {
        itemCustody[key] = val;
      }
    }
  }

  const pendingFollowUps: PendingFollowUp[] = Array.isArray(raw.pendingFollowUps)
    ? raw.pendingFollowUps
        .filter(
          (f): f is PendingFollowUp =>
            isObjectRecord(f) &&
            typeof f.id === 'string' &&
            typeof f.eventId === 'string' &&
            typeof f.dueTurn === 'number' &&
            Number.isFinite(f.dueTurn),
        )
        .map((f) => ({
          id: f.id,
          eventId: f.eventId,
          dueTurn: Math.floor(f.dueTurn),
          spellId: typeof f.spellId === 'string' ? f.spellId : undefined,
          m1Id: typeof f.m1Id === 'string' ? f.m1Id : undefined,
          m2Id: typeof f.m2Id === 'string' ? f.m2Id : undefined,
          payload: isObjectRecord(f.payload)
            ? Object.fromEntries(
                Object.entries(f.payload).filter(
                  ([, v]) => typeof v === 'boolean' || typeof v === 'string' || typeof v === 'number',
                ),
              ) as Record<string, CastleFlagValue>
            : undefined,
        }))
    : [];

  const chronicle: ChronicleEntry[] = Array.isArray(raw.chronicle)
    ? raw.chronicle
        .filter(
          (c): c is ChronicleEntry =>
            isObjectRecord(c) &&
            typeof c.turn === 'number' &&
            typeof c.text === 'string' &&
            isValidTone(c.tone),
        )
        .map((c) => ({ turn: c.turn, text: c.text, tone: c.tone }))
    : [];

  const maxAp = typeof raw.maxAp === 'number' && Number.isFinite(raw.maxAp) && raw.maxAp >= 1 ? raw.maxAp : 2;
  const ap = typeof raw.ap === 'number' && Number.isFinite(raw.ap) ? clamp(raw.ap, 0, maxAp) : maxAp;

  const relations: MinionRelation[] = Array.isArray(raw.relations)
    ? raw.relations
        .filter(
          (r): r is MinionRelation =>
            isObjectRecord(r) &&
            typeof r.id === 'string' &&
            (r.kind === 'alliance' || r.kind === 'rivalry') &&
            Array.isArray(r.memberIds) &&
            r.memberIds.length === 2 &&
            typeof r.memberIds[0] === 'string' &&
            typeof r.memberIds[1] === 'string' &&
            typeof r.formedTurn === 'number',
        )
        .map((r) => ({
          id: r.id,
          kind: r.kind,
          memberIds: [r.memberIds[0], r.memberIds[1]] as [string, string],
          formedTurn: Math.floor(r.formedTurn),
          label: typeof r.label === 'string' ? r.label : undefined,
        }))
    : [];

  const coalitions: CoalitionFaction[] = Array.isArray(raw.coalitions)
    ? raw.coalitions
        .filter(
          (c): c is CoalitionFaction =>
            isObjectRecord(c) &&
            typeof c.id === 'string' &&
            typeof c.name === 'string' &&
            Array.isArray(c.memberIds) &&
            typeof c.progress === 'number' &&
            typeof c.formedTurn === 'number',
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          memberIds: c.memberIds.filter((id): id is string => typeof id === 'string'),
          progress: clamp(c.progress, 0, 100),
          formedTurn: Math.floor(c.formedTurn),
        }))
    : [];

  const state: GameState = {
    deckName: raw.deckName,
    turn: Math.floor(raw.turn),
    authority:
      typeof raw.authority === 'number' && Number.isFinite(raw.authority)
        ? clamp(raw.authority, 0, 100)
        : 72,
    stress:
      typeof raw.stress === 'number' && Number.isFinite(raw.stress)
        ? clamp(raw.stress, 0, 100)
        : 10,
    ap,
    maxAp,
    commander: cloneEntity(raw.commander),
    minions,
    spells,
    currentEvent: null,
    eventResolved: Boolean(raw.eventResolved),
    eventOutcomeText: typeof raw.eventOutcomeText === 'string' ? raw.eventOutcomeText : '',
    plots,
    relations,
    coalitions,
    pairMods,
    chronicle,
    milestoneShown: typeof raw.milestoneShown === 'string' ? raw.milestoneShown : null,
    eventHistory,
    castleFlags,
    itemCustody,
    pendingFollowUps,
  };

  const spellId =
    typeof raw.currentEventSpellId === 'string' ? raw.currentEventSpellId : null;
  const eventSpell =
    (spellId ? state.spells.find((s) => s.id === spellId) : null) ?? state.spells[0] ?? null;

  if (eventSpell) {
    state.currentEvent = buildSpellEvent(state, eventSpell);
  }

  return {
    state,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : null,
    presetKey: typeof raw.presetKey === 'string' ? raw.presetKey : null,
  };
}

function toneMarker(tone: ChronicleTone): string {
  if (tone === 'good') return '🟢';
  if (tone === 'warn') return '🟡';
  if (tone === 'bad') return '🔴';
  return '⚪';
}

export function formatChronicleMarkdown(
  state: GameState,
  options: ChronicleMarkdownOptions = {},
): string {
  const maxEntries = options.maxEntries ?? 25;
  const cmdr = state.commander;
  const cmdrStats = getEffectiveStats(cmdr);
  const activeMinions = state.minions.filter((m) => !m.sideboarded);
  const scored = activeMinions
    .map((m) => ({ minion: m, score: computeOpinion(m, cmdr, state).score }))
    .sort((a, b) => b.score - a.score);

  const avgOpinion = scored.length
    ? Math.round(scored.reduce((sum, item) => sum + item.score, 0) / scored.length)
    : 0;

  const permTraitNames = cmdr.permTraits
    .map((tid) => TRAITS[tid]?.name || tid)
    .join(', ');

  const lines: string[] = [
    `## 👑 Commander's Court — ${cmdr.name}`,
    `**Deck:** ${state.deckName} · **Turn ${state.turn}**`,
    `**Stats:** ${cmdrStats.power.total}/${cmdrStats.toughness.total} · **Authority:** ${state.authority}/100 · **Stress:** ${state.stress}/100 · **Deck Mood:** ${fmtSigned(avgOpinion)} (${activeMinions.length} active minions)`,
  ];

  if (permTraitNames) {
    lines.push(`**Commander Traits:** ${permTraitNames}`);
  }

  if (scored.length > 0) {
    const favorite = scored[0];
    const nemesis = scored[scored.length - 1];
    const courtBits: string[] = [
      `Most Devoted: **${favorite.minion.name}** (${fmtSigned(favorite.score)})`,
    ];
    if (nemesis && nemesis.minion.id !== favorite.minion.id) {
      courtBits.push(`Biggest Critic: **${nemesis.minion.name}** (${fmtSigned(nemesis.score)})`);
    }
    lines.push(`**Court Pulse:** ${courtBits.join(' · ')}`);
  }

  const officeLabels: Array<[Entity['role'], string]> = [
    ['lieutenant', '★ Lieutenant'],
    ['jester', '🎭 Court Jester'],
    ['clamp_volunteer', '🪖 Skullclamp Volunteer'],
  ];
  const heldOffices = officeLabels
    .map(([roleKey, label]) => {
      const holder = activeMinions.find((m) => m.role === roleKey);
      return holder ? `${label}: **${holder.name}**` : null;
    })
    .filter((x): x is string => Boolean(x));

  if (heldOffices.length > 0) {
    lines.push(`**Court Offices:** ${heldOffices.join(' · ')}`);
  }

  if (state.plots.length > 0) {
    const plotList = state.plots
      .map((p) => {
        const leader = state.minions.find((m) => m.id === p.leaderId);
        return `"${p.title}" (${Math.min(99, p.progress)}%${leader ? `, led by ${leader.name}` : ''})`;
      })
      .join('; ');
    lines.push(`**Active Plots:** ${plotList}`);
  }

  lines.push('', '### 📜 Chronicle Recap');

  if (state.chronicle.length === 0) {
    lines.push('_No Chronicle entries recorded yet._');
  } else {
    // Chronicle is stored newest-first; take the most recent `maxEntries` and render chronologically
    const recent = state.chronicle.slice(0, maxEntries).reverse();
    if (state.chronicle.length > maxEntries) {
      lines.push(`_Showing the latest ${maxEntries} of ${state.chronicle.length} events:_`);
    }
    for (const entry of recent) {
      lines.push(`- ${toneMarker(entry.tone)} **T${entry.turn}:** ${entry.text}`);
    }
  }

  if (options.shareUrl) {
    lines.push('', `🔗 Shareable Chronicle: ${options.shareUrl}`);
  }

  return lines.join('\n');
}

export function formatSharedChronicleMarkdown(
  chronicle: SharedChronicleData,
  shareUrl?: string | null,
): string {
  const lines: string[] = [
    `## 👑 Commander's Court — ${chronicle.commanderName}`,
    `**Deck:** ${chronicle.deckName} · **Turns Played:** ${chronicle.turns}`,
    '',
    '### 📜 Chronicle Recap',
  ];
  const chronological = [...chronicle.entries].reverse();
  for (const entry of chronological) {
    lines.push(`- ${toneMarker(entry.tone)} **T${entry.turn}:** ${entry.text}`);
  }
  if (shareUrl) {
    lines.push('', `🔗 Shareable Chronicle: ${shareUrl}`);
  }
  return lines.join('\n');
}
