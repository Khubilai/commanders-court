import {
  CARD_DB,
  CASTLE_WINGS,
  CREATURE_ABILITY_META,
  ICONIC_PROSE_CARDS,
  MAX_PERMANENT_TRAITS,
  PERM_TRAIT_POOL,
  PRESET_DECKS,
  STAT_ARCHETYPE_META,
  STAT_DEFS,
  TRAITS,
  advanceTurn as engineAdvanceTurn,
  assignRole as engineAssignRole,
  buildProceduralStatsAndTraits,
  capitalize,
  classifyCard,
  computeOpinion,
  computePairOpinion,
  createInitialState,
  deStressCommander,
  deserializeGameState,
  drawNextSpellEvent,
  fmtSigned,
  formatChronicleMarkdown,
  formatSharedChronicleMarkdown,
  getAlliesForEntity,
  getCoalitionForEntity,
  getConflictingPermTrait,
  getEffectiveStats,
  getEntityProfile,
  getRivalsForEntity,
  hashStr,
  isInGraveyard,
  loadPresetDeckState,
  mediateRivalry as engineMediateRivalry,
  moveMinionToSpellbook as engineMoveMinionToSpellbook,
  opinionMoodLabel,
  parseDeckText,
  performMinionAction as enginePerformMinionAction,
  rallyThe99,
  resolveEventChoice,
  serializeGameState,
  stokeRivalry as engineStokeRivalry,
  togglePermanentTrait,
  toggleSideboard as engineToggleSideboard,
  tryEnrichWithScryfall,
  type CardPrinting,
  type ChronicleTone,
  type ClassifiedCard,
  type CourtRole,
  type CreatureAbilityTag,
  type CreatureStatArchetype,
  type EffectiveStat,
  type Entity,
  type GameState,
  type ManaColor,
  type MilestoneInfo,
  type MinionActionType,
  type SavedDeck,
  type SerializedCampaignState,
  type SharedChronicleData,
  type StatKey,
  type Stats,
} from '@commanders-court/engine';
import { renderInlineManaInEscaped, renderPips } from '../mana/manaSymbols.js';
import {
  computeCastleWings,
  computeReignStatus,
  normalizeHeraldicColors,
  renderCommanderCrestSVG,
  type ReignStatus,
  type ReignTier,
} from '../heraldry/commanderCrest.js';
import {
  buildSavedDeckFromCards,
  defaultSavedDeckName,
  mergeSavedDecks,
  parseSavedDeckSelectValue,
  readLocalSavedDecks,
  removeLocalSavedDeck,
  toSavedDeckSelectValue,
  upsertLocalSavedDeck,
  writeLocalSavedDecks,
} from '../decks/savedDecks.js';

interface CardLike {
  name: string;
  colors?: ManaColor[];
  types?: string;
  cat?: string;
  artUrl?: string | null;
  imageUrl?: string | null;
  manaCost?: string | null;
  stats?: Stats | null;
  baseStats?: Stats;
  printedPower?: string | null;
  printedToughness?: string | null;
  permTraits?: string[];
  traits?: string[] | null;
  set?: string | null;
  setName?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
  artist?: string | null;
}

const ART_PALETTE: Record<string, [string, string, string]> = {
  W: ['#f5edd2', '#d7c288', '#8a7340'],
  U: ['#4c95c9', '#245885', '#102d4a'],
  B: ['#6d5b7a', '#3a2d45', '#1b1322'],
  R: ['#d86545', '#9c321c', '#47150c'],
  G: ['#4da167', '#23663a', '#10341d'],
  C: ['#8c95a3', '#535b68', '#292e36'],
};

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[ch] ?? ch;
  });
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export function mountLegacyCourt(): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  let state: GameState | null = null;
  let activeTab = 'event';
  let minionFilter = 'all';
  let reviewFilter = 'all';
  let inspectedMinionId: string | null = null;
  let castleModalOpen = false;
  let editingCommanderTraits = false;
  let editingMinionTraits = false;
  let commanderTraitWarning: string | null = null;
  let minionTraitWarning: string | null = null;
  let pendingParsedCards: ClassifiedCard[] = [];
  let savedDecks: SavedDeck[] = readLocalSavedDecks();
  let deckNameUserEdited = false;

  const STORAGE_SAVE_KEY = 'commanders_court_saved_reign_v1';
  const STORAGE_CAMPAIGN_ID_KEY = 'commanders_court_campaign_id_v1';
  let activePresetKey: string | null = 'krenko';
  let isViewingSavedReign = false;
  let serverSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let activeSharedChronicle: SharedChronicleData | null = null;
  let lastSharedUrl: string | null = null;

  let enrichmentGeneration = 0;
  let isEnrichingDeck = false;
  let apiAvailable: boolean | null =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io') ? false : null;
  const loadedArtUrls = new Set<string>();
  const loadedCardUrls = new Set<string>();
  const inlinedImages = new Map<string, string>();
  const inFlightInlinedImages = new Map<string, Promise<number>>();
  const wiredImages = new WeakSet<HTMLImageElement>();

  async function detectApiAvailability(): Promise<boolean> {
    if (apiAvailable !== null) return apiAvailable;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 1500);
    try {
      const resp = await fetch('./api/health', { cache: 'no-store', signal: ac.signal });
      clearTimeout(timer);
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && ct.includes('application/json')) {
        const data = (await resp.json()) as { status?: string };
        apiAvailable = data?.status === 'ok';
        return apiAvailable;
      }
    } catch {
      clearTimeout(timer);
    }
    apiAvailable = false;
    return false;
  }

  async function fetchInlinedImages(names: string[], version: 'art_crop' | 'normal'): Promise<number> {
    const missing = [...new Set(names.map((n) => n.trim()).filter(Boolean))].filter(
      (n) => !inlinedImages.has(`${version}:${n.toLowerCase()}`),
    );
    if (missing.length === 0) return 0;

    const batchKey = `${version}:${missing.map((n) => n.toLowerCase()).join('|')}`;
    const existing = inFlightInlinedImages.get(batchKey);
    if (existing) return existing;

    const req = (async () => {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 12000);
      try {
        const resp = await fetch('./api/cards/images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ names: missing, version }),
          signal: ac.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) return 0;
        const json = (await resp.json()) as { images?: Record<string, string> };
        const entries = Object.entries(json.images ?? {});
        let added = 0;
        for (const [key, dataUrl] of entries) {
          if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
            inlinedImages.set(`${version}:${key.toLowerCase()}`, dataUrl);
            added++;
          }
        }
        return added;
      } catch {
        clearTimeout(timer);
        return 0;
      } finally {
        inFlightInlinedImages.delete(batchKey);
      }
    })();

    inFlightInlinedImages.set(batchKey, req);
    return req;
  }

  function handleCardImageLoad(img: HTMLImageElement): void {
    const src = img.getAttribute('src') || img.currentSrc || '';
    if (img.classList.contains('art-img')) {
      if (src) loadedArtUrls.add(src);
      img.classList.add('loaded');
    } else if (img.classList.contains('card-preview-img')) {
      if (src) loadedCardUrls.add(src);
      img.classList.add('loaded');
    }
  }

  function handleCardImageError(img: HTMLImageElement): void {
    if (!img.classList.contains('art-img') && !img.classList.contains('card-preview-img')) return;
    const currentSrc = img.getAttribute('src') || '';
    const fallback = img.dataset.fallbackSrc;
    if (fallback && currentSrc !== fallback) {
      delete img.dataset.fallbackSrc;
      if ((currentSrc.startsWith('./api/cards/image') || currentSrc.startsWith('/api/cards/image')) && apiAvailable === null) {
        apiAvailable = false;
      }
      img.referrerPolicy = 'no-referrer';
      img.src = fallback;
      return;
    }
    img.remove();
  }

  function hydrateLoadedImages(scope: ParentNode = document): void {
    const imgs = scope.querySelectorAll<HTMLImageElement>('img.art-img, img.card-preview-img');
    for (const img of imgs) {
      if (!wiredImages.has(img)) {
        wiredImages.add(img);
        img.addEventListener('load', () => handleCardImageLoad(img), { signal });
        img.addEventListener('error', () => handleCardImageError(img), { signal });
      }
      if (img.complete && img.naturalWidth > 0) {
        handleCardImageLoad(img);
      }
    }
  }

  document.addEventListener(
    'load',
    (e) => {
      if (e.target instanceof HTMLImageElement) {
        handleCardImageLoad(e.target);
      }
    },
    { capture: true, signal },
  );

  document.addEventListener(
    'error',
    (e) => {
      if (e.target instanceof HTMLImageElement) {
        handleCardImageError(e.target);
      }
    },
    { capture: true, signal },
  );

  /* =========================================================================
     RICH TEXT, CARD ART & HOVER PREVIEW RENDERING
     ========================================================================= */
  function getKnownCardLookup(): Map<string, string> {
    const map = new Map<string, string>();
    const add = (name?: string) => {
      if (!name || name.length < 3) return;
      map.set(name.toLowerCase(), name);
    };
    if (state) {
      if (state.commander) add(state.commander.name);
      state.minions.forEach((m) => add(m.name));
      state.spells.forEach((s) => add(s.name));
    }
    ICONIC_PROSE_CARDS.forEach(add);
    return map;
  }

  function formatRichText(text: unknown): string {
    const raw = String(text ?? '');
    if (!raw) return '';
    const map = getKnownCardLookup();
    const names = [...map.values()].sort((a, b) => b.length - a.length);
    if (names.length === 0) return renderInlineManaInEscaped(esc(raw));

    const rx = new RegExp(`(?<![A-Za-z0-9])(${names.map(escapeRegex).join('|')})(?![A-Za-z0-9])`, 'g');
    let out = '';
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = rx.exec(raw)) !== null) {
      if (match.index > lastIdx) {
        out += renderInlineManaInEscaped(esc(raw.slice(lastIdx, match.index)));
      }
      const matched = match[0];
      const canonical = map.get(matched.toLowerCase()) || matched;
      out += `<span class="card-ref" data-card-preview="${esc(canonical)}">${esc(matched)}</span>`;
      lastIdx = match.index + matched.length;
    }
    if (lastIdx < raw.length) {
      out += renderInlineManaInEscaped(esc(raw.slice(lastIdx)));
    }
    return out;
  }

  function getApiCardImageUrl(cardName: string, version: 'art_crop' | 'normal'): string {
    return `./api/cards/image?name=${encodeURIComponent(cardName)}&version=${version}`;
  }

  function getDirectScryfallImageUrl(
    cardName: string,
    version: 'art_crop' | 'normal',
    directUrl?: string | null,
  ): string {
    if (directUrl) return directUrl;
    return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}&format=image&version=${version}`;
  }

  function getCardArtSources(card: CardLike): { src: string; fallback: string | null } | null {
    if (!card?.name) return null;
    if (card.artUrl && (card.scryfallId || card.set || card.collectorNumber)) {
      return {
        src: card.artUrl,
        fallback: getDirectScryfallImageUrl(card.name, 'art_crop', null),
      };
    }
    const inlined = inlinedImages.get(`art_crop:${card.name.toLowerCase()}`);
    if (inlined) {
      return { src: inlined, fallback: null };
    }
    if (apiAvailable === false) {
      return {
        src: getDirectScryfallImageUrl(card.name, 'art_crop', card.artUrl),
        fallback: null,
      };
    }
    // In API mode, wait for POST ./api/cards/images data URIs (avoids blocked <img> requests in preview frames)
    return null;
  }

  function findCardMetaByName(cardName: string): CardLike {
    const low = String(cardName || '').toLowerCase();
    if (state) {
      if (state.commander && state.commander.name.toLowerCase() === low) return state.commander;
      const m = state.minions.find((x) => x.name.toLowerCase() === low);
      if (m) return m;
      const s = state.spells.find((x) => x.name.toLowerCase() === low);
      if (s) return s;
    }
    const p = pendingParsedCards.find((x) => x.name.toLowerCase() === low);
    if (p) return p;
    if (CARD_DB[low]) return { name: cardName, ...CARD_DB[low] };
    return classifyCard(cardName);
  }

  function getFullCardImageSources(cardName: string): { src: string; fallback: string | null } {
    const inlined = inlinedImages.get(`normal:${cardName.toLowerCase()}`);
    if (inlined) {
      return { src: inlined, fallback: null };
    }
    const meta = findCardMetaByName(cardName);
    const direct = getDirectScryfallImageUrl(cardName, 'normal', meta?.imageUrl);
    if (apiAvailable !== false) {
      return {
        src: getApiCardImageUrl(cardName, 'normal'),
        fallback: direct,
      };
    }
    return { src: direct, fallback: null };
  }

  function renderFallbackArtSVG(card: CardLike, mode: 'banner' | 'avatar' | 'event' = 'banner'): string {
    const cols = card?.colors?.length ? card.colors : (['C'] as ManaColor[]);
    const p1 = ART_PALETTE[cols[0]] || ART_PALETTE.C;
    const p2 = ART_PALETTE[cols[1]] || p1;
    const seed = hashStr((card?.name || 'card').toLowerCase());
    const uid = `art_${seed}_${mode}`;
    const orbX = 25 + (seed % 50);
    const orbY = 24 + ((seed >>> 4) % 28);
    const ridge1 = 62 + (seed % 14);
    const ridge2 = 70 + ((seed >>> 3) % 14);
    const isBanner = mode === 'banner';

    return `<svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" class="art-fallback" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}_bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p1[0]}" stop-opacity="0.92"/>
          <stop offset="55%" stop-color="${p2[1]}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="${p1[2]}" stop-opacity="1"/>
        </linearGradient>
        <radialGradient id="${uid}_glow" cx="${orbX}%" cy="${orbY}%" r="55%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="240" height="120" fill="url(#${uid}_bg)"/>
      <rect width="240" height="120" fill="url(#${uid}_glow)"/>
      <circle cx="${orbX * 2.4}" cy="${orbY * 1.1}" r="${isBanner ? 26 : 32}" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.2"/>
      <circle cx="${orbX * 2.4}" cy="${orbY * 1.1}" r="${isBanner ? 15 : 18}" fill="#ffffff" fill-opacity="0.11"/>
      <path d="M0 120 L0 ${ridge1} Q60 ${ridge1 - 24} 125 ${ridge2 - 8} T240 ${ridge1 + 4} L240 120 Z" fill="${p1[2]}" fill-opacity="0.48"/>
      <path d="M0 120 L0 ${ridge2 + 8} Q85 ${ridge2 - 14} 165 ${ridge2 + 6} T240 ${ridge2 - 4} L240 120 Z" fill="#000000" fill-opacity="0.28"/>
    </svg>`;
  }

  function renderCardArtInner(card: CardLike, mode: 'banner' | 'avatar' | 'event' = 'banner'): string {
    const sources = getCardArtSources(card);
    const waitForBatch = isEnrichingDeck && !sources?.src.startsWith('data:') && !card.artUrl;
    const alreadyLoaded = Boolean(
      sources?.src && (sources.src.startsWith('data:') || loadedArtUrls.has(sources.src)),
    );
    const fallbackAttr = sources?.fallback ? ` data-fallback-src="${esc(sources.fallback)}"` : '';
    const refAttr = sources?.src.startsWith('http') ? ' referrerpolicy="no-referrer"' : '';
    const imgHtml =
      !sources || waitForBatch
        ? ''
        : `<img src="${esc(sources.src)}"${fallbackAttr} alt="${esc(card.name)} art" decoding="async"${refAttr} class="art-img${alreadyLoaded ? ' loaded' : ''}" />`;
    const scrimHtml =
      mode === 'banner'
        ? '<div class="art-scrim-card"></div>'
        : mode === 'event'
          ? '<div class="art-scrim-pill"></div>'
          : '';
    return `${renderFallbackArtSVG(card, mode)}${imgHtml}${scrimHtml}`;
  }

  function renderFallbackCardFrame(meta: CardLike): string {
    const cols = meta?.colors?.length ? meta.colors : (['C'] as ManaColor[]);
    const pal = ART_PALETTE[cols[0]] || ART_PALETTE.C;
    const traitList = (meta.permTraits || meta.traits || [])
      .map((tid) => TRAITS[tid]?.name)
      .filter(Boolean)
      .join(' · ');
    const ptObj = meta.baseStats || meta.stats;
    const ptText = ptObj
      ? `${meta.printedPower ?? ptObj.power}/${meta.printedToughness ?? ptObj.toughness}`
      : '';
    return `<div style="position:absolute;inset:0;display:flex;flex-direction:column;padding:9px;background:linear-gradient(155deg, ${pal[1]} 0%, #15161a 100%);color:#f3f4f6;font-size:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 7px;border-radius:6px;background:rgba(15,16,20,0.72);border:1px solid rgba(255,255,255,0.16);">
        <span style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(meta.name)}</span>
        <span style="display:flex;align-items:center;gap:2px;flex-shrink:0;">${renderPips(meta.colors, meta.manaCost ?? null)}</span>
      </div>
      <div class="art-frame" style="flex:1;margin:7px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.2);min-height:110px;">
        ${renderFallbackArtSVG(meta, 'banner')}
      </div>
      <div style="padding:4px 7px;border-radius:5px;background:rgba(15,16,20,0.72);border:1px solid rgba(255,255,255,0.14);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        ${esc(meta.types || capitalize(meta.cat || 'Card'))}
      </div>
      <div style="position:relative;margin-top:6px;padding:7px;border-radius:6px;background:rgba(15,16,20,0.62);border:1px solid rgba(255,255,255,0.12);min-height:66px;color:rgba(243,244,246,0.85);line-height:1.35;">
        ${traitList ? `<div style="font-weight:600;margin-bottom:3px;">Court Traits: ${esc(traitList)}</div>` : ''}
        <div style="opacity:0.75;">Loading original Magic card preview...</div>
        ${ptText ? `<div style="position:absolute;right:6px;bottom:6px;padding:2px 7px;border-radius:5px;background:rgba(15,16,20,0.9);border:1px solid rgba(255,255,255,0.28);font-family:ui-monospace,monospace;font-weight:800;font-size:12px;">${esc(ptText)}</div>` : ''}
      </div>
    </div>`;
  }

  function reignTierColor(tier: ReignTier): string {
    if (tier === 'crisis') return 'var(--error)';
    if (tier === 'strained') return 'var(--warning)';
    if (tier === 'golden') return '#e5b73b';
    return 'var(--success)';
  }

  function renderCrestAlertPip(status: ReignStatus): string {
    if (!status.alertKind) return '';
    if (status.alertKind === 'plot') {
      return `<span class="crest-alert-pip crest-alert-pip-crisis" aria-hidden="true">${status.plotCount > 1 ? status.plotCount : '!'}</span>`;
    }
    if (status.alertKind === 'stress' || status.alertKind === 'authority') {
      return `<span class="crest-alert-pip crest-alert-pip-crisis" aria-hidden="true">!</span>`;
    }
    if (status.alertKind === 'strained') {
      return `<span class="crest-alert-pip crest-alert-pip-strained" aria-hidden="true">!</span>`;
    }
    return `<span class="crest-alert-pip crest-alert-pip-golden" aria-hidden="true">★</span>`;
  }

  const SORTED_PERM_TRAITS = [...PERM_TRAIT_POOL].sort((a, b) =>
    (TRAITS[a]?.name || a).localeCompare(TRAITS[b]?.name || b),
  );

  function renderTraitPill(
    traitId: string,
    turns: number | null = null,
    removableTarget: string | null = null,
  ): string {
    const t = TRAITS[traitId];
    if (!t) return '';
    let cls = 'trait-perm';
    if (t.kind === 'temporary') {
      cls = t.tone === 'good' ? 'trait-temp-good' : t.tone === 'bad' ? 'trait-temp-bad' : 'trait-temp';
    }
    const timerHtml = turns !== null ? `<span class="font-mono opacity-75 ml-0.5">${turns}t</span>` : '';
    if (removableTarget && t.kind === 'permanent') {
      return `<button type="button" class="trait-pill ${cls} hover:border-[var(--error)]" data-trait-tip="${esc(traitId)}" data-toggle-trait="${esc(traitId)}" data-trait-target="${esc(removableTarget)}" title="Click to remove ${esc(t.name)}">${t.icon}<span>${esc(t.name)}</span><span class="opacity-65 text-[10px] ml-0.5">✕</span></button>`;
    }
    return `<span class="trait-pill ${cls}" data-trait-tip="${esc(traitId)}">${t.icon}<span>${esc(t.name)}</span>${timerHtml}</span>`;
  }

  function renderTraitEditorHtml(
    entity: Entity,
    targetKey: string,
    warning: string | null,
  ): string {
    const count = entity.permTraits.length;
    const atCap = count >= MAX_PERMANENT_TRAITS;
    const chips = SORTED_PERM_TRAITS.map((tid) => {
      const t = TRAITS[tid];
      if (!t) return '';
      const isActive = entity.permTraits.includes(tid);
      const conflictId = isActive ? null : getConflictingPermTrait(entity, tid);
      const conflictName = conflictId ? TRAITS[conflictId]?.name ?? conflictId : null;
      let cls = 'trait-editor-chip';
      let badge = '';
      let titleAttr = isActive
        ? `Remove ${t.name}`
        : `Add ${t.name}`;
      if (isActive) {
        cls += ' trait-editor-chip-active';
        badge = '<span class="text-[10px] opacity-80">✓</span>';
      } else if (conflictName) {
        cls += ' trait-editor-chip-conflict';
        badge = '<span class="text-[10px]" style="color:var(--error)">✕</span>';
        titleAttr = `Contradicts ${conflictName}`;
      } else if (atCap) {
        cls += ' trait-editor-chip-capped';
        titleAttr = `Maximum ${MAX_PERMANENT_TRAITS} permanent traits reached`;
      }
      return `<button type="button" class="${cls}" data-trait-tip="${esc(tid)}" data-toggle-trait="${esc(tid)}" data-trait-target="${esc(targetKey)}" title="${esc(titleAttr)}">${t.icon}<span>${esc(t.name)}</span>${badge}</button>`;
    }).join('');

    return `
      <div class="flex items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
        <span>Toggle up to ${MAX_PERMANENT_TRAITS} permanent traits (hover for stats)</span>
        <span class="font-mono font-semibold tabular-nums ${atCap ? 'text-[var(--primary)]' : ''}">${count} / ${MAX_PERMANENT_TRAITS}</span>
      </div>
      ${warning ? `<div class="text-[11px] px-2 py-1 rounded-md border bg-[var(--card)]" style="border-color:color-mix(in srgb, var(--error) 55%, var(--border)); color:var(--error);">⚠ ${esc(warning)}</div>` : ''}
      <div class="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-0.5">${chips}</div>
    `;
  }

  function statValueColor(val: EffectiveStat): string {
    if (val.total > val.printed) return 'var(--success)';
    if (val.total < val.printed) return 'var(--error)';
    if (val.overridden) return 'var(--warning)';
    return 'var(--foreground)';
  }

  function renderPTNumbersHtml(entity: Entity): string {
    const eff = getEffectiveStats(entity);
    const pCol = statValueColor(eff.power);
    const tCol = statValueColor(eff.toughness);
    return `<span style="color:${pCol}">${eff.power.total}</span><span class="opacity-50">/</span><span style="color:${tCol}">${eff.toughness.total}</span>`;
  }

  function renderPTStatCards(entity: Entity, entityKey: string, bgClass: string): string {
    const eff = getEffectiveStats(entity);
    return STAT_DEFS.map((s) => {
      const val = eff[s.key];
      const valColor = statValueColor(val);
      const printedLabel = val.printedText ?? String(val.printed);
      let subText = `Base ${printedLabel}`;
      let subColor = 'var(--muted-foreground)';
      if (val.overridden) {
        subText = `Set ${val.base}${val.mod !== 0 ? ` (${fmtSigned(val.mod)})` : ''}`;
        subColor = 'var(--warning)';
      } else if (val.mod !== 0) {
        subText = `Base ${printedLabel} (${fmtSigned(val.mod)})`;
        subColor = val.mod > 0 ? 'var(--success)' : 'var(--error)';
      }
      return `<div class="rounded-lg border border-[var(--card-border)] ${bgClass} py-2 px-1.5 text-center cursor-help hover:border-[var(--primary)] transition" data-stat-tip="${s.key}" data-stat-entity="${esc(entityKey)}">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">${s.label}</div>
        <div class="text-lg font-mono font-bold tabular-nums leading-tight mt-0.5" style="color:${valColor}">${val.total}</div>
        <div class="text-[11px] font-mono tabular-nums whitespace-nowrap mt-0.5" style="color:${subColor}">${esc(subText)}</div>
      </div>`;
    }).join('');
  }

  function renderCreatureAbilityBadges(entity: Entity): string {
    const profile = getEntityProfile(entity);
    const pills: string[] = [];
    for (const tag of profile.abilityTags.slice(0, 4)) {
      const meta = CREATURE_ABILITY_META[tag];
      if (!meta) continue;
      pills.push(
        `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--secondary)] text-[var(--foreground)]" title="MTG ${meta.kind === 'keyword' ? 'Keyword' : 'Ability Role'}: ${esc(meta.label)}"><span aria-hidden="true">${meta.icon}</span><span>${esc(meta.label)}</span></span>`,
      );
    }
    if (profile.statArchetype && profile.statArchetype !== 'balanced' && pills.length < 5) {
      const arch = STAT_ARCHETYPE_META[profile.statArchetype];
      if (arch) {
        pills.push(
          `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--content)] text-[var(--muted-foreground)]" title="${esc(arch.desc)}"><span aria-hidden="true">${arch.icon}</span><span>${esc(arch.label)}</span></span>`,
        );
      }
    }
    if (pills.length === 0) return '';
    return `<div class="col-span-2 flex flex-wrap items-center gap-1 pt-1">${pills.join('')}</div>`;
  }

  function renderStatBreakdownRows(eff: EffectiveStat): string {
    return eff.sources
      .map((src) => {
        if (src.kind === 'base') {
          const baseStr = eff.printedText && eff.printedText !== String(src.delta)
            ? `${eff.printedText} (${src.delta})`
            : String(src.delta);
          return `<div class="flex justify-between gap-4"><span>${esc(src.label)}</span><span class="font-mono">${esc(baseStr)}</span></div>`;
        }
        if (src.kind === 'override') {
          return `<div class="flex justify-between gap-4" style="color:var(--warning)"><span>${esc(src.label)}</span><span class="font-mono font-semibold">→ ${src.delta}</span></div>`;
        }
        const col = src.delta > 0 ? 'var(--success)' : 'var(--error)';
        return `<div class="flex justify-between gap-4"><span>${esc(src.label)}</span><span class="font-mono font-semibold" style="color:${col}">${fmtSigned(src.delta)}</span></div>`;
      })
      .join('');
  }

  /* =========================================================================
     UI FEEDBACK, TICKER & MILESTONES
     ========================================================================= */
  function syncLiveTicker(): void {
    const ticker = byId('live-ticker');
    const latest = state?.chronicle[0];
    if (ticker && latest) {
      ticker.innerHTML = formatRichText(`Turn ${latest.turn}: ${latest.text}`);
    }
  }

  function showMilestone(info: MilestoneInfo | null): void {
    if (!info) return;
    const banner = byId('milestone-banner');
    const titleEl = byId('milestone-title');
    const descEl = byId('milestone-desc');
    if (titleEl) {
      titleEl.textContent = info.title;
      titleEl.style.color = info.tone === 'good' ? 'var(--success)' : 'var(--error)';
    }
    if (descEl) descEl.textContent = info.desc;
    banner?.classList.remove('hidden');
  }

  function showFeedbackBox(text: string, tone: ChronicleTone = 'neutral'): void {
    const box = byId('interaction-feedback');
    if (!box) return;
    const borderCol =
      tone === 'good'
        ? 'var(--success)'
        : tone === 'bad'
          ? 'var(--error)'
          : tone === 'warn'
            ? 'var(--warning)'
            : 'var(--border)';
    box.style.borderColor = borderCol;
    box.innerHTML = `<div class="flex items-start justify-between gap-2">
      <div class="text-xs leading-relaxed"><span class="font-semibold">Latest Action:</span> ${formatRichText(text)}</div>
      <button type="button" data-dismiss-feedback class="text-xs text-[var(--muted-foreground)] cursor-pointer shrink-0">✕</button>
    </div>`;
    box.classList.remove('hidden');
  }

  /* =========================================================================
     MAIN RENDER PIPELINE
     ========================================================================= */
  function renderAll(): void {
    if (!state) return;
    syncLiveTicker();
    renderHeaderAndRibbon();
    renderCommanderSheet();
    renderCenterColumn();
    renderMinionRoster();
    if (inspectedMinionId) renderMinionModal(inspectedMinionId);
    if (castleModalOpen) renderCastleModal();
    hydrateLoadedImages();
  }

  function renderHeaderAndRibbon(): void {
    if (!state) return;
    const cmdr = state.commander;
    const crestEl = byId('header-crest');
    if (crestEl) {
      crestEl.dataset.cardPreview = cmdr.name;
      crestEl.style.cursor = 'help';
      crestEl.innerHTML = `<div class="art-frame w-full h-full rounded-lg">${renderCardArtInner(cmdr, 'avatar')}</div>`;
    }
    const turnBadge = byId('turn-badge');
    if (turnBadge) turnBadge.textContent = `Turn ${state.turn}`;
    const subtitle = byId('header-subtitle');
    if (subtitle) subtitle.textContent = state.deckName;

    const active = state.minions.filter((m) => !m.sideboarded);
    const avg = active.length
      ? Math.round(
          active.reduce((s, m) => s + computeOpinion(m, cmdr, state).score, 0) / active.length,
        )
      : 0;
    const avgEl = byId('stat-avg-opinion');
    if (avgEl) {
      avgEl.textContent = fmtSigned(avg);
      avgEl.style.color =
        avg >= 15 ? 'var(--success)' : avg <= -15 ? 'var(--error)' : 'var(--foreground)';
    }

    const minionCountEl = byId('stat-minion-count');
    if (minionCountEl) {
      minionCountEl.textContent = `${active.length}${
        active.length < state.minions.length ? ` (${state.minions.length - active.length} sb)` : ''
      }`;
    }
    const spellCountEl = byId('stat-spell-count');
    if (spellCountEl) spellCountEl.textContent = `${state.spells.length}`;
    const apEl = byId('stat-ap');
    if (apEl) {
      apEl.textContent = state.ap > 0 ? 'Ready' : 'Used';
      apEl.style.color = state.ap > 0 ? 'var(--primary)' : 'var(--muted-foreground)';
    }
    const chronEl = byId('chronicle-count');
    if (chronEl) chronEl.textContent = String(state.chronicle.length);
    const sbCountEl = byId('spellbook-count');
    if (sbCountEl) sbCountEl.textContent = String(state.spells.length);
  }

  function renderCommanderSheet(): void {
    if (!state) return;
    const cmdr = state.commander;
    const reignStatus = computeReignStatus(state);
    const bannerEl = byId('cmdr-art-banner');
    if (bannerEl) {
      bannerEl.dataset.cardPreview = cmdr.name;
      bannerEl.style.cursor = 'help';
      const setLabel = cmdr.set ? ` (${cmdr.set.toUpperCase()})` : '';
      bannerEl.innerHTML = `${renderCardArtInner(cmdr, 'banner')}<button type="button" data-open-printing="commander" data-printing-id="${esc(cmdr.id)}" data-printing-name="${esc(cmdr.name)}" class="absolute top-2 right-2 z-20 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--card)]/90 border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] shadow-sm cursor-pointer transition" title="Choose card printing / artwork">🎨 Art${esc(setLabel)}</button>`;
    }
    const avatarEl = byId('cmdr-avatar');
    if (avatarEl) {
      delete avatarEl.dataset.cardPreview;
      avatarEl.dataset.crestTip = 'commander';
      avatarEl.classList.remove(
        'crest-status-crisis',
        'crest-status-strained',
        'crest-status-steady',
        'crest-status-golden',
      );
      avatarEl.classList.add(`crest-status-${reignStatus.tier}`);
      avatarEl.setAttribute(
        'aria-label',
        `${reignStatus.houseTitle} — ${reignStatus.label}. Click to inspect Castle Wings.`,
      );
      avatarEl.innerHTML = `${renderCommanderCrestSVG(cmdr, reignStatus, 'sheet')}${renderCrestAlertPip(reignStatus)}`;
    }
    const pipsEl = byId('cmdr-pips');
    if (pipsEl) pipsEl.innerHTML = renderPips(cmdr.colors, cmdr.manaCost);
    const nameEl = byId('cmdr-name');
    if (nameEl) {
      nameEl.dataset.cardPreview = cmdr.name;
      nameEl.style.cursor = 'help';
      nameEl.textContent = cmdr.name;
    }
    const typeEl = byId('cmdr-type');
    if (typeEl) typeEl.textContent = cmdr.types;

    const authVal = byId('cmdr-authority-val');
    if (authVal) authVal.textContent = String(state.authority);
    const authBar = byId('cmdr-authority-bar');
    if (authBar) {
      authBar.style.width = `${state.authority}%`;
      authBar.style.background =
        state.authority >= 50 ? 'var(--success)' : state.authority >= 25 ? 'var(--warning)' : 'var(--error)';
    }

    const stressVal = byId('cmdr-stress-val');
    if (stressVal) stressVal.textContent = String(state.stress);
    const stressBar = byId('cmdr-stress-bar');
    if (stressBar) {
      stressBar.style.width = `${state.stress}%`;
      stressBar.style.background =
        state.stress >= 70 ? 'var(--error)' : state.stress >= 40 ? 'var(--warning)' : 'var(--chart-2)';
    }

    const ptBadge = byId('cmdr-pt-badge');
    if (ptBadge) {
      ptBadge.dataset.ptTip = 'commander';
      ptBadge.innerHTML = renderPTNumbersHtml(cmdr);
    }
    const statsGrid = byId('cmdr-stats-grid');
    if (statsGrid) {
      statsGrid.innerHTML =
        renderPTStatCards(cmdr, 'commander', 'bg-[var(--content)]') +
        renderCreatureAbilityBadges(cmdr);
    }

    const permEl = byId('cmdr-perm-traits');
    if (permEl) {
      permEl.innerHTML = cmdr.permTraits.length
        ? cmdr.permTraits
            .map((t) => renderTraitPill(t, null, editingCommanderTraits ? 'commander' : null))
            .join('')
        : `<span class="text-xs text-[var(--muted-foreground)] italic">No permanent traits selected.</span>`;
    }
    const editCmdrBtn = byId('btn-edit-cmdr-traits');
    if (editCmdrBtn) {
      editCmdrBtn.textContent = editingCommanderTraits
        ? `Done (${cmdr.permTraits.length}/${MAX_PERMANENT_TRAITS})`
        : 'Edit Traits';
      editCmdrBtn.style.borderColor = editingCommanderTraits ? 'var(--primary)' : 'var(--border)';
      editCmdrBtn.style.background = editingCommanderTraits ? 'var(--primary)' : 'var(--content)';
      editCmdrBtn.style.color = editingCommanderTraits ? 'var(--primary-foreground)' : 'var(--foreground)';
    }
    const cmdrEditorEl = byId('cmdr-trait-editor');
    if (cmdrEditorEl) {
      cmdrEditorEl.classList.toggle('hidden', !editingCommanderTraits);
      if (editingCommanderTraits) {
        cmdrEditorEl.innerHTML = renderTraitEditorHtml(cmdr, 'commander', commanderTraitWarning);
      }
    }

    const tempEl = byId('cmdr-temp-traits');
    if (tempEl) {
      tempEl.innerHTML = cmdr.tempTraits.length
        ? cmdr.tempTraits.map((t) => renderTraitPill(t.id, t.turns)).join('')
        : `<span class="text-xs text-[var(--muted-foreground)] italic">None right now — cast spells to acquire temporary conditions.</span>`;
    }

    const disabled = state.ap <= 0;
    const pepBtn = byId<HTMLButtonElement>('btn-pep-talk');
    const unwindBtn = byId<HTMLButtonElement>('btn-unwind');
    if (pepBtn) {
      pepBtn.disabled = disabled;
      pepBtn.style.opacity = disabled ? '0.5' : '1';
    }
    if (unwindBtn) {
      unwindBtn.disabled = disabled;
      unwindBtn.style.opacity = disabled ? '0.5' : '1';
    }

    const offices: Array<{ key: CourtRole; label: string; icon: string }> = [
      { key: 'lieutenant', label: 'Lieutenant', icon: '★' },
      { key: 'jester', label: 'Court Jester', icon: '🎭' },
      { key: 'clamp_volunteer', label: 'Skullclamp Vol.', icon: '🪖' },
    ];
    const rolesEl = byId('court-roles-list');
    if (rolesEl) {
      rolesEl.innerHTML = offices
        .map((o) => {
          const holder = state!.minions.find((m) => !m.sideboarded && m.role === o.key);
          return `<div class="flex items-center justify-between gap-2 py-1 px-2 rounded-lg bg-[var(--content)] border border-[var(--card-border)]">
          <span class="text-[var(--muted-foreground)]">${o.icon} ${o.label}</span>
          ${
            holder
              ? `<button type="button" data-open-minion="${holder.id}" data-card-preview="${esc(holder.name)}" class="font-medium text-[var(--link)] hover:underline truncate max-w-[140px] cursor-pointer">${esc(holder.name)}</button>`
              : `<span class="text-[var(--muted-foreground)] italic">Vacant</span>`
          }
        </div>`;
        })
        .join('');
    }

    const coalitions = state.coalitions ?? [];
    const relations = state.relations ?? [];
    const rivalries = relations.filter((r) => r.kind === 'rivalry');
    const alliances = relations.filter((r) => r.kind === 'alliance');

    const plotBadge = byId('plot-count-badge');
    if (plotBadge) {
      const parts = [`${state.plots.length} plot${state.plots.length === 1 ? '' : 's'}`];
      if (coalitions.length > 0) {
        parts.push(`${coalitions.length} coalition`);
      } else if (rivalries.length > 0) {
        parts.push(`${rivalries.length} rivalr${rivalries.length === 1 ? 'y' : 'ies'}`);
      }
      plotBadge.textContent = parts.join(' · ');
    }
    const plotsEl = byId('active-plots-list');
    if (plotsEl) {
      const blocks: string[] = [];

      for (const c of coalitions) {
        const members = c.memberIds
          .map((id) => state!.minions.find((m) => m.id === id && !m.sideboarded))
          .filter((m): m is Entity => Boolean(m));
        const memberHtml = members
          .slice(0, 4)
          .map(
            (m) =>
              `<button type="button" data-open-minion="${m.id}" data-card-preview="${esc(m.name)}" class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] hover:underline cursor-pointer">${esc(m.name)}</button>`,
          )
          .join('');
        blocks.push(`<div class="p-2.5 rounded-lg border border-dashed border-[var(--error)]/60 bg-[var(--content)] space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-bold" style="color:var(--error)">⚑ ${esc(c.name)}</span>
            <span class="font-mono font-semibold tabular-nums" style="color:var(--error)">${Math.min(99, c.progress)}%</span>
          </div>
          <div class="h-2 rounded-full bg-[var(--secondary)] overflow-hidden">
            <div class="h-full rounded-full" style="width:${Math.min(100, c.progress)}%; background: var(--error);"></div>
          </div>
          <div class="text-xs text-[var(--muted-foreground)]">${members.length} hostile minions united in a mutiny bloc:</div>
          <div class="flex flex-wrap gap-1">${memberHtml}${members.length > 4 ? `<span class="text-xs text-[var(--muted-foreground)]">+${members.length - 4} more</span>` : ''}</div>
        </div>`);
      }

      for (const p of state.plots) {
        const leader = state!.minions.find((m) => m.id === p.leaderId);
        blocks.push(`<div class="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--content)] space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold" style="color:var(--error)">⚠ ${esc(p.title)}</span>
            <span class="font-mono tabular-nums">${Math.min(99, p.progress)}%</span>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--secondary)] overflow-hidden">
            <div class="h-full rounded-full" style="width:${Math.min(100, p.progress)}%; background: var(--error);"></div>
          </div>
          <div class="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
            <span>Led by ${leader ? `<span class="card-ref" data-card-preview="${esc(leader.name)}">${esc(leader.name)}</span>` : 'Rebels'}</span>
            ${leader ? `<button type="button" data-open-minion="${leader.id}" data-card-preview="${esc(leader.name)}" class="text-[var(--link)] hover:underline cursor-pointer">Confront →</button>` : ''}
          </div>
        </div>`);
      }

      if (rivalries.length > 0 || alliances.length > 0) {
        const canAct = state.ap > 0;
        const rivalryRows = rivalries
          .slice(0, 2)
          .map((r) => {
            const a = state!.minions.find((m) => m.id === r.memberIds[0] && !m.sideboarded);
            const b = state!.minions.find((m) => m.id === r.memberIds[1] && !m.sideboarded);
            if (!a || !b) return '';
            return `<div class="pt-1.5 border-t border-[var(--card-border)] first:border-0 first:pt-0 space-y-1">
              <div class="text-xs flex items-center gap-1 flex-wrap">
                <span style="color:var(--warning)">⚔️</span>
                <button type="button" data-open-minion="${a.id}" data-card-preview="${esc(a.name)}" class="font-semibold hover:underline cursor-pointer">${esc(a.name)}</button>
                <span class="text-[var(--muted-foreground)]">vs.</span>
                <button type="button" data-open-minion="${b.id}" data-card-preview="${esc(b.name)}" class="font-semibold hover:underline cursor-pointer">${esc(b.name)}</button>
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" data-mediate-pair="${a.id}::${b.id}" ${canAct ? '' : 'disabled'} class="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">🕊️ Mediate</button>
                <button type="button" data-stoke-pair="${a.id}::${b.id}" ${canAct ? '' : 'disabled'} class="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">🔥 Stoke</button>
              </div>
            </div>`;
          })
          .filter(Boolean)
          .join('');
        const allianceSummary =
          alliances.length > 0
            ? `<div class="text-xs text-[var(--muted-foreground)] ${rivalryRows ? 'pt-1.5 border-t border-[var(--card-border)]' : ''}">🤝 <span class="font-semibold" style="color:var(--success)">${alliances.length} active Alliance${alliances.length === 1 ? '' : 's'}</span> watching each other's backs in the 99.</div>`
            : '';
        if (rivalryRows || allianceSummary) {
          blocks.push(`<div class="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--content)] space-y-1.5">
            <div class="text-xs font-semibold text-[var(--muted-foreground)] uppercase tracking-wider">Court Cliques &amp; Rivalries</div>
            ${rivalryRows}
            ${allianceSummary}
          </div>`);
        }
      }

      plotsEl.innerHTML =
        blocks.length > 0
          ? blocks.join('')
          : `<div class="text-xs text-[var(--muted-foreground)]">No active mutiny plots or factions. Keep minions above -25 opinion to prevent coalitions.</div>`;
    }
  }

  function renderCenterColumn(): void {
    document.querySelectorAll<HTMLElement>('.center-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === activeTab;
      btn.style.background = isActive ? 'var(--primary)' : 'transparent';
      btn.style.color = isActive ? 'var(--primary-foreground)' : 'var(--muted-foreground)';
    });
    byId('tab-panel-event')?.classList.toggle('hidden', activeTab !== 'event');
    byId('tab-panel-chronicle')?.classList.toggle('hidden', activeTab !== 'chronicle');
    byId('tab-panel-spellbook')?.classList.toggle('hidden', activeTab !== 'spellbook');

    renderEventCard();
    renderChronicle();
    renderSpellbook();
  }

  function renderEventCard(): void {
    if (!state) return;
    const ev = state.currentEvent;
    const container = byId('event-card');
    if (!container) return;
    if (!ev) {
      container.innerHTML = `<div class="p-5 text-xs text-[var(--muted-foreground)]">Click "Next Turn" to draw the next event.</div>`;
      return;
    }

    const castPills = [ev.m1, ev.m2]
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => {
        const op = computeOpinion(m, state!.commander, state);
        const mood = opinionMoodLabel(op.score);
        return `<button type="button" data-open-minion="${m.id}" data-card-preview="${esc(m.name)}" class="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] text-xs cursor-pointer transition">
          <span class="art-frame w-5 h-5 rounded-full shrink-0 border border-[var(--border)]">${renderCardArtInner(m, 'avatar')}</span>
          <span class="font-medium">${esc(m.name)}</span>
          <span class="font-mono font-semibold tabular-nums" style="color:${mood.color}">${fmtSigned(op.score)}</span>
        </button>`;
      })
      .join('');

    let bodyFooter = '';
    if (!state.eventResolved) {
      bodyFooter = `<div class="space-y-2 pt-2">
        ${ev.choices
          .map((ch, idx) => {
            const delta = ch.stressDelta ?? 0;
            const stressBadge =
              delta > 0
                ? `<span class="text-xs font-mono px-1.5 py-0.5 rounded bg-[var(--secondary)]" style="color:var(--error)">+${delta} Stress</span>`
                : delta < 0
                  ? `<span class="text-xs font-mono px-1.5 py-0.5 rounded bg-[var(--secondary)]" style="color:var(--success)">${delta} Stress</span>`
                  : '';
            const specialBadge = ch.special
              ? `<span class="text-xs font-semibold px-1.5 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-foreground)] inline-flex items-center gap-1">★ ${renderInlineManaInEscaped(esc(ch.special))}</span>`
              : '';
            return `<button type="button" data-choice-idx="${idx}" class="choice-btn ${ch.special ? 'choice-special' : ''}">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-sm font-semibold">${formatRichText(ch.label)}</span>
                <div class="flex items-center gap-1.5">${specialBadge}${stressBadge}</div>
              </div>
              <div class="text-xs text-[var(--muted-foreground)] mt-1">${formatRichText(ch.sub)}</div>
            </button>`;
          })
          .join('')}
      </div>`;
    } else {
      const resolvedLabel =
        ev.source === 'spell'
          ? 'Spell Resolved'
          : ev.source === 'creature'
            ? 'Creature Event Resolved'
            : 'Event Resolved';
      const nextHint =
        state.ap > 0
          ? 'Optional: make 1 Commander move before advancing, or jump straight to the next event.'
          : 'Ready for the next event!';
      bodyFooter = `<div class="rounded-xl border border-[var(--border)] bg-[var(--content)] p-4 space-y-3 fade-in">
        <div class="text-xs font-semibold uppercase tracking-wider" style="color:var(--success)">${resolvedLabel}</div>
        <p class="text-sm leading-relaxed">${formatRichText(state.eventOutcomeText)}</p>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--card-border)]">
          <span class="text-xs text-[var(--muted-foreground)]">${nextHint}</span>
          <button id="btn-event-next-turn" type="button" class="text-xs font-semibold px-3.5 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer hover:opacity-90">
            Next Turn →
          </button>
        </div>
      </div>`;
    }

    const featured = ev.featuredCard ?? ev.spell;
    const wingMeta = CASTLE_WINGS[ev.wing] ?? CASTLE_WINGS.library;
    const creatureActor =
      ev.source === 'creature'
        ? (ev.creatureContext
            ? state.minions.find((m) => m.id === ev.creatureContext!.entityId)
            : undefined) ?? ev.m1
        : undefined;
    const creatureLiveOp = creatureActor
      ? computeOpinion(creatureActor, state.commander, state)
      : null;
    const creatureLiveMood = creatureLiveOp ? opinionMoodLabel(creatureLiveOp.score) : null;
    const creatureValence = ev.creatureContext?.valence;

    const sourceBadgeText =
      ev.source === 'followup'
        ? 'Follow-Up Event'
        : ev.source === 'crisis'
          ? 'Castle Crisis'
          : ev.source === 'court'
            ? 'Court Drama'
            : ev.source === 'creature'
              ? creatureValence === 'positive'
                ? '✦ Creature Event · Favorable'
                : creatureValence === 'negative'
                  ? '⚡ Creature Event · Hostile'
                  : 'Creature Event'
              : `${capitalize(featured.cat || 'Spell')} Event`;

    const sourceBadgeStyle =
      ev.source === 'creature' && creatureValence === 'positive'
        ? 'style="color:var(--success)"'
        : ev.source === 'creature' && creatureValence === 'negative'
          ? 'style="color:var(--error)"'
          : '';

    const creatureMoodBannerPill =
      creatureActor && creatureLiveOp && creatureLiveMood
        ? `<button type="button" data-open-minion="${creatureActor.id}" data-card-preview="${esc(creatureActor.name)}" class="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] shadow-sm inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--primary)] transition" title="Inspect ${esc(creatureActor.name)}'s opinion breakdown">
            <span class="font-mono tabular-nums" style="color:${creatureLiveMood.color}">${fmtSigned(creatureLiveOp.score)}</span>
            <span class="text-[var(--muted-foreground)]">${esc(creatureLiveMood.label)}</span>
          </button>`
        : '';

    container.innerHTML = `
      <div class="art-frame h-32 sm:h-36 w-full border-b border-[var(--card-border)] cursor-help" data-card-preview="${esc(featured.name)}">
        ${renderCardArtInner(featured, 'event')}
        <div class="absolute top-2.5 left-4 z-10 flex items-center gap-1.5 flex-wrap">
          <span class="wing-badge" title="${esc(wingMeta.loreRole)}">
            <span aria-hidden="true">${wingMeta.icon}</span>
            <span>${esc(wingMeta.label)}</span>
          </span>
          ${creatureMoodBannerPill}
        </div>
        <div class="absolute inset-x-0 bottom-0 z-10 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-sm" ${sourceBadgeStyle}>${esc(sourceBadgeText)}</span>
            <span class="text-xs font-semibold truncate px-2 py-0.5 rounded bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-sm">${esc(featured.name)}</span>
          </div>
          <div class="flex items-center gap-1">${renderPips(featured.colors, featured.manaCost ?? null)}</div>
        </div>
      </div>
      <div class="p-5 space-y-4">
        <div>
          <h2 class="text-lg font-bold tracking-tight leading-snug">${formatRichText(ev.headline)}</h2>
          <p class="text-sm text-[var(--foreground)] leading-relaxed mt-2">${formatRichText(ev.body)}</p>
        </div>
        ${castPills ? `<div class="flex flex-wrap items-center gap-2"><span class="text-xs text-[var(--muted-foreground)]">Featuring:</span>${castPills}</div>` : ''}
        ${bodyFooter}
      </div>
    `;
  }

  function renderChronicle(): void {
    if (!state) return;
    const list = byId('chronicle-list');
    if (!list) return;
    if (state.chronicle.length === 0) {
      list.innerHTML = `<div class="text-xs text-[var(--muted-foreground)]">No entries yet.</div>`;
      return;
    }
    list.innerHTML = state.chronicle
      .map((item) => {
        const dotCol =
          item.tone === 'good'
            ? 'var(--success)'
            : item.tone === 'bad'
              ? 'var(--error)'
              : item.tone === 'warn'
                ? 'var(--warning)'
                : 'var(--muted-foreground)';
        return `<div class="flex items-start gap-2.5 p-2.5 rounded-lg bg-[var(--content)] border border-[var(--card-border)] text-xs">
          <span class="w-2 h-2 rounded-full mt-1.5 shrink-0" style="background:${dotCol}"></span>
          <div class="min-w-0 flex-1">
            <span class="font-mono font-semibold text-[var(--muted-foreground)] mr-1.5">T${item.turn}</span>
            <span>${formatRichText(item.text)}</span>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderSpellbook(): void {
    if (!state) return;
    const q = (byId<HTMLInputElement>('spell-search')?.value || '').trim().toLowerCase();
    const list = byId('spellbook-list');
    if (!list) return;
    const filtered = state.spells.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || (s.cat || '').includes(q),
    );
    list.innerHTML =
      filtered
        .map(
          (s) => `
        <div class="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-[var(--content)] border border-[var(--card-border)]">
          <div class="min-w-0 flex items-center gap-2.5 cursor-help" data-card-preview="${esc(s.name)}">
            <div class="art-frame w-11 h-8 rounded-md border border-[var(--border)] shrink-0">${renderCardArtInner(s, 'avatar')}</div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold truncate">${esc(s.name)}</span>
                <span class="flex items-center gap-0.5 shrink-0">${renderPips(s.colors, s.manaCost ?? null)}</span>
              </div>
              <div class="text-xs text-[var(--muted-foreground)]">${esc(capitalize(s.cat || 'Spell'))}${s.set ? ` · ${esc(s.set.toUpperCase())}${s.collectorNumber ? ` #${esc(s.collectorNumber)}` : ''}` : ''} · Triggered ${s.timesCast}×</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-open-printing="spell" data-printing-id="${esc(s.id)}" data-printing-name="${esc(s.name)}" class="text-xs px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer" title="Choose card printing / artwork">🎨</button>
            <button type="button" data-cast-spell="${s.id}" class="text-xs px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer">
              Cast Event
            </button>
          </div>
        </div>
      `,
        )
        .join('') || `<div class="text-xs text-[var(--muted-foreground)] p-3">No matching spells.</div>`;
    hydrateLoadedImages();
  }

  function renderMinionRoster(): void {
    if (!state) return;
    const q = (byId<HTMLInputElement>('minion-search')?.value || '').trim().toLowerCase();
    const sortBy = byId<HTMLSelectElement>('minion-sort')?.value || 'opinion_desc';

    document.querySelectorAll<HTMLElement>('.minion-filter').forEach((btn) => {
      const on = btn.dataset.filter === minionFilter;
      btn.style.background = on ? 'var(--primary)' : 'var(--content)';
      btn.style.color = on ? 'var(--primary-foreground)' : 'var(--foreground)';
      btn.style.borderColor = on ? 'var(--primary)' : 'var(--border)';
    });

    const enriched = state.minions.map((m) => ({
      minion: m,
      opinion: computeOpinion(m, state!.commander, state),
    }));

    const filtered = enriched.filter(({ minion, opinion }) => {
      if (minionFilter === 'sideboard') {
        if (!minion.sideboarded) return false;
      } else {
        if (minion.sideboarded) return false;
        if (minionFilter === 'loyal' && opinion.score < 40) return false;
        if (minionFilter === 'hostile' && opinion.score > -20) return false;
      }
      if (q) {
        const traitNames = [...minion.permTraits, ...minion.tempTraits.map((t) => t.id)]
          .map((id) => TRAITS[id]?.name?.toLowerCase() || '')
          .join(' ');
        if (
          !minion.name.toLowerCase().includes(q) &&
          !minion.types.toLowerCase().includes(q) &&
          !traitNames.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'opinion_desc') return b.opinion.score - a.opinion.score;
      if (sortBy === 'opinion_asc') return a.opinion.score - b.opinion.score;
      if (sortBy === 'power_desc') {
        const sA = getEffectiveStats(a.minion);
        const sB = getEffectiveStats(b.minion);
        if (sB.power.total !== sA.power.total) return sB.power.total - sA.power.total;
        if (sB.toughness.total !== sA.toughness.total) return sB.toughness.total - sA.toughness.total;
        return b.opinion.score - a.opinion.score;
      }
      return a.minion.name.localeCompare(b.minion.name);
    });

    const activeCount = state.minions.filter((m) => !m.sideboarded).length;
    const summaryPill = byId('roster-summary-pill');
    if (summaryPill) summaryPill.textContent = `${filtered.length} shown · ${activeCount} active`;

    const listEl = byId('minion-list');
    if (!listEl) return;
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="text-xs text-[var(--muted-foreground)] p-4 text-center">No minions match this filter.</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(({ minion, opinion }) => {
        const mood = opinionMoodLabel(opinion.score);
        const isPlotting = state!.plots.some((p) => p.leaderId === minion.id);
        const inGraveyard = isInGraveyard(minion);
        const allyCount = getAlliesForEntity(state!, minion.id).length;
        const rivalCount = getRivalsForEntity(state!, minion.id).length;
        const inCoalition = Boolean(getCoalitionForEntity(state!, minion.id));
        const barLeft = opinion.score >= 0 ? '50%' : `${50 + opinion.score / 2}%`;
        const barWidth = `${Math.abs(opinion.score) / 2}%`;
        const barColor =
          opinion.score >= 10
            ? 'var(--success)'
            : opinion.score <= -15
              ? 'var(--error)'
              : 'var(--warning)';
        const roleTag =
          minion.role === 'lieutenant'
            ? '★ Lt.'
            : minion.role === 'jester'
              ? '🎭 Jester'
              : minion.role === 'clamp_volunteer'
                ? '🪖 Clamp Vol.'
                : '';
        const cardBorderClass = inGraveyard
          ? 'border-dashed border-[var(--error)]/50 opacity-85'
          : 'border-[var(--border)]';

        return `<div data-open-minion="${minion.id}" class="rounded-xl border ${cardBorderClass} bg-[var(--content)] hover:border-[var(--primary)] p-2.5 space-y-2 cursor-pointer transition">
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-start gap-2.5 min-w-0" data-card-preview="${esc(minion.name)}">
              <div class="art-frame w-11 h-11 rounded-lg border border-[var(--border)] shrink-0">${renderCardArtInner(minion, 'avatar')}</div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-bold truncate">${esc(minion.name)}</span>
                  <span class="flex items-center gap-0.5 shrink-0">${renderPips(minion.colors, minion.manaCost)}</span>
                  ${roleTag ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)]">${roleTag}</span>` : ''}
                  ${inGraveyard ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] font-semibold" style="color:var(--error)">⚰️ Crypts</span>` : ''}
                  ${inCoalition ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] font-semibold" style="color:var(--error)">⚑ Coalition</span>` : ''}
                  ${rivalCount > 0 ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] font-semibold" style="color:var(--warning)">⚔️ ${rivalCount}</span>` : ''}
                  ${allyCount > 0 ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] font-semibold" style="color:var(--success)">🤝 ${allyCount}</span>` : ''}
                  ${isPlotting ? `<span class="text-xs px-1.5 py-0.5 rounded bg-[var(--secondary)] font-semibold" style="color:var(--error)">Plotting!</span>` : ''}
                </div>
                <div class="text-xs text-[var(--muted-foreground)] truncate">${esc(minion.types.replace(/^Legendary /, ''))}</div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-sm font-mono font-bold tabular-nums leading-none" style="color:${mood.color}">${fmtSigned(opinion.score)}</div>
              <div class="text-xs text-[var(--muted-foreground)] mt-0.5">${mood.label}</div>
            </div>
          </div>
          <div class="opinion-track">
            <div class="opinion-center-mark"></div>
            <div class="opinion-fill" style="left:${barLeft}; width:${barWidth}; background:${barColor};"></div>
          </div>
          <div class="flex items-end justify-between gap-2">
            <div class="flex flex-wrap gap-1 min-w-0">
              ${minion.permTraits.map((t) => renderTraitPill(t)).join('')}
              ${minion.tempTraits.map((t) => renderTraitPill(t.id, t.turns)).join('')}
            </div>
            <span class="pt-badge" data-pt-tip="${esc(minion.id)}">${renderPTNumbersHtml(minion)}</span>
          </div>
        </div>`;
      })
      .join('');
    hydrateLoadedImages();
  }

  function renderMinionModal(minionId: string): void {
    if (!state) return;
    const m = state.minions.find((x) => x.id === minionId);
    if (!m) {
      closeMinionModal();
      return;
    }
    const op = computeOpinion(m, state.commander, state);
    const mood = opinionMoodLabel(op.score);
    const graveyardTrait = m.tempTraits.find((t) => t.id === 'in_the_graveyard');

    const artBanner = byId('minion-modal-art-banner');
    if (artBanner) {
      artBanner.dataset.cardPreview = m.name;
      artBanner.style.cursor = 'help';
      const setLabel = m.set ? ` (${m.set.toUpperCase()})` : '';
      artBanner.innerHTML = `${renderCardArtInner(m, 'banner')}<button type="button" data-open-printing="minion" data-printing-id="${esc(m.id)}" data-printing-name="${esc(m.name)}" class="absolute top-2.5 left-3 z-20 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--card)]/90 border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] shadow-sm cursor-pointer transition" title="Choose card printing / artwork">🎨 Art${esc(setLabel)}</button>`;
    }
    const titleEl = byId('minion-modal-title');
    if (titleEl) {
      titleEl.dataset.cardPreview = m.name;
      titleEl.style.cursor = 'help';
      titleEl.textContent =
        m.name +
        (m.sideboarded
          ? ' (Sideboarded)'
          : graveyardTrait
            ? ' (In the Graveyard)'
            : '');
    }
    const modalPips = byId('minion-modal-pips');
    if (modalPips) modalPips.innerHTML = renderPips(m.colors, m.manaCost);
    const modalPtBadge = byId('minion-modal-pt-badge');
    if (modalPtBadge) {
      modalPtBadge.dataset.ptTip = m.id;
      modalPtBadge.innerHTML = renderPTNumbersHtml(m);
    }
    const modalType = byId('minion-modal-type');
    if (modalType) modalType.textContent = m.types;

    const scoreEl = byId('minion-modal-opinion-score');
    if (scoreEl) {
      scoreEl.textContent = fmtSigned(op.score);
      scoreEl.style.color = mood.color;
    }
    const moodEl = byId('minion-modal-mood-label');
    if (moodEl) {
      moodEl.textContent = `${mood.label}${op.raw !== op.score ? ` (raw ${fmtSigned(op.raw)}, clamped)` : ''}`;
    }

    const bar = byId('minion-modal-opinion-bar');
    if (bar) {
      bar.style.left = op.score >= 0 ? '50%' : `${50 + op.score / 2}%`;
      bar.style.width = `${Math.abs(op.score) / 2}%`;
      bar.style.background =
        op.score >= 10 ? 'var(--success)' : op.score <= -15 ? 'var(--error)' : 'var(--warning)';
    }

    const bdEl = byId('minion-modal-breakdown');
    if (bdEl) {
      bdEl.innerHTML = op.breakdown.length
        ? op.breakdown
            .map(
              (b) => `<div class="flex items-center justify-between gap-2 py-0.5 border-b border-[var(--card-border)] last:border-0">
            <span class="text-[var(--foreground)]">${formatRichText(b.label)}</span>
            <span class="font-mono font-semibold tabular-nums" style="color:${b.delta > 0 ? 'var(--success)' : 'var(--error)'}">${fmtSigned(b.delta)}</span>
          </div>`,
            )
            .join('')
        : `<div class="text-[var(--muted-foreground)] italic">Completely neutral — no modifiers yet.</div>`;
    }

    const statsEl = byId('minion-modal-stats');
    if (statsEl) {
      const graveyardBanner = graveyardTrait
        ? `<div class="mt-2 px-2.5 py-2 rounded-lg border border-dashed border-[var(--error)]/50 bg-[var(--card)] text-xs flex items-start gap-2">
            <span>⚰️</span>
            <div class="min-w-0">
              <div class="font-semibold" style="color:var(--error)">In the Graveyard (${graveyardTrait.turns}t remaining)</div>
              <div class="text-[var(--muted-foreground)]">Hit 0 toughness and tumbled into the Crypts. Active temporary modifiers were cleared, and they hold a grudge against ${esc(state.commander.name)}.</div>
            </div>
          </div>`
        : '';
      statsEl.innerHTML =
        renderPTStatCards(m, m.id, 'bg-[var(--card)]') +
        renderCreatureAbilityBadges(m) +
        graveyardBanner;
    }

    const traitsEl = byId('minion-modal-traits');
    if (traitsEl) {
      const permHtml = m.permTraits.length
        ? m.permTraits
            .map((t) => renderTraitPill(t, null, editingMinionTraits ? m.id : null))
            .join('')
        : `<span class="text-xs text-[var(--muted-foreground)] italic">No permanent traits</span>`;
      const tempHtml = m.tempTraits.map((t) => renderTraitPill(t.id, t.turns)).join('');
      traitsEl.innerHTML = permHtml + tempHtml;
    }
    const editMinionBtn = byId('btn-edit-minion-traits');
    if (editMinionBtn) {
      editMinionBtn.textContent = editingMinionTraits
        ? `Done (${m.permTraits.length}/${MAX_PERMANENT_TRAITS})`
        : 'Edit Traits';
      editMinionBtn.style.borderColor = editingMinionTraits ? 'var(--primary)' : 'var(--border)';
      editMinionBtn.style.background = editingMinionTraits ? 'var(--primary)' : 'var(--card)';
      editMinionBtn.style.color = editingMinionTraits ? 'var(--primary-foreground)' : 'var(--foreground)';
    }
    const minionEditorEl = byId('minion-trait-editor');
    if (minionEditorEl) {
      minionEditorEl.classList.toggle('hidden', !editingMinionTraits);
      if (editingMinionTraits) {
        minionEditorEl.innerHTML = renderTraitEditorHtml(m, m.id, minionTraitWarning);
      }
    }

    const peers = state.minions
      .filter((o) => o.id !== m.id && !o.sideboarded)
      .map((o) => ({ peer: o, score: computePairOpinion(m, o, state!.pairMods) }))
      .sort((a, b) => b.score - a.score);
    const best = peers[0];
    const worst = peers[peers.length - 1];
    const allies = getAlliesForEntity(state, m.id);
    const rivals = getRivalsForEntity(state, m.id);
    const coalition = getCoalitionForEntity(state, m.id);
    const canMediateOrStoke = state.ap > 0 && !m.sideboarded;

    const socialEl = byId('minion-modal-social');
    if (socialEl) {
      const coalitionHtml = coalition
        ? `<div class="p-2 rounded-lg border border-dashed border-[var(--error)]/60 bg-[var(--card)] text-xs space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold" style="color:var(--error)">⚑ ${esc(coalition.name)}</span>
              <span class="font-mono font-semibold" style="color:var(--error)">${Math.min(99, coalition.progress)}% mutiny</span>
            </div>
            <div class="text-[var(--muted-foreground)]">United with ${Math.max(0, coalition.memberIds.length - 1)} other hostile minions against ${esc(state.commander.name)}.</div>
          </div>`
        : '';

      const alliesHtml = allies.length
        ? `<div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--card-border)] space-y-1.5">
            <div class="text-xs font-semibold" style="color:var(--success)">🤝 Active Alliances (defend each other in Events)</div>
            <div class="flex flex-wrap gap-1.5">
              ${allies
                .map((ally) => {
                  const pScore = computePairOpinion(m, ally, state!.pairMods);
                  return `<button type="button" data-open-minion="${ally.id}" data-card-preview="${esc(ally.name)}" class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] cursor-pointer">
                    <span class="font-semibold">${esc(ally.name)}</span>
                    <span class="font-mono" style="color:var(--success)">${fmtSigned(pScore)}</span>
                  </button>`;
                })
                .join('')}
            </div>
          </div>`
        : '';

      const rivalsHtml = rivals.length
        ? `<div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--card-border)] space-y-2">
            <div class="text-xs font-semibold" style="color:var(--error)">⚔️ Active Rivalries (spawn petty-feud events)</div>
            ${rivals
              .map((rival) => {
                const pScore = computePairOpinion(m, rival, state!.pairMods);
                return `<div class="space-y-1 pt-1.5 border-t border-[var(--card-border)] first:border-0 first:pt-0">
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <button type="button" data-open-minion="${rival.id}" data-card-preview="${esc(rival.name)}" class="font-semibold hover:underline cursor-pointer truncate">${esc(rival.name)}</button>
                    <span class="font-mono font-semibold" style="color:var(--error)">${fmtSigned(pScore)}</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" data-mediate-pair="${m.id}::${rival.id}" ${canMediateOrStoke ? '' : 'disabled'} class="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">🕊️ Mediate</button>
                    <button type="button" data-stoke-pair="${m.id}::${rival.id}" ${canMediateOrStoke ? '' : 'disabled'} class="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">🔥 Stoke</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`
        : '';

      const worstAlreadyRival = worst ? rivals.some((r) => r.id === worst.peer.id) : false;

      socialEl.innerHTML = peers.length
        ? `
        ${coalitionHtml}
        ${alliesHtml}
        ${rivalsHtml}
        <div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--card-border)]">
          <div class="text-[var(--muted-foreground)]">Closest Buddy in the 99</div>
          <div class="flex items-center justify-between mt-0.5">
            <span class="font-semibold truncate card-ref" data-card-preview="${esc(best.peer.name)}">${esc(best.peer.name)}</span>
            <span class="font-mono font-semibold" style="color:var(--success)">${fmtSigned(best.score)}</span>
          </div>
        </div>
        ${
          worst && worst.peer.id !== best.peer.id
            ? `<div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--card-border)] space-y-1.5">
          <div class="text-[var(--muted-foreground)]">Biggest Rival in the 99</div>
          <div class="flex items-center justify-between mt-0.5">
            <span class="font-semibold truncate card-ref" data-card-preview="${esc(worst.peer.name)}">${esc(worst.peer.name)}</span>
            <span class="font-mono font-semibold" style="color:${worst.score < 0 ? 'var(--error)' : 'var(--muted-foreground)'}">${fmtSigned(worst.score)}</span>
          </div>
          ${
            !worstAlreadyRival
              ? `<div class="flex items-center gap-1.5 pt-1">
                  <button type="button" data-stoke-pair="${m.id}::${worst.peer.id}" ${canMediateOrStoke ? '' : 'disabled'} class="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">🔥 Stoke Rivalry</button>
                </div>`
              : ''
          }
        </div>`
            : ''
        }
      `
        : `<div class="text-[var(--muted-foreground)]">Only creature in the deck!</div>`;
    }

    const modalAp = byId('minion-modal-ap');
    if (modalAp) {
      modalAp.textContent =
        state.ap > 0 ? '1 optional move ready this turn' : 'Commander move used this turn';
    }
    const canAct = state.ap > 0 && !m.sideboarded;
    const actions: Array<{ id: MinionActionType; label: string; stat: string; hint: string }> = [
      { id: 'smooze', label: 'Smooze', stat: 'Charm & Favors', hint: 'Banter, gifts & loyalty' },
      { id: 'flex', label: 'Flex', stat: 'Duel & Discipline', hint: 'P/T brawl & Authority' },
      { id: 'scheme', label: 'Scheme', stat: 'Gossip & Intrigue', hint: 'Rumors & foil plots' },
    ];
    const actionsEl = byId('minion-modal-actions');
    if (actionsEl) {
      actionsEl.innerHTML = actions
        .map(
          (a) => `
        <button type="button" data-minion-action="${a.id}" data-minion-id="${m.id}" ${canAct ? '' : 'disabled'}
          class="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition">
          <div class="text-xs font-semibold">${a.label}</div>
          <div class="text-xs text-[var(--muted-foreground)]">${a.stat} · ${a.hint}</div>
        </button>
      `,
        )
        .join('');
    }

    const roleBtns: Array<{ role: CourtRole; label: string }> = [
      { role: 'lieutenant', label: '★ Make Lieutenant (+22 Op)' },
      { role: 'jester', label: '🎭 Make Court Jester (-Stress)' },
      { role: 'clamp_volunteer', label: '🪖 Skullclamp Volunteer' },
      ...(m.role ? [{ role: null as CourtRole, label: 'Clear Role' }] : []),
    ];
    const rolesContainer = byId('minion-modal-roles');
    if (rolesContainer) {
      rolesContainer.innerHTML = `
        ${
          !m.sideboarded
            ? roleBtns
                .map(
                  (rb) => `
          <button type="button" data-assign-role="${rb.role === null ? 'NONE' : rb.role}" data-minion-id="${m.id}"
            class="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] ${m.role === rb.role ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--content)]'} cursor-pointer">
            ${rb.label}
          </button>
        `,
                )
                .join('')
            : ''
        }
        <button type="button" data-toggle-sb="${m.id}"
          class="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)] text-[var(--secondary-foreground)] cursor-pointer">
          ${m.sideboarded ? '↩ Return from Sideboard' : 'Bench to Sideboard'}
        </button>
        <button type="button" data-move-to-spell="${m.id}"
          class="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
          title="If this card is not a Creature/Summon spell, move it into your Spellbook event pool">
          Not a Creature? → Spellbook
        </button>
      `;
    }

    byId('minion-modal')?.classList.remove('hidden');
  }

  function closeMinionModal(): void {
    inspectedMinionId = null;
    editingMinionTraits = false;
    minionTraitWarning = null;
    hideCardPreview();
    byId('minion-modal')?.classList.add('hidden');
  }

  /* =========================================================================
     TOOLTIPS & ORIGINAL MAGIC CARD HOVER PREVIEW
     ========================================================================= */
  const tooltipEl = byId('tooltip');
  const cardPreviewEl = byId('card-preview-popover');
  let activePreviewCardName: string | null = null;

  function positionPopover(el: HTMLElement, x: number, y: number, offset = 16): void {
    const pad = 12;
    const rect = el.getBoundingClientRect();
    const w = rect.width || 244;
    const h = rect.height || 340;
    let left = x + offset;
    let top = y - Math.round(h * 0.28);
    if (left + w > window.innerWidth - pad) left = Math.max(pad, x - w - offset);
    if (top + h > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - h - pad);
    if (top < pad) top = pad;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function showTooltip(html: string, x: number, y: number): void {
    if (!tooltipEl) return;
    hideCardPreview();
    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove('hidden');
    const pad = 12;
    const rect = tooltipEl.getBoundingClientRect();
    let left = x + 14;
    let top = y + 14;
    if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, x - rect.width - 14);
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, y - rect.height - 14);
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function hideTooltip(): void {
    tooltipEl?.classList.add('hidden');
  }

  function showCardPreview(
    cardName: string,
    x: number,
    y: number,
    overrideImgUrl?: string,
  ): void {
    if (!cardName || !cardPreviewEl) return;
    hideTooltip();
    const previewKey = overrideImgUrl ? `${cardName}::${overrideImgUrl}` : cardName;
    if (activePreviewCardName !== previewKey) {
      activePreviewCardName = previewKey;
      const meta = findCardMetaByName(cardName);
      const explicitPrintingImg =
        overrideImgUrl ||
        (meta?.imageUrl && (meta.scryfallId || meta.set || meta.collectorNumber)
          ? meta.imageUrl
          : null);
      const inlined = !explicitPrintingImg
        ? inlinedImages.get(`normal:${cardName.toLowerCase()}`)
        : null;
      if (explicitPrintingImg) {
        const alreadyLoaded = loadedCardUrls.has(explicitPrintingImg);
        cardPreviewEl.innerHTML = `${renderFallbackCardFrame(meta)}<img src="${esc(explicitPrintingImg)}" alt="${esc(cardName)}" decoding="async" referrerpolicy="no-referrer" class="card-preview-img${alreadyLoaded ? ' loaded' : ''}" />`;
        hydrateLoadedImages(cardPreviewEl);
      } else if (inlined) {
        cardPreviewEl.innerHTML = `${renderFallbackCardFrame(meta)}<img src="${esc(inlined)}" alt="${esc(cardName)}" decoding="async" class="card-preview-img loaded" />`;
      } else if (apiAvailable !== false) {
        cardPreviewEl.innerHTML = renderFallbackCardFrame(meta);
        void detectApiAvailability().then((hasApi) => {
          if (signal.aborted || activePreviewCardName !== previewKey || !cardPreviewEl) return;
          if (!hasApi) {
            const direct = getDirectScryfallImageUrl(cardName, 'normal', meta?.imageUrl);
            cardPreviewEl.innerHTML = `${renderFallbackCardFrame(meta)}<img src="${esc(direct)}" alt="${esc(cardName)}" decoding="async" referrerpolicy="no-referrer" class="card-preview-img" />`;
            hydrateLoadedImages(cardPreviewEl);
            return;
          }
          void fetchInlinedImages([cardName], 'normal').then(() => {
            if (signal.aborted || activePreviewCardName !== previewKey || !cardPreviewEl) return;
            const loadedDataUrl = inlinedImages.get(`normal:${cardName.toLowerCase()}`);
            if (loadedDataUrl) {
              cardPreviewEl.innerHTML = `${renderFallbackCardFrame(meta)}<img src="${esc(loadedDataUrl)}" alt="${esc(cardName)}" decoding="async" class="card-preview-img loaded" />`;
            }
          });
        });
      } else {
        const sources = getFullCardImageSources(cardName);
        const alreadyLoaded = Boolean(sources.src && loadedCardUrls.has(sources.src));
        const refAttr = sources.src.startsWith('http') ? ' referrerpolicy="no-referrer"' : '';
        const imgTag = `<img src="${esc(sources.src)}" alt="${esc(cardName)}" decoding="async"${refAttr} class="card-preview-img${alreadyLoaded ? ' loaded' : ''}" />`;
        cardPreviewEl.innerHTML = `${renderFallbackCardFrame(meta)}${imgTag}`;
        hydrateLoadedImages(cardPreviewEl);
      }
    }
    cardPreviewEl.classList.remove('hidden');
    positionPopover(cardPreviewEl, x, y, 18);
  }

  function hideCardPreview(): void {
    activePreviewCardName = null;
    cardPreviewEl?.classList.add('hidden');
  }

  /* =========================================================================
     SIMULATION WRAPPERS & DECK IMPORTER
     ========================================================================= */
  async function enrichActiveDeckArt(targetState: GameState, gen: number): Promise<void> {
    const cardsToEnrich: ClassifiedCard[] = [];
    const pushIfMissing = (c: { name: string; cat?: ClassifiedCard['cat']; colors: ManaColor[]; types: string; artUrl?: string | null; imageUrl?: string | null; manaCost?: string | null }) => {
      if (c.artUrl && c.imageUrl) return;
      cardsToEnrich.push({
        name: c.name,
        cat: c.cat ?? 'creature',
        colors: c.colors,
        types: c.types,
        cmdr: c.name === targetState.commander.name,
        artUrl: c.artUrl ?? null,
        imageUrl: c.imageUrl ?? null,
        manaCost: c.manaCost ?? null,
        stats: null,
        traits: null,
      });
    };

    pushIfMissing({ ...targetState.commander, cat: 'creature' });
    for (const m of targetState.minions) pushIfMissing({ ...m, cat: 'creature' });
    for (const s of targetState.spells) pushIfMissing(s);

    const hasApi = await detectApiAvailability();
    if (signal.aborted || gen !== enrichmentGeneration || state !== targetState) return;

    try {
      if (cardsToEnrich.length > 0) {
        const res = await tryEnrichWithScryfall(cardsToEnrich, {
          apiEndpoint: hasApi ? './api/cards/collection' : undefined,
          timeoutMs: 6000,
        });
        if (signal.aborted || gen !== enrichmentGeneration || state !== targetState) return;

        if (res.enrichedCount > 0) {
          const byName = new Map<string, ClassifiedCard>();
          for (const c of res.cards) {
            byName.set(c.name.toLowerCase(), c);
          }
          const applyCardArt = (card: {
            name: string;
            artUrl: string | null;
            imageUrl?: string | null;
            manaCost?: string | null;
            cmc?: number | null;
            oracleText?: string | null;
            keywords?: string[];
            abilityTags?: CreatureAbilityTag[];
            statArchetype?: CreatureStatArchetype | null;
            baseStats?: Stats;
            printedPower?: string | null;
            printedToughness?: string | null;
            types?: string;
          }) => {
            const hit = byName.get(card.name.toLowerCase());
            if (!hit) return;
            if (hit.artUrl) card.artUrl = hit.artUrl;
            if (hit.imageUrl) card.imageUrl = hit.imageUrl;
            if (hit.manaCost && !card.manaCost) card.manaCost = hit.manaCost;
            if (hit.cmc !== undefined && hit.cmc !== null) card.cmc = hit.cmc;
            if (hit.oracleText) card.oracleText = hit.oracleText;
            if (hit.keywords && hit.keywords.length > 0) card.keywords = [...hit.keywords];
            if (hit.abilityTags && hit.abilityTags.length > 0) card.abilityTags = [...hit.abilityTags];
            if (hit.statArchetype) card.statArchetype = hit.statArchetype;
            if (card.baseStats && hit.stats) {
              card.baseStats = { ...hit.stats };
              if (hit.printedPower !== undefined) card.printedPower = hit.printedPower;
              if (hit.printedToughness !== undefined) card.printedToughness = hit.printedToughness;
            }
            if (hit.types && card.types && card.types.length < hit.types.length) {
              card.types = hit.types;
            }
          };

          applyCardArt(targetState.commander);
          for (const m of targetState.minions) applyCardArt(m);
          for (const s of targetState.spells) applyCardArt(s);
          if (targetState.currentEvent?.spell) applyCardArt(targetState.currentEvent.spell);
          if (targetState.currentEvent?.featuredCard) applyCardArt(targetState.currentEvent.featuredCard);
        }
      }

      if (hasApi) {
        // Prioritize immediately visible cards first (Commander, active event, minions, then remaining spells)
        const orderedNames: string[] = [];
        const seen = new Set<string>();
        const addName = (name?: string | null) => {
          if (!name) return;
          const low = name.toLowerCase();
          if (seen.has(low) || inlinedImages.has(`art_crop:${low}`)) return;
          seen.add(low);
          orderedNames.push(name);
        };

        addName(targetState.commander.name);
        addName(targetState.currentEvent?.featuredCard?.name ?? targetState.currentEvent?.spell?.name);
        for (const m of targetState.minions) addName(m.name);
        for (const s of targetState.spells) addName(s.name);

        isEnrichingDeck = false;
        const chunkSize = 14;
        for (let i = 0; i < orderedNames.length; i += chunkSize) {
          const chunk = orderedNames.slice(i, i + chunkSize);
          const loaded = await fetchInlinedImages(chunk, 'art_crop');
          if (signal.aborted || gen !== enrichmentGeneration || state !== targetState) return;
          if (loaded > 0) renderAll();
        }
      }
    } finally {
      if (!signal.aborted && gen === enrichmentGeneration && state === targetState) {
        isEnrichingDeck = false;
        if (isViewingSavedReign) {
          persistCurrentReign({ syncServer: false });
        }
        renderAll();
      }
    }
  }

  /* =========================================================================
     CAMPAIGN SAVE / LOAD (localStorage + optional API sync) & CHRONICLE EXPORT
     ========================================================================= */
  function readSavedReignRaw(): SerializedCampaignState | null {
    try {
      const raw = localStorage.getItem(STORAGE_SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') return null;
      const candidate = parsed as Partial<SerializedCampaignState>;
      if (
        typeof candidate.deckName !== 'string' ||
        typeof candidate.turn !== 'number' ||
        !candidate.commander?.name
      ) {
        return null;
      }
      return candidate as SerializedCampaignState;
    } catch {
      return null;
    }
  }

  function renderDeckSelector(selectedKey?: string | null, customCommanderName?: string): void {
    const sel = byId<HTMLSelectElement>('preset-select');
    if (!sel) return;
    const targetKey = selectedKey ?? activePresetKey ?? 'krenko';

    sel.innerHTML = '';

    const defaultGroup = document.createElement('optgroup');
    defaultGroup.label = 'Default Decks';
    for (const [key, preset] of Object.entries(PRESET_DECKS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `Deck: ${preset.commander}`;
      defaultGroup.appendChild(opt);
    }
    sel.appendChild(defaultGroup);

    if (savedDecks.length > 0) {
      const savedGroup = document.createElement('optgroup');
      savedGroup.label = `Saved Decks (${savedDecks.length})`;
      for (const deck of savedDecks) {
        const opt = document.createElement('option');
        opt.value = toSavedDeckSelectValue(deck.id);
        opt.textContent = `★ ${deck.name}`;
        savedGroup.appendChild(opt);
      }
      sel.appendChild(savedGroup);
    }

    const matchingOpt = [...sel.options].find((o) => o.value === targetKey);
    if (matchingOpt) {
      sel.value = targetKey;
      return;
    }

    if (targetKey === '__custom__' || customCommanderName) {
      const customOpt = document.createElement('option');
      customOpt.value = '__custom__';
      customOpt.textContent = `Custom: ${customCommanderName || state?.commander.name || 'Deck'}`;
      sel.appendChild(customOpt);
      sel.value = '__custom__';
      return;
    }

    sel.value = Object.keys(PRESET_DECKS)[0] || 'krenko';
  }

  function syncPresetSelect(presetKey: string | null, commanderName: string): void {
    renderDeckSelector(presetKey, commanderName);
  }

  function renderSavedDecksManager(): void {
    const section = byId('saved-decks-section');
    const countEl = byId('saved-decks-count');
    const listEl = byId('saved-decks-list');
    if (!section || !listEl) return;

    if (savedDecks.length === 0) {
      section.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }

    section.classList.remove('hidden');
    if (countEl) {
      countEl.textContent = `${savedDecks.length} saved`;
    }

    listEl.innerHTML = savedDecks
      .map((deck) => {
        const isActive = activePresetKey === toSavedDeckSelectValue(deck.id);
        const pipsHtml = renderPips(normalizeHeraldicColors(deck.commander.colors), null);
        return `<div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border ${isActive ? 'border-[var(--primary)]' : 'border-[var(--border)]'} bg-[var(--content)] text-xs">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-semibold truncate">${esc(deck.name)}</span>
              <span class="flex items-center gap-0.5 shrink-0">${pipsHtml}</span>
            </div>
            <div class="text-[11px] text-[var(--muted-foreground)] mt-0.5 truncate">
              Commander: <span class="card-ref" data-card-preview="${esc(deck.commander.name)}">${esc(deck.commander.name)}</span> · ${deck.creatures.length} minions · ${deck.spells.length} spells
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-load-saved-deck="${esc(deck.id)}" class="text-xs font-medium px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--primary)] cursor-pointer transition">
              ${isActive ? 'Restart' : 'Play'}
            </button>
            <button type="button" data-delete-saved-deck="${esc(deck.id)}" title="Remove saved deck" class="text-xs px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--error)] hover:border-[var(--error)] cursor-pointer transition">
              ✕
            </button>
          </div>
        </div>`;
      })
      .join('');
  }

  async function hydrateSavedDecksFromServer(): Promise<void> {
    if (apiAvailable !== true || signal.aborted) return;
    try {
      const resp = await fetch('./api/decks', { signal });
      if (!resp.ok) return;
      const json = (await resp.json()) as { decks?: SavedDeck[] };
      const serverDecks = Array.isArray(json.decks) ? json.decks : [];
      const localDecks = readLocalSavedDecks();
      const serverIds = new Set(serverDecks.map((d) => d.id));
      const merged = mergeSavedDecks(localDecks, serverDecks);
      savedDecks = merged;
      writeLocalSavedDecks(merged);

      // Push any local-only decks up to SQLite so browser and server stay in sync
      for (const localOnly of localDecks) {
        if (!serverIds.has(localOnly.id)) {
          void fetch('./api/decks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: localOnly.id,
              name: localOnly.name,
              commander: localOnly.commander,
              creatures: localOnly.creatures,
              spells: localOnly.spells,
            }),
            signal,
          }).catch(() => {
            // Ignore transient sync error
          });
        }
      }

      if (!signal.aborted) {
        renderDeckSelector(activePresetKey, state?.commander.name);
        renderSavedDecksManager();
      }
    } catch {
      // Ignore unreachable server
    }
  }

  function saveDeckToLibrary(deck: SavedDeck): void {
    savedDecks = upsertLocalSavedDeck(deck);
    renderDeckSelector(toSavedDeckSelectValue(deck.id), deck.commander.name);
    renderSavedDecksManager();

    if (apiAvailable === true) {
      void fetch('./api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: deck.id,
          name: deck.name,
          commander: deck.commander,
          creatures: deck.creatures,
          spells: deck.spells,
        }),
        signal,
      }).catch(() => {
        // Local copy already persisted
      });
    }
  }

  function deleteDeckFromLibrary(deckId: string): void {
    const existing = savedDecks.find((d) => d.id === deckId);
    savedDecks = removeLocalSavedDeck(deckId);
    if (activePresetKey === toSavedDeckSelectValue(deckId)) {
      activePresetKey = '__custom__';
    }
    renderDeckSelector(activePresetKey, state?.commander.name);
    renderSavedDecksManager();

    if (apiAvailable === true) {
      void fetch(`./api/decks/${encodeURIComponent(deckId)}`, {
        method: 'DELETE',
        signal,
      }).catch(() => {
        // Local delete already applied
      });
    }

    if (existing) {
      showFeedbackBox(`Removed "${existing.name}" from your Saved Decks.`, 'neutral');
    }
  }

  function loadSavedDeck(deckId: string): boolean {
    const deck = savedDecks.find((d) => d.id === deckId);
    if (!deck) return false;
    activePresetKey = toSavedDeckSelectValue(deck.id);
    renderDeckSelector(activePresetKey, deck.commander.name);
    closeImportModal();
    startNewSimulation(
      createInitialState(deck.name, deck.commander, deck.creatures, deck.spells),
      { autoSave: true },
    );
    showFeedbackBox(
      `Loaded saved deck "${deck.name}" with ${deck.creatures.length} Court minions and ${deck.spells.length} Spell Events!`,
      'good',
    );
    return true;
  }

  function syncSaveControls(): void {
    const saved = readSavedReignRaw();
    const resumeBtn = byId<HTMLButtonElement>('btn-resume-save');
    const resumeLabel = byId('btn-resume-save-label');
    const resetBtn = byId<HTMLButtonElement>('btn-reset-save');
    const shareBtn = byId<HTMLButtonElement>('btn-share-chronicle');

    if (shareBtn) {
      shareBtn.classList.toggle('hidden', apiAvailable !== true);
    }

    if (!saved) {
      resumeBtn?.classList.add('hidden');
      resetBtn?.classList.add('hidden');
      return;
    }

    if (resumeBtn) {
      resumeBtn.classList.remove('hidden');
      resumeBtn.title = `Resume saved reign: Turn ${saved.turn} — ${saved.commander.name} (${saved.deckName})`;
      resumeBtn.style.borderColor = !isViewingSavedReign ? 'var(--primary)' : 'var(--border)';
      resumeBtn.style.color = !isViewingSavedReign ? 'var(--primary)' : 'var(--foreground)';
    }
    if (resumeLabel) {
      resumeLabel.textContent = !isViewingSavedReign
        ? `Resume Last Reign (T${saved.turn})`
        : `Resume Last Reign`;
    }
    if (resetBtn) {
      resetBtn.classList.remove('hidden');
    }
  }

  function scheduleServerCampaignSync(serialized: SerializedCampaignState): void {
    if (apiAvailable !== true) return;
    if (serverSaveTimer) clearTimeout(serverSaveTimer);
    serverSaveTimer = setTimeout(() => {
      serverSaveTimer = null;
      if (signal.aborted || apiAvailable !== true) return;
      let existingId: string | undefined;
      try {
        existingId = localStorage.getItem(STORAGE_CAMPAIGN_ID_KEY) || undefined;
      } catch {
        existingId = undefined;
      }
      void fetch('./api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: existingId,
          deckName: serialized.deckName,
          commanderName: serialized.commander.name,
          turn: serialized.turn,
          state: serialized,
        }),
        signal,
      })
        .then(async (resp) => {
          if (!resp.ok) return;
          const json = (await resp.json()) as { campaign?: { id?: string } };
          if (json.campaign?.id) {
            try {
              localStorage.setItem(STORAGE_CAMPAIGN_ID_KEY, json.campaign.id);
            } catch {
              // Ignore storage quota errors
            }
          }
        })
        .catch(() => {
          // Non-blocking best-effort server persistence
        });
    }, 1200);
  }

  function persistCurrentReign(options: { syncServer?: boolean } = {}): void {
    if (!state) return;
    const serialized = serializeGameState(state, { presetKey: activePresetKey });
    try {
      localStorage.setItem(STORAGE_SAVE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore private browsing or storage quota errors
    }
    isViewingSavedReign = true;
    syncSaveControls();
    if (options.syncServer !== false) {
      scheduleServerCampaignSync(serialized);
    }
  }

  function resumeSavedReign(silent = false): boolean {
    const raw = readSavedReignRaw();
    if (!raw) return false;
    const restored = deserializeGameState(raw);
    if (!restored) return false;
    activePresetKey = restored.presetKey;
    isViewingSavedReign = true;
    syncPresetSelect(restored.presetKey, restored.state.commander.name);
    startNewSimulation(restored.state, { autoSave: false, keepSavedFlag: true });
    if (!silent) {
      showFeedbackBox(
        `Resumed saved reign: Turn ${restored.state.turn} with ${restored.state.commander.name} (${restored.state.deckName}).`,
        'good',
      );
    }
    return true;
  }

  function resetSavedReign(): void {
    if (serverSaveTimer) {
      clearTimeout(serverSaveTimer);
      serverSaveTimer = null;
    }
    let storedId: string | null = null;
    try {
      storedId = localStorage.getItem(STORAGE_CAMPAIGN_ID_KEY);
      localStorage.removeItem(STORAGE_SAVE_KEY);
      localStorage.removeItem(STORAGE_CAMPAIGN_ID_KEY);
    } catch {
      // Ignore storage errors
    }
    if (storedId && apiAvailable === true) {
      void fetch(`./api/campaigns/${encodeURIComponent(storedId)}`, {
        method: 'DELETE',
        signal,
      }).catch(() => {
        // Ignore network errors
      });
    }
    isViewingSavedReign = false;
    const selVal = byId<HTMLSelectElement>('preset-select')?.value || 'krenko';
    const savedId = parseSavedDeckSelectValue(selVal);
    if (savedId && loadSavedDeck(savedId)) {
      syncSaveControls();
      showFeedbackBox('Saved reign cleared. Started a fresh Turn 1 reign!', 'neutral');
      return;
    }
    const nextKey = selVal === '__custom__' ? 'krenko' : selVal;
    syncPresetSelect(nextKey, '');
    loadPreset(nextKey);
    syncSaveControls();
    showFeedbackBox('Saved reign cleared. Started a fresh Turn 1 reign!', 'neutral');
  }

  async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to legacy textarea copy
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function flashButtonLabel(btn: HTMLElement | null, tempLabel: string, durationMs = 2000): void {
    if (!btn) return;
    const orig = btn.dataset.origLabel || btn.textContent || '';
    btn.dataset.origLabel = orig;
    btn.textContent = tempLabel;
    setTimeout(() => {
      if (!signal.aborted && btn.textContent === tempLabel) {
        btn.textContent = orig;
      }
    }, durationMs);
  }

  async function handleCopyChronicleRecap(): Promise<void> {
    if (!state) return;
    const md = formatChronicleMarkdown(state, { shareUrl: lastSharedUrl });
    const copied = await copyTextToClipboard(md);
    const btn = byId('btn-copy-chronicle');
    if (copied) {
      flashButtonLabel(btn, '✓ Copied for Discord!');
    } else {
      flashButtonLabel(btn, 'Copy failed');
    }
  }

  function renderChronicleShareBanner(url: string): void {
    const banner = byId('chronicle-share-banner');
    if (!banner) return;
    banner.innerHTML = `
      <div class="min-w-0 flex-1 flex items-center gap-1.5">
        <span style="color:var(--success)">✓</span>
        <span class="text-[var(--muted-foreground)] shrink-0">Share link ready:</span>
        <a href="${esc(url)}" class="text-[var(--link)] hover:underline truncate font-mono">${esc(url)}</a>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-copy-share-url="${esc(url)}" class="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer">Copy URL</button>
        <button type="button" data-dismiss-share-banner class="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer px-1">✕</button>
      </div>
    `;
    banner.classList.remove('hidden');
  }

  async function handleShareChronicleLink(): Promise<void> {
    if (!state || state.chronicle.length === 0) return;
    const btn = byId<HTMLButtonElement>('btn-share-chronicle');
    if (btn) btn.disabled = true;
    try {
      const resp = await fetch('./api/chronicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckName: state.deckName,
          commanderName: state.commander.name,
          turns: state.turn,
          entries: state.chronicle.slice(0, 200),
        }),
        signal,
      });
      if (!resp.ok) {
        flashButtonLabel(btn, 'Share failed');
        return;
      }
      const json = (await resp.json()) as { chronicle?: { id?: string } };
      const id = json.chronicle?.id;
      if (!id) {
        flashButtonLabel(btn, 'Share failed');
        return;
      }
      const url = `${window.location.origin}${window.location.pathname}?chronicle=${encodeURIComponent(id)}`;
      lastSharedUrl = url;
      await copyTextToClipboard(url);
      renderChronicleShareBanner(url);
      flashButtonLabel(btn, '✓ Link Copied!');
    } catch {
      flashButtonLabel(btn, 'Share unavailable');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function closeSharedChronicleModal(): void {
    activeSharedChronicle = null;
    hideCardPreview();
    byId('shared-chronicle-modal')?.classList.add('hidden');
  }

  function renderSharedChronicleModal(chronicle: SharedChronicleData): void {
    activeSharedChronicle = chronicle;
    const titleEl = byId('shared-chronicle-title');
    if (titleEl) titleEl.textContent = `${chronicle.commanderName} — ${chronicle.deckName}`;
    const metaEl = byId('shared-chronicle-meta');
    if (metaEl) {
      metaEl.textContent = `Turn ${chronicle.turns} · ${chronicle.entries.length} recorded chronicle entries`;
    }
    const listEl = byId('shared-chronicle-list');
    if (listEl) {
      listEl.innerHTML = chronicle.entries
        .map((item) => {
          const dotCol =
            item.tone === 'good'
              ? 'var(--success)'
              : item.tone === 'bad'
                ? 'var(--error)'
                : item.tone === 'warn'
                  ? 'var(--warning)'
                  : 'var(--muted-foreground)';
          return `<div class="flex items-start gap-2.5 p-2.5 rounded-lg bg-[var(--content)] border border-[var(--card-border)] text-xs">
            <span class="w-2 h-2 rounded-full mt-1.5 shrink-0" style="background:${dotCol}"></span>
            <div class="min-w-0 flex-1">
              <span class="font-mono font-semibold text-[var(--muted-foreground)] mr-1.5">T${item.turn}</span>
              <span>${formatRichText(item.text)}</span>
            </div>
          </div>`;
        })
        .join('');
    }
    byId('shared-chronicle-modal')?.classList.remove('hidden');
  }

  async function loadSharedChronicleFromUrl(): Promise<void> {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('chronicle')?.trim();
    if (!id) return;
    const hasApi = await detectApiAvailability();
    if (!hasApi || signal.aborted) return;
    try {
      const resp = await fetch(`./api/chronicles/${encodeURIComponent(id)}`, { signal });
      if (!resp.ok) return;
      const json = (await resp.json()) as { chronicle?: SharedChronicleData };
      if (json.chronicle && Array.isArray(json.chronicle.entries)) {
        renderSharedChronicleModal(json.chronicle);
      }
    } catch {
      // Ignore unreachable chronicle fetch
    }
  }

  function closeCastleModal(): void {
    castleModalOpen = false;
    hideCardPreview();
    hideTooltip();
    byId('castle-modal')?.classList.add('hidden');
  }

  function openCastleModal(): void {
    if (!state) return;
    hideTooltip();
    castleModalOpen = true;
    renderCastleModal();
    byId('castle-modal')?.classList.remove('hidden');
  }

  function renderCastleModal(): void {
    if (!state) return;
    const cmdr = state.commander;
    const status = computeReignStatus(state);
    const wings = computeCastleWings(state);
    const tierCol = reignTierColor(status.tier);

    const crestEl = byId('castle-modal-crest');
    if (crestEl) {
      crestEl.innerHTML = renderCommanderCrestSVG(cmdr, status, 'modal');
    }
    const titleEl = byId('castle-modal-title');
    if (titleEl) titleEl.textContent = status.houseTitle;
    const pipsEl = byId('castle-modal-pips');
    if (pipsEl) {
      pipsEl.innerHTML = renderPips(normalizeHeraldicColors(cmdr.colors), null);
    }
    const subtitleEl = byId('castle-modal-subtitle');
    if (subtitleEl) {
      subtitleEl.innerHTML = `${esc(status.castleFlavor)} · ${esc(status.emblem.label)} · <span class="card-ref" data-card-preview="${esc(cmdr.name)}">${esc(cmdr.name)}</span>`;
    }

    const reignEl = byId('castle-modal-reign');
    if (reignEl) {
      const totalActive = Math.max(1, status.activeMinions);
      const pctAdoring = Math.round((status.adoringCount / totalActive) * 100);
      const pctWarm = Math.round((status.warmCount / totalActive) * 100);
      const pctNeutral = Math.round((status.neutralCount / totalActive) * 100);
      const pctHostile = Math.max(0, 100 - pctAdoring - pctWarm - pctNeutral);

      reignEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-[11px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Reign Standing</div>
            <div class="text-sm font-bold flex items-center gap-2 mt-0.5">
              <span class="inline-block w-2.5 h-2.5 rounded-full shrink-0" style="background:${tierCol}"></span>
              <span style="color:${tierCol}">${esc(status.label)}</span>
            </div>
          </div>
          <span class="text-xs font-mono px-2 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)] border border-[var(--border)]">Turn ${state.turn}</span>
        </div>
        <p class="text-xs text-[var(--muted-foreground)]">${esc(status.summary)}</p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div class="rounded-lg bg-[var(--card)] border border-[var(--card-border)] px-2.5 py-2">
            <div class="text-[11px] text-[var(--muted-foreground)]">Authority</div>
            <div class="text-sm font-mono font-bold tabular-nums">${state.authority}<span class="text-[11px] font-normal text-[var(--muted-foreground)]">/100</span></div>
          </div>
          <div class="rounded-lg bg-[var(--card)] border border-[var(--card-border)] px-2.5 py-2">
            <div class="text-[11px] text-[var(--muted-foreground)]">Stress</div>
            <div class="text-sm font-mono font-bold tabular-nums">${state.stress}<span class="text-[11px] font-normal text-[var(--muted-foreground)]">/85 break</span></div>
          </div>
          <div class="rounded-lg bg-[var(--card)] border border-[var(--card-border)] px-2.5 py-2">
            <div class="text-[11px] text-[var(--muted-foreground)]">Deck Mood</div>
            <div class="text-sm font-mono font-bold tabular-nums" style="color:${status.avgOpinion >= 15 ? 'var(--success)' : status.avgOpinion <= -15 ? 'var(--error)' : 'var(--foreground)'}">${fmtSigned(status.avgOpinion)}</div>
          </div>
          <div class="rounded-lg bg-[var(--card)] border border-[var(--card-border)] px-2.5 py-2">
            <div class="text-[11px] text-[var(--muted-foreground)]">Active Plots</div>
            <div class="text-sm font-mono font-bold tabular-nums" style="color:${status.plotCount > 0 ? 'var(--error)' : 'var(--foreground)'}">${status.plotCount}</div>
          </div>
        </div>
        <div class="space-y-1 pt-1">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
            <span>Court Loyalty (${status.activeMinions} active${status.sideboardedMinions ? `, ${status.sideboardedMinions} benched` : ''})</span>
            <span class="font-mono">
              <span style="color:var(--success)">${status.adoringCount} adoring</span> ·
              <span>${status.warmCount} warm</span> ·
              <span>${status.neutralCount} neutral</span> ·
              <span style="color:${status.hostileCount > 0 ? 'var(--error)' : 'var(--muted-foreground)'}">${status.hostileCount} hostile</span>
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--secondary)] overflow-hidden flex">
            ${status.adoringCount ? `<div style="width:${pctAdoring}%; background:var(--success)"></div>` : ''}
            ${status.warmCount ? `<div style="width:${pctWarm}%; background:var(--chart-2)"></div>` : ''}
            ${status.neutralCount ? `<div style="width:${pctNeutral}%; background:var(--muted-foreground); opacity:0.45"></div>` : ''}
            ${status.hostileCount ? `<div style="width:${pctHostile}%; background:var(--error)"></div>` : ''}
          </div>
        </div>
      `;
    }

    const totalCards = 1 + state.minions.length + state.spells.length;
    const totalEl = byId('castle-modal-card-total');
    if (totalEl) totalEl.textContent = `${totalCards} tracked cards`;

    const wingsEl = byId('castle-modal-wings');
    if (wingsEl) {
      const coreWingIds = new Set(['throne', 'court', 'library', 'treasury']);
      const visibleWings = wings.filter((w) => w.cards.length > 0 || coreWingIds.has(w.id));
      const emptyWings = wings.filter((w) => w.cards.length === 0 && !coreWingIds.has(w.id));

      const wingCardsHtml = visibleWings
        .map((wing) => {
          const previewCards = wing.cards.slice(0, 8);
          const remaining = wing.cards.length - previewCards.length;
          const chipsHtml = previewCards.length
            ? previewCards
                .map((c) => {
                  const actionAttr =
                    c.kind === 'minion'
                      ? `data-open-minion="${esc(c.id)}"`
                      : c.kind === 'spell'
                        ? `data-cast-spell="${esc(c.id)}"`
                        : '';
                  const tag = actionAttr ? 'button type="button"' : 'span';
                  const closeTag = actionAttr ? 'button' : 'span';
                  const hoverStyle = actionAttr
                    ? 'hover:border-[var(--primary)] cursor-pointer'
                    : 'cursor-help';
                  return `<${tag} ${actionAttr} data-card-preview="${esc(c.name)}" class="text-[11px] px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] ${hoverStyle} transition truncate max-w-full">${esc(c.name)}</${closeTag}>`;
                })
                .join('') +
              (remaining > 0
                ? `<span class="text-[11px] px-1.5 py-0.5 text-[var(--muted-foreground)] font-mono">+${remaining} more</span>`
                : '')
            : `<span class="text-[11px] italic text-[var(--muted-foreground)]">Currently unoccupied</span>`;

          return `<div class="rounded-xl border border-[var(--border)] bg-[var(--content)] p-3 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-semibold flex items-center gap-1.5">
                  <span>${wing.icon}</span>
                  <span class="truncate">${esc(wing.name)}</span>
                </div>
                <div class="text-[11px] text-[var(--muted-foreground)] leading-snug mt-0.5">${esc(wing.loreRole)}</div>
              </div>
              <span class="text-xs font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)] shrink-0">${wing.cards.length}</span>
            </div>
            <div class="flex flex-wrap gap-1 pt-1 border-t border-[var(--card-border)]">${chipsHtml}</div>
          </div>`;
        })
        .join('');

      const emptyNote = emptyWings.length
        ? `<div class="sm:col-span-2 text-[11px] text-[var(--muted-foreground)] px-1">Quiet wings in this deck: ${emptyWings
            .map((w) => `${w.icon} ${esc(w.name)}`)
            .join(' · ')}</div>`
        : '';

      wingsEl.innerHTML = `${wingCardsHtml}${emptyNote}`;
    }
  }

  function startNewSimulation(
    nextState: GameState,
    options: { autoSave?: boolean; keepSavedFlag?: boolean } = {},
  ): void {
    state = nextState;
    activeTab = 'event';
    inspectedMinionId = null;
    closeCastleModal();
    editingCommanderTraits = false;
    editingMinionTraits = false;
    commanderTraitWarning = null;
    minionTraitWarning = null;
    lastSharedUrl = null;
    if (!options.keepSavedFlag) {
      isViewingSavedReign = false;
    }
    const gen = ++enrichmentGeneration;
    const needsArt =
      !nextState.commander.artUrl ||
      nextState.minions.some((m) => !m.artUrl) ||
      nextState.spells.some((s) => !s.artUrl) ||
      (apiAvailable !== false && !inlinedImages.has(`art_crop:${nextState.commander.name.toLowerCase()}`));
    isEnrichingDeck = needsArt;
    byId('milestone-banner')?.classList.add('hidden');
    byId('interaction-feedback')?.classList.add('hidden');
    byId('chronicle-share-banner')?.classList.add('hidden');
    renderAll();
    if (options.autoSave) {
      persistCurrentReign();
    } else {
      syncSaveControls();
    }
    if (needsArt) {
      void enrichActiveDeckArt(nextState, gen);
    }
  }

  function loadPreset(presetKey: string): void {
    const next = loadPresetDeckState(presetKey);
    if (next) {
      activePresetKey = presetKey;
      startNewSimulation(next);
    }
  }

  function handleAdvanceTurn(): void {
    if (!state) return;
    const { milestone } = engineAdvanceTurn(state);
    showMilestone(milestone);
    byId('interaction-feedback')?.classList.add('hidden');
    persistCurrentReign();
    renderAll();
  }

  function syncLaunchDeckButtonLabel(): void {
    const chk = byId<HTMLInputElement>('chk-save-deck');
    const btn = byId('btn-launch-deck');
    if (btn) {
      btn.textContent = chk?.checked !== false ? 'Save & Start Reign' : 'Start Reign';
    }
  }

  function openImportModal(): void {
    hideCardPreview();
    renderSavedDecksManager();
    byId('import-step-input')?.classList.remove('hidden');
    byId('import-step-review')?.classList.add('hidden');
    byId('import-status')?.classList.add('hidden');
    byId('import-modal')?.classList.remove('hidden');
  }

  function closeImportModal(): void {
    hideCardPreview();
    byId('import-modal')?.classList.add('hidden');
  }

  function renderReviewList(): void {
    const cmdrIdx = pendingParsedCards.findIndex((c) => c.isSelectedCommander);
    const creatures = pendingParsedCards.filter((c, i) => i !== cmdrIdx && c.cat === 'creature');
    const spells = pendingParsedCards.filter((c, i) => i !== cmdrIdx && c.cat !== 'creature');
    const cmdr = pendingParsedCards[cmdrIdx];

    const summaryEl = byId('review-summary');
    if (summaryEl) {
      summaryEl.textContent = `Commander: ${cmdr ? cmdr.name : 'None'} · ${creatures.length} Court Creatures · ${spells.length} Spell Events`;
    }

    const nameInput = byId<HTMLInputElement>('import-deck-name');
    if (nameInput && cmdr && !deckNameUserEdited) {
      nameInput.value = defaultSavedDeckName(cmdr.name);
    }
    syncLaunchDeckButtonLabel();

    document.querySelectorAll<HTMLElement>('.review-filter').forEach((btn) => {
      const on = btn.dataset.reviewFilter === reviewFilter;
      btn.style.background = on ? 'var(--primary)' : 'var(--content)';
      btn.style.color = on ? 'var(--primary-foreground)' : 'var(--foreground)';
      btn.style.borderColor = on ? 'var(--primary)' : 'var(--border)';
    });

    const visible = pendingParsedCards
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => {
        if (reviewFilter === 'court') return c.isSelectedCommander || c.cat === 'creature';
        if (reviewFilter === 'spells') return !c.isSelectedCommander && c.cat !== 'creature';
        return true;
      });

    const listEl = byId('review-card-list');
    if (!listEl) return;
    listEl.innerHTML =
      visible
        .map(({ c, idx }) => {
          const isC = !!c.isSelectedCommander;
          const badgeText = isC
            ? 'COMMANDER'
            : c.cat === 'creature'
              ? 'Court (Creature)'
              : `Event (${capitalize(c.cat)})`;
          const ptPill =
            (isC || c.cat === 'creature') && c.stats
              ? `<span class="font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] shrink-0">${esc(c.printedPower ?? c.stats.power)}/${esc(c.printedToughness ?? c.stats.toughness)}</span>`
              : '';
          const setPill = c.set
            ? `<span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] shrink-0">${esc(c.set.toUpperCase())}${c.collectorNumber ? ` #${esc(c.collectorNumber)}` : ''}</span>`
            : '';
          return `<div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-[var(--card-border)] bg-[var(--content)] text-xs">
          <div class="flex items-center gap-2 min-w-0 cursor-help" data-card-preview="${esc(c.name)}">
            <div class="art-frame w-9 h-7 rounded border border-[var(--border)] shrink-0">${renderCardArtInner(c, 'avatar')}</div>
            <div class="flex items-center gap-0.5 shrink-0">${renderPips(c.colors, c.manaCost ?? null)}</div>
            <span class="font-semibold truncate">${esc(c.name)}</span>
            ${ptPill}
            ${setPill}
            <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--muted-foreground)] shrink-0">${badgeText}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-open-printing="review" data-printing-id="${idx}" data-printing-name="${esc(c.name)}" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] cursor-pointer" title="Choose card printing / artwork">🎨 Art</button>
            ${
              !isC
                ? `<button type="button" data-review-toggle="${idx}" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] cursor-pointer">
              ${c.cat === 'creature' ? 'Move to Spells' : 'Move to Court'}
            </button>`
                : ''
            }
            <button type="button" data-review-crown="${idx}" class="px-2 py-1 rounded ${isC ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold' : 'border border-[var(--border)] bg-[var(--card)]'} cursor-pointer">
              ${isC ? '♛ Crowned' : 'Crown'}
            </button>
          </div>
        </div>`;
        })
        .join('') || `<div class="text-xs text-[var(--muted-foreground)] p-3 text-center">No cards in this category.</div>`;
    hydrateLoadedImages(listEl);
  }

  async function handleParseDeck(): Promise<void> {
    const raw = (byId<HTMLTextAreaElement>('deck-paste-area')?.value || '').trim();
    const statusEl = byId('import-status');
    if (!raw) {
      if (statusEl) {
        statusEl.textContent = 'Please upload a file or paste a decklist first.';
        statusEl.classList.remove('hidden');
      }
      return;
    }
    let parsed = parseDeckText(raw);
    if (parsed.length === 0) {
      if (statusEl) {
        statusEl.textContent =
          'Could not find any card names in that text. Try one card per line, e.g. "1 Sol Ring".';
        statusEl.classList.remove('hidden');
      }
      return;
    }

    const useScryfall = byId<HTMLInputElement>('chk-scryfall')?.checked ?? true;
    if (useScryfall) {
      const hasApi = await detectApiAvailability();
      if (statusEl) {
        statusEl.textContent = `Parsed ${parsed.length} unique non-basic cards. Enriching via ${hasApi ? 'server cache & Scryfall' : 'Scryfall'}...`;
        statusEl.classList.remove('hidden');
      }
      const res = await tryEnrichWithScryfall(parsed, {
        apiEndpoint: hasApi ? './api/cards/collection' : undefined,
      });
      parsed = res.cards;
      if (statusEl) {
        statusEl.textContent =
          res.enrichedCount > 0
            ? `Enriched ${res.enrichedCount} cards via ${res.source === 'api' ? 'server cache & Scryfall' : 'Scryfall'}!`
            : `Parsed ${parsed.length} cards using built-in MTG library & smart classifier.`;
      }
    }

    let bestIdx = parsed.findIndex((c) => c.explicitCmdr);
    if (bestIdx === -1) bestIdx = parsed.findIndex((c) => c.cmdr && c.cat === 'creature');
    if (bestIdx === -1) bestIdx = parsed.findIndex((c) => c.cat === 'creature');
    if (bestIdx === -1) bestIdx = 0;

    pendingParsedCards = parsed.map((c, idx) => ({
      ...c,
      isSelectedCommander: idx === bestIdx,
      cat: idx === bestIdx ? 'creature' : c.cat,
    }));
    if (!pendingParsedCards[bestIdx].stats) {
      const gen = buildProceduralStatsAndTraits(
        pendingParsedCards[bestIdx].name,
        'Legendary Creature',
        pendingParsedCards[bestIdx].colors,
      );
      pendingParsedCards[bestIdx].stats = gen.stats;
      pendingParsedCards[bestIdx].traits = gen.traits;
    }

    reviewFilter = 'court';
    deckNameUserEdited = false;
    byId('import-step-input')?.classList.add('hidden');
    byId('import-step-review')?.classList.remove('hidden');
    renderReviewList();
    if (apiAvailable === true) {
      void fetchInlinedImages(
        pendingParsedCards.slice(0, 30).map((c) => c.name),
        'art_crop',
      ).then((count) => {
        if (!signal.aborted && count > 0) renderReviewList();
      });
    }
  }

  /* =========================================================================
     EVENT LISTENERS (ALL SCOPED TO AbortController FOR CLEAN UNMOUNT)
     ========================================================================= */
  function resolveEntityForTip(entityKey?: string): Entity | null {
    if (!state) return null;
    if (!entityKey || entityKey === 'commander') return state.commander;
    return state.minions.find((m) => m.id === entityKey) ?? null;
  }

  document.addEventListener(
    'mouseover',
    (e) => {
      const target = e.target as HTMLElement | null;
      const traitTarget = target?.closest<HTMLElement>('[data-trait-tip]');
      if (traitTarget && traitTarget.dataset.traitTip) {
        const t = TRAITS[traitTarget.dataset.traitTip];
        if (!t) return;
        const pMod = t.stats?.power ?? 0;
        const tMod = t.stats?.toughness ?? 0;
        const hasPtMod = pMod !== 0 || tMod !== 0;
        const ptModHtml = t.baseOverride
          ? `<span class="font-mono font-semibold" style="color:var(--warning)">Base P/T → ${t.baseOverride.power ?? '?'}/${t.baseOverride.toughness ?? '?'}</span>`
          : hasPtMod
            ? `P/T Modifier: <span class="font-mono font-semibold"><span style="color:${pMod > 0 ? 'var(--success)' : pMod < 0 ? 'var(--error)' : 'var(--muted-foreground)'}">${fmtSigned(pMod)}</span>/<span style="color:${tMod > 0 ? 'var(--success)' : tMod < 0 ? 'var(--error)' : 'var(--muted-foreground)'}">${fmtSigned(tMod)}</span></span>`
            : '';
        const likes = Object.entries(t.likes || {})
          .map(([k, v]) => `${TRAITS[k]?.name || k} (${fmtSigned(v)})`)
          .join(', ');
        const dislikes = Object.entries(t.dislikes || {})
          .map(([k, v]) => `${TRAITS[k]?.name || k} (${fmtSigned(v)})`)
          .join(', ');
        const html = `
          <div class="font-bold flex items-center justify-between gap-2">
            <span>${t.icon} ${esc(t.name)}</span>
            <span class="text-xs uppercase px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--muted-foreground)]">${t.kind}</span>
          </div>
          <p class="text-[var(--muted-foreground)] italic mt-1">"${formatRichText(t.flavor)}"</p>
          ${ptModHtml ? `<div class="mt-1.5 pt-1.5 border-t border-[var(--card-border)]">${ptModHtml}</div>` : ''}
          ${t.general ? `<div class="mt-1">General Opinion: <span class="font-mono font-semibold" style="color:${t.general > 0 ? 'var(--success)' : 'var(--error)'}">${fmtSigned(t.general)}</span></div>` : ''}
          ${t.sameOpinion ? `<div class="mt-0.5">Same Trait Opinion: <span class="font-mono font-semibold" style="color:${t.sameOpinion > 0 ? 'var(--success)' : 'var(--error)'}">${fmtSigned(t.sameOpinion)}</span></div>` : ''}
          ${likes ? `<div class="mt-1 text-[var(--muted-foreground)]"><span style="color:var(--success)">Likes:</span> ${esc(likes)}</div>` : ''}
          ${dislikes ? `<div class="mt-0.5 text-[var(--muted-foreground)]"><span style="color:var(--error)">Clashes:</span> ${esc(dislikes)}</div>` : ''}
        `;
        showTooltip(html, e.clientX, e.clientY);
        return;
      }

      const ptTarget = target?.closest<HTMLElement>('[data-pt-tip]');
      if (ptTarget && state) {
        const entity = resolveEntityForTip(ptTarget.dataset.ptTip);
        if (!entity) return;
        const eff = getEffectiveStats(entity);
        const printedP = eff.power.printedText ?? String(eff.power.printed);
        const printedT = eff.toughness.printedText ?? String(eff.toughness.printed);
        const html = `
          <div class="font-bold flex items-center justify-between gap-3">
            <span class="truncate">${esc(entity.name)}</span>
            <span class="font-mono">${renderPTNumbersHtml(entity)}</span>
          </div>
          <div class="text-[var(--muted-foreground)] mt-0.5">Printed P/T: <span class="font-mono">${esc(printedP)}/${esc(printedT)}</span></div>
          <div class="mt-1.5 pt-1.5 border-t border-[var(--card-border)] space-y-1.5">
            <div>
              <div class="font-semibold text-[var(--muted-foreground)] mb-0.5">Power (${eff.power.total})</div>
              <div class="space-y-0.5">${renderStatBreakdownRows(eff.power)}</div>
            </div>
            <div class="pt-1 border-t border-[var(--card-border)]">
              <div class="font-semibold text-[var(--muted-foreground)] mb-0.5">Toughness (${eff.toughness.total})</div>
              <div class="space-y-0.5">${renderStatBreakdownRows(eff.toughness)}</div>
            </div>
          </div>
        `;
        showTooltip(html, e.clientX, e.clientY);
        return;
      }

      const statTarget = target?.closest<HTMLElement>('[data-stat-tip]');
      if (statTarget && statTarget.dataset.statTip && state) {
        const key = statTarget.dataset.statTip as StatKey;
        const sDef = STAT_DEFS.find((s) => s.key === key);
        const entity = resolveEntityForTip(statTarget.dataset.statEntity);
        if (!sDef || !entity) return;
        const eff = getEffectiveStats(entity)[key];
        const html = `
          <div class="font-bold">${sDef.label}: <span class="font-mono" style="color:${statValueColor(eff)}">${eff.total}</span></div>
          <p class="text-[var(--muted-foreground)] mt-0.5">${esc(sDef.desc)}</p>
          <div class="mt-1.5 pt-1.5 border-t border-[var(--card-border)] space-y-0.5">${renderStatBreakdownRows(eff)}</div>
        `;
        showTooltip(html, e.clientX, e.clientY);
        return;
      }

      const crestTarget = target?.closest<HTMLElement>('[data-crest-tip]');
      if (crestTarget && state) {
        const status = computeReignStatus(state);
        const tierCol = reignTierColor(status.tier);
        const pipsHtml = renderPips(normalizeHeraldicColors(state.commander.colors), null);
        const html = `
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold truncate">${esc(status.houseTitle)}</span>
            <span class="flex items-center gap-0.5 shrink-0">${pipsHtml}</span>
          </div>
          <div class="text-[11px] text-[var(--muted-foreground)] mt-0.5">${esc(status.castleFlavor)} · ${esc(status.emblem.label)}</div>
          <div class="mt-2 pt-1.5 border-t border-[var(--card-border)] space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold" style="color:${tierCol}">${esc(status.label)}</span>
              <span class="font-mono text-[11px] text-[var(--muted-foreground)]">Mood ${fmtSigned(status.avgOpinion)}</span>
            </div>
            <p class="text-[11px] text-[var(--muted-foreground)] leading-snug">${esc(status.summary)}</p>
            <div class="flex items-center justify-between gap-2 text-[11px] font-mono pt-0.5">
              <span>Auth ${state.authority}</span>
              <span>Stress ${state.stress}/85</span>
              <span style="color:${status.plotCount > 0 ? 'var(--error)' : 'var(--muted-foreground)'}">${status.plotCount} plot${status.plotCount === 1 ? '' : 's'}</span>
            </div>
          </div>
          <div class="mt-1.5 pt-1 border-t border-[var(--card-border)] text-[11px] text-[var(--primary)] font-medium">Click crest to inspect Castle Wings →</div>
        `;
        showTooltip(html, e.clientX, e.clientY);
        return;
      }

      const cardTarget = target?.closest<HTMLElement>('[data-card-preview]');
      if (cardTarget?.dataset.cardPreview) {
        showCardPreview(
          cardTarget.dataset.cardPreview,
          e.clientX,
          e.clientY,
          cardTarget.dataset.cardPreviewImg || undefined,
        );
      }
    },
    { signal },
  );

  /* =========================================================================
     CARD PRINTING / ARTWORK PICKER MODAL (#15)
     ========================================================================= */
  type PrintingPickerTarget = {
    scope: 'commander' | 'minion' | 'spell' | 'review';
    id: string;
    cardName: string;
  };
  let activePrintingTarget: PrintingPickerTarget | null = null;
  let activePrintingList: CardPrinting[] = [];
  const printingsCache = new Map<string, CardPrinting[]>();

  function ensurePrintingModal(): HTMLElement {
    let modal = byId('printing-picker-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'printing-picker-modal';
    modal.className =
      'hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="w-full max-w-3xl max-h-[85vh] rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-2xl flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[var(--card-border)] flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h3 id="printing-modal-title" class="text-sm font-bold truncate">Choose Card Printing</h3>
            <p id="printing-modal-sub" class="text-xs text-[var(--muted-foreground)] truncate">Hover any printing to preview the full card; click to apply.</p>
          </div>
          <button type="button" data-close-printing-modal class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] cursor-pointer shrink-0">✕ Close</button>
        </div>
        <div id="printing-modal-body" class="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3"></div>
      </div>
    `;
    modal.addEventListener(
      'click',
      (evt) => {
        if (evt.target === modal) closePrintingPicker();
      },
      { signal },
    );
    document.body.appendChild(modal);
    signal.addEventListener('abort', () => modal?.remove(), { once: true });
    return modal;
  }

  function closePrintingPicker(): void {
    activePrintingTarget = null;
    activePrintingList = [];
    hideCardPreview();
    byId('printing-picker-modal')?.classList.add('hidden');
  }

  async function fetchCardPrintingsForPicker(cardName: string): Promise<CardPrinting[]> {
    const key = cardName.trim().toLowerCase();
    const cached = printingsCache.get(key);
    if (cached) return cached;

    // 1. Prefer backend cached endpoint when API is available
    const hasApi = await detectApiAvailability();
    if (hasApi) {
      try {
        const resp = await fetch(`./api/cards/printings?name=${encodeURIComponent(cardName)}`, {
          signal,
        });
        if (resp.ok) {
          const json = (await resp.json()) as { printings?: CardPrinting[] };
          if (Array.isArray(json.printings) && json.printings.length > 0) {
            printingsCache.set(key, json.printings);
            return json.printings;
          }
        }
      } catch {
        // Fall through to direct Scryfall lookup
      }
    }

    // 2. Direct Scryfall unique=prints fallback (works on static hosts / GitHub Pages)
    try {
      const q = `!"${cardName.replace(/"/g, '')}"`;
      const resp = await fetch(
        `https://api.scryfall.com/cards/search?q=${encodeURIComponent(q)}&unique=prints&order=released&dir=desc`,
        { signal },
      );
      if (!resp.ok) return [];
      const json = (await resp.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          set?: string;
          set_name?: string;
          collector_number?: string;
          released_at?: string;
          artist?: string;
          image_uris?: { art_crop?: string; normal?: string };
          card_faces?: Array<{ image_uris?: { art_crop?: string; normal?: string } }>;
        }>;
      };
      const out: CardPrinting[] = [];
      for (const sc of json.data ?? []) {
        const artUrl = sc.image_uris?.art_crop || sc.card_faces?.[0]?.image_uris?.art_crop || null;
        const imageUrl = sc.image_uris?.normal || sc.card_faces?.[0]?.image_uris?.normal || null;
        if (!artUrl && !imageUrl) continue;
        out.push({
          scryfallId: sc.id ?? `${sc.set ?? 'unk'}-${sc.collector_number ?? out.length}`,
          name: sc.name || cardName,
          set: (sc.set || '???').toLowerCase(),
          setName: sc.set_name || (sc.set ? sc.set.toUpperCase() : 'Unknown Set'),
          collectorNumber: sc.collector_number || '?',
          releasedAt: sc.released_at ?? null,
          artist: sc.artist ?? null,
          artUrl,
          imageUrl,
        });
        if (out.length >= 48) break;
      }
      if (out.length > 0) printingsCache.set(key, out);
      return out;
    } catch {
      return [];
    }
  }

  function getCurrentTargetPrintingMeta(target: PrintingPickerTarget): {
    scryfallId?: string | null;
    set?: string | null;
    collectorNumber?: string | null;
  } {
    if (target.scope === 'review') {
      const c = pendingParsedCards[parseInt(target.id, 10)];
      return c ?? {};
    }
    if (!state) return {};
    if (target.scope === 'commander') return state.commander;
    if (target.scope === 'minion') {
      return state.minions.find((m) => m.id === target.id) ?? {};
    }
    return state.spells.find((s) => s.id === target.id) ?? {};
  }

  async function openPrintingPicker(target: PrintingPickerTarget): Promise<void> {
    activePrintingTarget = target;
    activePrintingList = [];
    const modal = ensurePrintingModal();
    const titleEl = byId('printing-modal-title');
    const subEl = byId('printing-modal-sub');
    const bodyEl = byId('printing-modal-body');
    if (titleEl) titleEl.textContent = `Choose Art & Printing — ${target.cardName}`;
    if (subEl) subEl.textContent = 'Loading printings from Scryfall...';
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="col-span-full py-10 text-center text-xs text-[var(--muted-foreground)]">Fetching available sets and printings for ${esc(target.cardName)}...</div>`;
    }
    modal.classList.remove('hidden');

    const printings = await fetchCardPrintingsForPicker(target.cardName);
    if (signal.aborted || !activePrintingTarget || activePrintingTarget.cardName !== target.cardName) {
      return;
    }
    activePrintingList = printings;
    if (subEl) {
      subEl.textContent =
        printings.length > 0
          ? `${printings.length} printing${printings.length === 1 ? '' : 's'} found · Hover to preview full card, click to apply.`
          : 'No alternate printings could be loaded right now (Scryfall offline or card not found).';
    }
    if (!bodyEl) return;
    if (printings.length === 0) {
      bodyEl.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-[var(--muted-foreground)]">No alternate printings available offline. Try again when connected to Scryfall.</div>`;
      return;
    }

    const cur = getCurrentTargetPrintingMeta(target);
    bodyEl.innerHTML = printings
      .map((p, idx) => {
        const isCurrent =
          (cur.scryfallId && p.scryfallId === cur.scryfallId) ||
          (cur.set &&
            cur.collectorNumber &&
            p.set.toLowerCase() === cur.set.toLowerCase() &&
            p.collectorNumber.toLowerCase() === cur.collectorNumber.toLowerCase());
        const year = p.releasedAt ? p.releasedAt.slice(0, 4) : '';
        const thumbSrc = p.artUrl || p.imageUrl || '';
        return `<button type="button" data-select-printing="${idx}" data-card-preview="${esc(p.name)}" data-card-preview-img="${esc(p.imageUrl ?? thumbSrc)}"
          class="text-left rounded-xl border ${isCurrent ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'border-[var(--border)]'} bg-[var(--content)] hover:border-[var(--primary)] overflow-hidden cursor-pointer transition flex flex-col">
          <div class="relative h-24 w-full bg-[var(--secondary)] overflow-hidden">
            ${thumbSrc ? `<img src="${esc(thumbSrc)}" alt="${esc(p.name)} (${esc(p.set.toUpperCase())})" referrerpolicy="no-referrer" loading="lazy" class="w-full h-full object-cover" />` : ''}
            ${isCurrent ? `<span class="absolute top-1.5 right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-foreground)]">Current</span>` : ''}
            <span class="absolute bottom-1.5 left-1.5 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/75 text-white">${esc(p.set.toUpperCase())} #${esc(p.collectorNumber)}</span>
          </div>
          <div class="p-2 space-y-0.5 min-w-0">
            <div class="text-xs font-semibold truncate">${esc(p.setName)}</div>
            <div class="text-[11px] text-[var(--muted-foreground)] truncate">${year ? `${esc(year)} · ` : ''}${esc(p.artist || 'Unknown Artist')}</div>
          </div>
        </button>`;
      })
      .join('');
  }

  function applySelectedPrinting(idx: number): void {
    const target = activePrintingTarget;
    const printing = activePrintingList[idx];
    if (!target || !printing) return;

    const patchCard = (card: CardLike) => {
      card.artUrl = printing.artUrl ?? card.artUrl ?? null;
      card.imageUrl = printing.imageUrl ?? card.imageUrl ?? null;
      card.set = printing.set;
      card.setName = printing.setName;
      card.collectorNumber = printing.collectorNumber;
      card.scryfallId = printing.scryfallId;
      card.artist = printing.artist;
    };

    // Clear stale name-only inlined cache so the chosen printing renders everywhere immediately
    const lowerName = target.cardName.toLowerCase();
    inlinedImages.delete(`art_crop:${lowerName}`);
    inlinedImages.delete(`normal:${lowerName}`);

    if (target.scope === 'review') {
      const card = pendingParsedCards[parseInt(target.id, 10)];
      if (card) patchCard(card);
      closePrintingPicker();
      renderReviewList();
      return;
    }

    if (state) {
      if (target.scope === 'commander') {
        patchCard(state.commander);
      } else if (target.scope === 'minion') {
        const m = state.minions.find((x) => x.id === target.id);
        if (m) patchCard(m);
      } else if (target.scope === 'spell') {
        const s = state.spells.find((x) => x.id === target.id);
        if (s) patchCard(s);
      }
      if (
        state.currentEvent?.featuredCard &&
        state.currentEvent.featuredCard.name.toLowerCase() === lowerName
      ) {
        patchCard(state.currentEvent.featuredCard);
      }
      if (state.currentEvent?.spell && state.currentEvent.spell.name.toLowerCase() === lowerName) {
        patchCard(state.currentEvent.spell);
      }
      persistCurrentReign();
      closePrintingPicker();
      renderAll();
    } else {
      closePrintingPicker();
    }
  }

  document.addEventListener(
    'mousemove',
    (e) => {
      if (activePreviewCardName && cardPreviewEl && !cardPreviewEl.classList.contains('hidden')) {
        positionPopover(cardPreviewEl, e.clientX, e.clientY, 18);
      }
    },
    { signal },
  );

  document.addEventListener(
    'mouseout',
    (e) => {
      const target = e.target as HTMLElement | null;
      const related = e.relatedTarget as HTMLElement | null;
      const traitTarget = target?.closest<HTMLElement>('[data-trait-tip]');
      const statTarget = target?.closest<HTMLElement>('[data-stat-tip]');
      const ptTarget = target?.closest<HTMLElement>('[data-pt-tip]');
      const crestTarget = target?.closest<HTMLElement>('[data-crest-tip]');
      if (traitTarget || statTarget || ptTarget || crestTarget) {
        if (
          !related ||
          (!traitTarget?.contains(related) &&
            !statTarget?.contains(related) &&
            !ptTarget?.contains(related) &&
            !crestTarget?.contains(related))
        ) {
          hideTooltip();
        }
      }
      const cardTarget = target?.closest<HTMLElement>('[data-card-preview]');
      if (cardTarget) {
        const nextCard = related?.closest?.<HTMLElement>('[data-card-preview]');
        if (!nextCard || nextCard.dataset.cardPreview !== cardTarget.dataset.cardPreview) {
          hideCardPreview();
        }
      }
    },
    { signal },
  );

  window.addEventListener(
    'scroll',
    () => {
      hideCardPreview();
      hideTooltip();
    },
    { capture: true, signal },
  );

  byId<HTMLSelectElement>('preset-select')?.addEventListener(
    'change',
    (e) => {
      const val = (e.target as HTMLSelectElement).value;
      if (val === '__custom__') return;
      const savedId = parseSavedDeckSelectValue(val);
      if (savedId) {
        loadSavedDeck(savedId);
        return;
      }
      loadPreset(val);
    },
    { signal },
  );

  byId('btn-next-turn')?.addEventListener('click', handleAdvanceTurn, { signal });
  byId('btn-open-import')?.addEventListener('click', openImportModal, { signal });
  byId('btn-close-import')?.addEventListener('click', closeImportModal, { signal });
  byId('btn-close-minion-modal')?.addEventListener('click', closeMinionModal, { signal });
  byId('cmdr-avatar')?.addEventListener('click', openCastleModal, { signal });
  byId('btn-close-castle-modal')?.addEventListener('click', closeCastleModal, { signal });
  byId('btn-back-to-paste')?.addEventListener(
    'click',
    () => {
      byId('import-step-review')?.classList.add('hidden');
      byId('import-step-input')?.classList.remove('hidden');
      renderSavedDecksManager();
    },
    { signal },
  );
  byId('btn-parse-deck')?.addEventListener('click', () => {
    void handleParseDeck();
  }, { signal });

  byId<HTMLInputElement>('import-deck-name')?.addEventListener(
    'input',
    () => {
      deckNameUserEdited = true;
    },
    { signal },
  );

  byId<HTMLInputElement>('chk-save-deck')?.addEventListener(
    'change',
    syncLaunchDeckButtonLabel,
    { signal },
  );

  byId('btn-load-sample-paste')?.addEventListener(
    'click',
    () => {
      const paste = byId<HTMLTextAreaElement>('deck-paste-area');
      if (!paste) return;
      paste.value = `Commander:
1 Yuriko, the Tiger's Shadow *CMDR*

Creatures:
1 Ornithopter
1 Changeling Outcast
1 Baleful Strix
1 Sakashima's Student
1 Fallen Shinobi
1 Ingenious Infiltrator
1 Opposition Agent
1 Thassa's Oracle
1 Consecrated Sphinx

Spells:
1 Sol Ring
1 Arcane Signet
1 Brainstorm
1 Cyclonic Rift
1 Rhystic Study
1 Counterspell
1 Deadly Rollick
1 Demonic Tutor
1 Lightning Greaves
1 Command Tower`;
    },
    { signal },
  );

  byId('btn-launch-deck')?.addEventListener(
    'click',
    () => {
      const cmdrIdx = pendingParsedCards.findIndex((c) => c.isSelectedCommander);
      if (cmdrIdx === -1) return;
      const cmdrCard = pendingParsedCards[cmdrIdx];
      const nameVal = (byId<HTMLInputElement>('import-deck-name')?.value || '').trim();
      const deckName = nameVal || defaultSavedDeckName(cmdrCard.name);
      const shouldSave = byId<HTMLInputElement>('chk-save-deck')?.checked !== false;

      if (shouldSave) {
        const savedDeck = buildSavedDeckFromCards({
          name: deckName,
          commander: cmdrCard,
          cards: pendingParsedCards,
        });
        saveDeckToLibrary(savedDeck);
        activePresetKey = toSavedDeckSelectValue(savedDeck.id);
        renderDeckSelector(activePresetKey, savedDeck.commander.name);
        closeImportModal();
        startNewSimulation(
          createInitialState(savedDeck.name, savedDeck.commander, savedDeck.creatures, savedDeck.spells),
          { autoSave: true },
        );
        showFeedbackBox(
          `Saved "${savedDeck.name}" to your Deck Selector and launched a new reign!`,
          'good',
        );
        return;
      }

      const creatures = pendingParsedCards.filter((c, i) => i !== cmdrIdx && c.cat === 'creature');
      const spells = pendingParsedCards.filter((c, i) => i !== cmdrIdx && c.cat !== 'creature');
      activePresetKey = '__custom__';
      syncPresetSelect('__custom__', cmdrCard.name);
      closeImportModal();
      startNewSimulation(
        createInitialState(deckName, cmdrCard, creatures, spells),
        { autoSave: true },
      );
    },
    { signal },
  );

  byId('btn-resume-save')?.addEventListener(
    'click',
    () => {
      resumeSavedReign(false);
    },
    { signal },
  );

  byId('btn-reset-save')?.addEventListener(
    'click',
    () => {
      resetSavedReign();
    },
    { signal },
  );

  byId('btn-copy-chronicle')?.addEventListener(
    'click',
    () => {
      void handleCopyChronicleRecap();
    },
    { signal },
  );

  byId('btn-share-chronicle')?.addEventListener(
    'click',
    () => {
      void handleShareChronicleLink();
    },
    { signal },
  );

  byId('btn-close-shared-chronicle')?.addEventListener('click', closeSharedChronicleModal, { signal });

  byId('btn-copy-shared-chronicle')?.addEventListener(
    'click',
    () => {
      if (!activeSharedChronicle) return;
      const md = formatSharedChronicleMarkdown(activeSharedChronicle, window.location.href);
      void copyTextToClipboard(md).then((ok) => {
        flashButtonLabel(
          byId('btn-copy-shared-chronicle'),
          ok ? '✓ Copied!' : 'Copy failed',
        );
      });
    },
    { signal },
  );

  const fileInput = byId<HTMLInputElement>('deck-file-input');
  const dropZone = byId('drop-zone');
  const readDeckFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const paste = byId<HTMLTextAreaElement>('deck-paste-area');
      if (paste) paste.value = String(reader.result || '');
      const st = byId('import-status');
      if (st) {
        st.textContent = `Loaded "${file.name}" (${file.size.toLocaleString()} bytes). Click "Parse & Review Deck" to continue!`;
        st.classList.remove('hidden');
      }
    };
    reader.readAsText(file);
  };
  fileInput?.addEventListener('change', (e) => {
    readDeckFile((e.target as HTMLInputElement).files?.[0]);
  }, { signal });
  dropZone?.addEventListener(
    'dragover',
    (e) => {
      e.preventDefault();
      dropZone.style.borderColor = 'var(--primary)';
    },
    { signal },
  );
  dropZone?.addEventListener(
    'dragleave',
    () => {
      dropZone.style.borderColor = 'var(--border)';
    },
    { signal },
  );
  dropZone?.addEventListener(
    'drop',
    (e) => {
      e.preventDefault();
      dropZone.style.borderColor = 'var(--border)';
      readDeckFile((e as DragEvent).dataTransfer?.files?.[0]);
    },
    { signal },
  );

  byId('btn-pep-talk')?.addEventListener(
    'click',
    () => {
      if (!state) return;
      const res = rallyThe99(state);
      if (!res) return;
      showFeedbackBox(res.message, res.tone);
      persistCurrentReign();
      renderAll();
    },
    { signal },
  );

  byId('btn-unwind')?.addEventListener(
    'click',
    () => {
      if (!state) return;
      const res = deStressCommander(state);
      if (!res) return;
      showFeedbackBox(res.message, res.tone);
      persistCurrentReign();
      renderAll();
    },
    { signal },
  );

  byId('btn-keep-playing')?.addEventListener(
    'click',
    () => {
      byId('milestone-banner')?.classList.add('hidden');
      if (state && state.authority <= 0) state.authority = 20;
      persistCurrentReign();
      renderAll();
    },
    { signal },
  );

  byId('btn-restart-deck')?.addEventListener(
    'click',
    () => {
      const val = byId<HTMLSelectElement>('preset-select')?.value || 'krenko';
      const savedId = parseSavedDeckSelectValue(val);
      if (savedId && loadSavedDeck(savedId)) {
        return;
      }
      if (val === '__custom__' && pendingParsedCards.length > 0) {
        byId('btn-launch-deck')?.click();
      } else {
        loadPreset(val === '__custom__' ? 'krenko' : val);
      }
    },
    { signal },
  );

  document.querySelectorAll<HTMLElement>('.center-tab').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        activeTab = btn.dataset.tab || 'event';
        renderCenterColumn();
      },
      { signal },
    );
  });
  byId('minion-search')?.addEventListener('input', renderMinionRoster, { signal });
  byId('minion-sort')?.addEventListener('change', renderMinionRoster, { signal });
  byId('spell-search')?.addEventListener('input', renderSpellbook, { signal });
  document.querySelectorAll<HTMLElement>('.minion-filter').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        minionFilter = btn.dataset.filter || 'all';
        renderMinionRoster();
      },
      { signal },
    );
  });

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('[data-close-printing-modal]')) {
        closePrintingPicker();
        return;
      }

      const openPrintBtn = target.closest<HTMLElement>('[data-open-printing]');
      if (
        openPrintBtn?.dataset.openPrinting &&
        openPrintBtn.dataset.printingId !== undefined &&
        openPrintBtn.dataset.printingName
      ) {
        e.stopPropagation();
        void openPrintingPicker({
          scope: openPrintBtn.dataset.openPrinting as PrintingPickerTarget['scope'],
          id: openPrintBtn.dataset.printingId,
          cardName: openPrintBtn.dataset.printingName,
        });
        return;
      }

      const selectPrintBtn = target.closest<HTMLElement>('[data-select-printing]');
      if (selectPrintBtn?.dataset.selectPrinting !== undefined) {
        const idx = parseInt(selectPrintBtn.dataset.selectPrinting, 10);
        if (Number.isFinite(idx)) {
          applySelectedPrinting(idx);
        }
        return;
      }

      const loadSavedBtn = target.closest<HTMLElement>('[data-load-saved-deck]');
      if (loadSavedBtn?.dataset.loadSavedDeck) {
        loadSavedDeck(loadSavedBtn.dataset.loadSavedDeck);
        return;
      }

      const deleteSavedBtn = target.closest<HTMLElement>('[data-delete-saved-deck]');
      if (deleteSavedBtn?.dataset.deleteSavedDeck) {
        deleteDeckFromLibrary(deleteSavedBtn.dataset.deleteSavedDeck);
        return;
      }

      if (target.closest('[data-dismiss-feedback]')) {
        byId('interaction-feedback')?.classList.add('hidden');
        return;
      }

      if (target.closest('[data-dismiss-share-banner]')) {
        byId('chronicle-share-banner')?.classList.add('hidden');
        return;
      }

      const copyShareBtn = target.closest<HTMLElement>('[data-copy-share-url]');
      if (copyShareBtn?.dataset.copyShareUrl) {
        void copyTextToClipboard(copyShareBtn.dataset.copyShareUrl).then((ok) => {
          flashButtonLabel(copyShareBtn, ok ? 'Copied ✓' : 'Failed');
        });
        return;
      }

      const choiceBtn = target.closest<HTMLElement>('[data-choice-idx]');
      if (choiceBtn && state && state.currentEvent && !state.eventResolved) {
        const idx = parseInt(choiceBtn.dataset.choiceIdx || '-1', 10);
        const res = resolveEventChoice(state, idx);
        if (res) {
          showMilestone(res.milestone);
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      if (target.closest('#btn-event-next-turn')) {
        handleAdvanceTurn();
        return;
      }

      if (target.closest('#btn-edit-cmdr-traits')) {
        editingCommanderTraits = !editingCommanderTraits;
        commanderTraitWarning = null;
        renderCommanderSheet();
        return;
      }

      if (target.closest('#btn-edit-minion-traits')) {
        editingMinionTraits = !editingMinionTraits;
        minionTraitWarning = null;
        if (inspectedMinionId) renderMinionModal(inspectedMinionId);
        return;
      }

      const toggleTraitBtn = target.closest<HTMLElement>('[data-toggle-trait]');
      if (toggleTraitBtn && state && toggleTraitBtn.dataset.toggleTrait && toggleTraitBtn.dataset.traitTarget) {
        const traitId = toggleTraitBtn.dataset.toggleTrait;
        const targetKey = toggleTraitBtn.dataset.traitTarget;
        const isCommanderTarget = targetKey === 'commander' || targetKey === state.commander.id;
        const res = togglePermanentTrait(state, targetKey, traitId);
        if (!res.ok) {
          if (isCommanderTarget) {
            commanderTraitWarning = res.message;
            renderCommanderSheet();
          } else {
            minionTraitWarning = res.message;
            if (inspectedMinionId) renderMinionModal(inspectedMinionId);
          }
          return;
        }
        if (isCommanderTarget) commanderTraitWarning = null;
        else minionTraitWarning = null;
        hideTooltip();
        persistCurrentReign();
        renderAll();
        return;
      }

      const openM = target.closest<HTMLElement>('[data-open-minion]');
      if (openM?.dataset.openMinion) {
        if (castleModalOpen) closeCastleModal();
        if (inspectedMinionId !== openM.dataset.openMinion) {
          editingMinionTraits = false;
          minionTraitWarning = null;
        }
        inspectedMinionId = openM.dataset.openMinion;
        renderMinionModal(inspectedMinionId);
        return;
      }

      const actBtn = target.closest<HTMLElement>('[data-minion-action]');
      if (actBtn && state && actBtn.dataset.minionId && actBtn.dataset.minionAction) {
        const res = enginePerformMinionAction(
          state,
          actBtn.dataset.minionId,
          actBtn.dataset.minionAction as MinionActionType,
        );
        if (res) {
          showFeedbackBox(res.message, res.tone);
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      const mediateBtn = target.closest<HTMLElement>('[data-mediate-pair]');
      if (mediateBtn && state && mediateBtn.dataset.mediatePair) {
        const [idA, idB] = mediateBtn.dataset.mediatePair.split('::');
        if (idA && idB) {
          const res = engineMediateRivalry(state, idA, idB);
          if (res) {
            showFeedbackBox(res.message, res.tone);
            persistCurrentReign();
            renderAll();
          }
        }
        return;
      }

      const stokeBtn = target.closest<HTMLElement>('[data-stoke-pair]');
      if (stokeBtn && state && stokeBtn.dataset.stokePair) {
        const [idA, idB] = stokeBtn.dataset.stokePair.split('::');
        if (idA && idB) {
          const res = engineStokeRivalry(state, idA, idB);
          if (res) {
            showFeedbackBox(res.message, res.tone);
            persistCurrentReign();
            renderAll();
          }
        }
        return;
      }

      const roleBtn = target.closest<HTMLElement>('[data-assign-role]');
      if (roleBtn && state && roleBtn.dataset.minionId) {
        const raw = roleBtn.dataset.assignRole;
        const role: CourtRole = raw === 'NONE' || !raw ? null : (raw as CourtRole);
        const res = engineAssignRole(state, roleBtn.dataset.minionId, role);
        if (res) {
          showFeedbackBox(res.message, res.tone);
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      const sbBtn = target.closest<HTMLElement>('[data-toggle-sb]');
      if (sbBtn && state && sbBtn.dataset.toggleSb) {
        if (engineToggleSideboard(state, sbBtn.dataset.toggleSb)) {
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      const moveSpBtn = target.closest<HTMLElement>('[data-move-to-spell]');
      if (moveSpBtn && state && moveSpBtn.dataset.moveToSpell) {
        if (engineMoveMinionToSpellbook(state, moveSpBtn.dataset.moveToSpell)) {
          closeMinionModal();
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      const revFilterBtn = target.closest<HTMLElement>('[data-review-filter]');
      if (revFilterBtn?.dataset.reviewFilter) {
        reviewFilter = revFilterBtn.dataset.reviewFilter;
        renderReviewList();
        return;
      }

      const castBtn = target.closest<HTMLElement>('[data-cast-spell]');
      if (castBtn && state && castBtn.dataset.castSpell) {
        const sp = state.spells.find((s) => s.id === castBtn.dataset.castSpell);
        if (sp) {
          if (castleModalOpen) closeCastleModal();
          drawNextSpellEvent(state, sp);
          activeTab = 'event';
          persistCurrentReign();
          renderAll();
        }
        return;
      }

      const crownBtn = target.closest<HTMLElement>('[data-review-crown]');
      if (crownBtn?.dataset.reviewCrown) {
        const idx = parseInt(crownBtn.dataset.reviewCrown, 10);
        pendingParsedCards.forEach((c, i) => {
          c.isSelectedCommander = i === idx;
          if (i === idx) {
            c.cat = 'creature';
            if (!c.stats) {
              const gen = buildProceduralStatsAndTraits(c.name, 'Legendary Creature', c.colors);
              c.stats = gen.stats;
              c.traits = gen.traits;
            }
          }
        });
        renderReviewList();
        return;
      }

      const toggleBtn = target.closest<HTMLElement>('[data-review-toggle]');
      if (toggleBtn?.dataset.reviewToggle) {
        const idx = parseInt(toggleBtn.dataset.reviewToggle, 10);
        const card = pendingParsedCards[idx];
        if (card && !card.isSelectedCommander) {
          if (card.cat === 'creature') {
            card.cat = 'sorcery';
          } else {
            card.cat = 'creature';
            if (!card.stats) {
              const gen = buildProceduralStatsAndTraits(card.name, 'Creature', card.colors);
              card.stats = gen.stats;
              card.traits = gen.traits;
            }
          }
          renderReviewList();
        }
        return;
      }

      if (target.id === 'minion-modal') closeMinionModal();
      if (target.id === 'import-modal') closeImportModal();
      if (target.id === 'shared-chronicle-modal') closeSharedChronicleModal();
      if (target.id === 'castle-modal') closeCastleModal();
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        hideCardPreview();
        hideTooltip();
        closeMinionModal();
        closeImportModal();
        closeSharedChronicleModal();
        closeCastleModal();
      }
    },
    { signal },
  );

  // Light/Dark theme toggle
  const savedTheme = (() => {
    try {
      return localStorage.getItem('commanders_court_theme');
    } catch {
      return null;
    }
  })();
  if (
    savedTheme === 'light' ||
    (!savedTheme && window.matchMedia?.('(prefers-color-scheme: light)').matches)
  ) {
    document.documentElement.classList.add('light');
  }
  const themeBtn = byId('btn-theme-toggle');
  if (themeBtn) {
    const syncThemeBtn = () => {
      const isLight = document.documentElement.classList.contains('light');
      themeBtn.textContent = isLight ? '☾ Dark' : '☀ Light';
    };
    syncThemeBtn();
    themeBtn.addEventListener(
      'click',
      () => {
        document.documentElement.classList.toggle('light');
        const isLight = document.documentElement.classList.contains('light');
        try {
          localStorage.setItem('commanders_court_theme', isLight ? 'light' : 'dark');
        } catch {
          // Ignore private browsing storage restrictions
        }
        syncThemeBtn();
      },
      { signal },
    );
  }

  // Populate deck selector from PRESET_DECKS + locally saved decks before booting
  renderDeckSelector('krenko');
  renderSavedDecksManager();

  // Resume saved reign automatically if present; otherwise boot into Krenko's goblin court!
  if (!resumeSavedReign(true)) {
    loadPreset('krenko');
    renderDeckSelector('krenko');
  }
  void detectApiAvailability().then(() => {
    if (!signal.aborted) {
      syncSaveControls();
      void hydrateSavedDecksFromServer();
    }
  });
  void loadSharedChronicleFromUrl();

  return () => {
    if (serverSaveTimer) clearTimeout(serverSaveTimer);
    controller.abort();
  };
}
