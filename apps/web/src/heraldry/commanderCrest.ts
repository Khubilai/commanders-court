import { computeOpinion, type Entity, type GameState, type ManaColor, type SpellCard } from '@commanders-court/engine';

export type ReignTier = 'crisis' | 'strained' | 'steady' | 'golden';
export type AlertKind = 'plot' | 'stress' | 'authority' | 'strained' | 'golden' | null;

export interface EmblemSpec {
  id: string;
  label: string;
  subtype: string;
  svg: string;
}

export interface ReignStatus {
  tier: ReignTier;
  label: string;
  summary: string;
  alertKind: AlertKind;
  avgOpinion: number;
  activeMinions: number;
  sideboardedMinions: number;
  adoringCount: number;
  warmCount: number;
  neutralCount: number;
  hostileCount: number;
  plotCount: number;
  highestPlotProgress: number;
  stressToBreak: number;
  houseTitle: string;
  colorIdentityName: string;
  castleFlavor: string;
  emblem: EmblemSpec;
}

export interface CastleWingCard {
  name: string;
  kind: 'commander' | 'minion' | 'spell';
  id: string;
  colors: ManaColor[];
  manaCost?: string | null;
  subtitle?: string;
}

export interface CastleWingSummary {
  id: string;
  name: string;
  loreRole: string;
  icon: string;
  cards: CastleWingCard[];
}

const CANONICAL_WUBRG: ManaColor[] = ['W', 'U', 'B', 'R', 'G'];

const HERALDIC_PALETTE: Record<ManaColor, { base: string; light: string; dark: string }> = {
  W: { base: '#e6d8a2', light: '#f4ebc6', dark: '#c7b476' },
  U: { base: '#3d8cc9', light: '#6bb2e6', dark: '#276599' },
  B: { base: '#6e567d', light: '#8f75a0', dark: '#4c3959' },
  R: { base: '#cf563c', light: '#e87c63', dark: '#a33a24' },
  G: { base: '#3d8f59', light: '#61b57d', dark: '#27693e' },
  C: { base: '#838e9e', light: '#a5b0bf', dark: '#5e6878' },
};

const COLOR_IDENTITY_NAMES: Record<string, string> = {
  C: 'Colorless',
  W: 'Mono-White',
  U: 'Mono-Blue',
  B: 'Mono-Black',
  R: 'Mono-Red',
  G: 'Mono-Green',
  WU: 'Azorius',
  UB: 'Dimir',
  BR: 'Rakdos',
  RG: 'Gruul',
  WG: 'Selesnya',
  WB: 'Orzhov',
  UR: 'Izzet',
  BG: 'Golgari',
  WR: 'Boros',
  UG: 'Simic',
  WUB: 'Esper',
  UBR: 'Grixis',
  BRG: 'Jund',
  WRG: 'Naya',
  WUG: 'Bant',
  WBG: 'Abzan',
  WUR: 'Jeskai',
  UBG: 'Sultai',
  WBR: 'Mardu',
  URG: 'Temur',
  WUBR: 'Yore-Tiller',
  UBRG: 'Glint-Eye',
  WBRG: 'Dune-Brood',
  WURG: 'Ink-Treader',
  WUBG: 'Witch-Maw',
  WUBRG: 'Five-Color',
};

const CASTLE_STYLE_BY_KEY: Record<string, string> = {
  C: 'Relic Bastion',
  W: 'Ivory Citadel',
  U: 'Tideglass Spire',
  B: 'Obsidian Keep',
  R: 'Ember Stronghold',
  G: 'Briarwood Hold',
  WU: 'Ivory Senate Keep',
  UB: 'Shadowed Vault',
  BR: 'Cinder Manor',
  RG: 'Wildfire Fort',
  WG: 'Sunlit Conservatory',
  WB: 'Gilded Cathedral',
  UR: 'Aetherworks Tower',
  BG: 'Overgrown Crypt-Keep',
  WR: 'Sunforged Garrison',
  UG: 'Bio-Spire Haven',
  WUB: 'Filigree Sanctum',
  UBR: 'Dreadcourt Spire',
  BRG: 'Scorched Craghold',
  WRG: 'Suncrest Bastion',
  WUG: 'Alabaster Court',
  WBG: 'Ironbark Citadel',
  WUR: 'Cloudspire Monastery',
  UBG: 'Sunken Palace',
  WBR: 'Crimson Keep',
  URG: 'Stormpeak Hold',
  WUBG: 'Perfected Cathedral',
  WUBRG: 'Prismatic High Keep',
};

interface SubtypeRule {
  id: string;
  label: string;
  pattern: RegExp;
  castleNoun?: string;
  svg: string;
}

const SUBTYPE_RULES: SubtypeRule[] = [
  {
    id: 'phyrexian',
    label: 'Phyrexian Sigil',
    pattern: /\bphyrexian\b/i,
    castleNoun: 'Praetor Basilica',
    svg: `
      <circle cx="24" cy="22" r="6.8" fill="none" stroke="currentColor" stroke-width="2.5"/>
      <line x1="24" y1="11.5" x2="24" y2="32.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    `,
  },
  {
    id: 'goblin',
    label: 'Goblin Crest',
    pattern: /\bgoblin\b/i,
    castleNoun: 'Goblin Fort',
    svg: `
      <path d="M12 18 L18 19.5 L20 15.5 L24 18 L28 15.5 L30 19.5 L36 18 L31.5 24 C30.8 28.5 27.8 31.5 24 31.5 C20.2 31.5 17.2 28.5 16.5 24 Z" fill="currentColor"/>
      <circle cx="21" cy="23.5" r="1.4" fill="#14171e"/>
      <circle cx="27" cy="23.5" r="1.4" fill="#14171e"/>
      <path d="M20.5 27.6 Q24 29.6 27.5 27.6" fill="none" stroke="#14171e" stroke-width="1.3" stroke-linecap="round"/>
    `,
  },
  {
    id: 'vampire',
    label: 'Vampire Wings',
    pattern: /\bvampire\b/i,
    castleNoun: 'Vampire Keep',
    svg: `
      <path d="M24 17.5 L26.5 15 L29.5 17.5 L36 14.5 C35 19.5 33 23 30 25.5 C28.5 24 27 24.5 26 26 L24 31 L22 26 C21 24.5 19.5 24 18 25.5 C15 23 13 19.5 12 14.5 L18.5 17.5 L21.5 15 Z" fill="currentColor"/>
      <path d="M22.2 22.8 L22.9 25.4 L23.6 22.8 M24.4 22.8 L25.1 25.4 L25.8 22.8" fill="none" stroke="#14171e" stroke-width="1.1" stroke-linecap="round"/>
    `,
  },
  {
    id: 'squirrel',
    label: 'Squirrel Acorn',
    pattern: /\bsquirrel\b/i,
    castleNoun: 'Squirrel Warren',
    svg: `
      <path d="M24 12 C24 13.8 25.2 14.8 25.2 14.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M16.5 20.5 C16.5 16.2 19.8 14.5 24 14.5 C28.2 14.5 31.5 16.2 31.5 20.5 Z" fill="currentColor"/>
      <path d="M18 21.8 H30 C30 27.4 27.2 31 24 32.2 C20.8 31 18 27.4 18 21.8 Z" fill="currentColor"/>
      <line x1="17.2" y1="20.7" x2="30.8" y2="20.7" stroke="#14171e" stroke-width="1.2"/>
    `,
  },
  {
    id: 'angel',
    label: 'Angelic Wings',
    pattern: /\bangel\b/i,
    castleNoun: 'Seraphic Citadel',
    svg: `
      <ellipse cx="24" cy="14" rx="4.5" ry="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/>
      <path d="M23 19.5 C19.5 17.5 15.5 17.2 12.5 19 C13.2 22.5 15.2 25.2 18.2 26.2 C16.5 27.5 16.5 29.2 18 30.2 C20.5 29.5 22.5 27.5 23.4 25 Z" fill="currentColor"/>
      <path d="M25 19.5 C28.5 17.5 32.5 17.2 35.5 19 C34.8 22.5 32.8 25.2 29.8 26.2 C31.5 27.5 31.5 29.2 30 30.2 C27.5 29.5 25.5 27.5 24.6 25 Z" fill="currentColor"/>
    `,
  },
  {
    id: 'ninja',
    label: 'Shadow Shuriken',
    pattern: /\bninja|assassin\b/i,
    castleNoun: 'Shadow Sanctum',
    svg: `
      <path d="M24 11.5 L27 19 L34.5 22 L27 25 L24 32.5 L21 25 L13.5 22 L21 19 Z" fill="currentColor"/>
      <circle cx="24" cy="22" r="2.2" fill="#14171e"/>
    `,
  },
  {
    id: 'dragon',
    label: 'Dragon Crest',
    pattern: /\bdragon|drake|wyrm\b/i,
    castleNoun: 'Dragon Roost',
    svg: `
      <path d="M16 14 L20.5 18 L24 13.5 L27.5 18 L32 14 L30.5 21.5 L34.5 25 L28.5 27 L24 32 L19.5 27 L13.5 25 L17.5 21.5 Z" fill="currentColor"/>
      <path d="M20.5 22.5 L24 25 L27.5 22.5" fill="none" stroke="#14171e" stroke-width="1.3" stroke-linecap="round"/>
    `,
  },
  {
    id: 'elf',
    label: 'Elven Leaf',
    pattern: /\belf|dryad|faerie\b/i,
    castleNoun: 'Sylvan Spire',
    svg: `
      <path d="M24 12.5 C29.8 15.8 31.5 23.2 24 31.8 C16.5 23.2 18.2 15.8 24 12.5 Z" fill="currentColor"/>
      <path d="M24 15.2 V30.5 M24 21 L20.5 18.8 M24 24.5 L27.5 22.3" fill="none" stroke="#14171e" stroke-width="1.3" stroke-linecap="round"/>
    `,
  },
  {
    id: 'zombie',
    label: 'Necrotic Skull',
    pattern: /\bzombie|skeleton|lich|thrull\b/i,
    castleNoun: 'Necropolis Keep',
    svg: `
      <path d="M24 13.5 C19 13.5 16 17 16 21.5 C16 24.4 17.5 26.5 19.5 27.6 V30.5 H28.5 V27.6 C30.5 26.5 32 24.4 32 21.5 C32 17 29 13.5 24 13.5 Z" fill="currentColor"/>
      <circle cx="21" cy="21.5" r="2" fill="#14171e"/>
      <circle cx="27" cy="21.5" r="2" fill="#14171e"/>
      <path d="M22 27.5 V30.5 M24 27.5 V30.5 M26 27.5 V30.5" stroke="#14171e" stroke-width="1.2"/>
    `,
  },
  {
    id: 'wizard',
    label: 'Arcane Star',
    pattern: /\bwizard|warlock|sorcerer|shaman|druid|cleric\b/i,
    castleNoun: 'Arcane Tower',
    svg: `
      <path d="M24 11.5 L26.2 18.2 L32.5 15.5 L28.2 21.2 L34.5 23.5 L27.8 25.4 L30 31.5 L24 27.4 L18 31.5 L20.2 25.4 L13.5 23.5 L19.8 21.2 L15.5 15.5 L21.8 18.2 Z" fill="currentColor"/>
      <circle cx="24" cy="22.3" r="2" fill="#14171e"/>
    `,
  },
  {
    id: 'demon',
    label: 'Demonic Horns',
    pattern: /\bdemon|devil|imp|horror|nightmare\b/i,
    castleNoun: 'Abyssal Citadel',
    svg: `
      <path d="M14.5 14 C13.5 18.8 16 22 19 23.2 L19.5 27.5 L24 31.5 L28.5 27.5 L29 23.2 C32 22 34.5 18.8 33.5 14 C31.5 17.5 29.2 18.8 27 18.5 L24 20.5 L21 18.5 C18.8 18.8 16.5 17.5 14.5 14 Z" fill="currentColor"/>
      <circle cx="21.5" cy="24" r="1.2" fill="#14171e"/>
      <circle cx="26.5" cy="24" r="1.2" fill="#14171e"/>
    `,
  },
  {
    id: 'merfolk',
    label: 'Tide Trident',
    pattern: /\bmerfolk|pirate|kraken|leviathan|octopus|serpent\b/i,
    castleNoun: 'Tidebound Bastion',
    svg: `
      <path d="M24 12.5 V32 M17.5 15 V20.5 C17.5 23.2 20.4 24.5 24 24.5 C27.6 24.5 30.5 23.2 30.5 20.5 V15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M24 11.5 L21.8 15.2 H26.2 Z M17.5 13 L15.7 16 H19.3 Z M30.5 13 L28.7 16 H32.3 Z" fill="currentColor"/>
    `,
  },
  {
    id: 'spirit',
    label: 'Spectral Flame',
    pattern: /\bspirit|specter|wraith|shade|avatar|god\b/i,
    castleNoun: 'Ethereal Sanctum',
    svg: `
      <path d="M24 12 C28.5 16.5 31 20.5 30 25.5 C29.3 29 26.8 31.5 24 31.5 C21.2 31.5 18.7 29 18 25.5 C17 20.5 19.5 16.5 24 12 Z" fill="currentColor"/>
      <path d="M24 19.5 C25.8 21.8 26.4 24 25.6 26.3 C25.1 27.6 24.6 28.4 24 28.4 C23.4 28.4 22.9 27.6 22.4 26.3 C21.6 24 22.2 21.8 24 19.5 Z" fill="#14171e"/>
    `,
  },
  {
    id: 'construct',
    label: 'Artificer Gear',
    pattern: /\bconstruct|golem|artificer|myr|thopter|artifact|robot\b/i,
    castleNoun: 'Clockwork Foundry',
    svg: `
      <path d="M22.2 12.5 H25.8 L26.5 15.4 C27.4 15.7 28.2 16.2 28.9 16.8 L31.6 15.8 L33.4 18.8 L31.2 20.8 C31.4 21.6 31.4 22.4 31.2 23.2 L33.4 25.2 L31.6 28.2 L28.9 27.2 C28.2 27.8 27.4 28.3 26.5 28.6 L25.8 31.5 H22.2 L21.5 28.6 C20.6 28.3 19.8 27.8 19.1 27.2 L16.4 28.2 L14.6 25.2 L16.8 23.2 C16.6 22.4 16.6 21.6 16.8 20.8 L14.6 18.8 L16.4 15.8 L19.1 16.8 C19.8 16.2 20.6 15.7 21.5 15.4 Z" fill="currentColor"/>
      <circle cx="24" cy="22" r="3.4" fill="#14171e"/>
    `,
  },
  {
    id: 'beast',
    label: 'Feral Claws',
    pattern: /\bcat|wolf|werewolf|dog|bear|beast|dinosaur|hydra|boar|wurm|rat|frog|lizard\b/i,
    castleNoun: 'Wildheart Hold',
    svg: `
      <path d="M16.5 14.5 C18.5 19.5 19.5 24.5 18 30.5 M24 13 C25.2 19 25.2 25 24 31.5 M31.5 14.5 C29.5 19.5 28.5 24.5 30 30.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
    `,
  },
  {
    id: 'bird',
    label: 'Talon Crest',
    pattern: /\bbird|phoenix|griffin|owl|hawk|eagle\b/i,
    castleNoun: 'Aerie Keep',
    svg: `
      <path d="M24 14 L26.5 18.5 L35 16.5 L30.5 22.5 L33.5 26.5 L26.5 25.5 L24 31.5 L21.5 25.5 L14.5 26.5 L17.5 22.5 L13 16.5 L21.5 18.5 Z" fill="currentColor"/>
    `,
  },
  {
    id: 'treefolk',
    label: 'Worldtree Sigil',
    pattern: /\btreefolk|plant|fungus|saproling|elemental\b/i,
    castleNoun: 'Rootbound Keep',
    svg: `
      <path d="M24 12.5 C28.5 12.5 31.5 15.8 31.5 19.6 C31.5 22.6 29.2 24.8 26.2 25 V31.5 H21.8 V25 C18.8 24.8 16.5 22.6 16.5 19.6 C16.5 15.8 19.5 12.5 24 12.5 Z" fill="currentColor"/>
      <path d="M24 17.5 V25.5 M24 21.5 L21 19.5 M24 20.5 L27 18.5" fill="none" stroke="#14171e" stroke-width="1.3" stroke-linecap="round"/>
    `,
  },
  {
    id: 'eldrazi',
    label: 'Hedron Crest',
    pattern: /\beldrazi\b/i,
    castleNoun: 'Blind Eternities Monolith',
    svg: `
      <path d="M24 11.5 L32 22 L24 32.5 L16 22 Z" fill="currentColor"/>
      <path d="M24 16 L27.6 22 L24 28 L20.4 22 Z" fill="#14171e"/>
      <circle cx="24" cy="22" r="1.5" fill="currentColor"/>
    `,
  },
  {
    id: 'sliver',
    label: 'Hive Scythe',
    pattern: /\bsliver|insect|spider|tyranid\b/i,
    castleNoun: 'Hive Bastion',
    svg: `
      <path d="M16 14 C25.5 13 31.5 17.5 32.5 25.5 C28.5 22 24.5 21 20.5 23.5 L24 31.5 L18.5 28.5 C16.2 24.5 15.5 19 16 14 Z" fill="currentColor"/>
    `,
  },
  {
    id: 'knight',
    label: 'Sovereign Helm',
    pattern: /\bknight|soldier|warrior|samurai|paladin|berserker|barbarian\b/i,
    castleNoun: 'Warlord Keep',
    svg: `
      <path d="M24 13 C19.2 13 16.5 16.5 16.5 21.5 L18 29 L24 32 L30 29 L31.5 21.5 C31.5 16.5 28.8 13 24 13 Z" fill="currentColor"/>
      <path d="M19.2 21.5 H28.8 M24 21.5 V29.5" fill="none" stroke="#14171e" stroke-width="1.8" stroke-linecap="round"/>
    `,
  },
];

const FALLBACK_EMBLEM: EmblemSpec = {
  id: 'keep',
  label: 'Royal Keep',
  subtype: 'Sovereign',
  svg: `
    <path d="M15.5 29.5 V19 H18.5 V21.5 H21.2 V18 H26.8 V21.5 H29.5 V19 H32.5 V29.5 Z" fill="currentColor"/>
    <path d="M18.5 16.5 L20.5 13 L24 15.2 L27.5 13 L29.5 16.5 Z" fill="currentColor"/>
    <path d="M22.2 29.5 V25.2 C22.2 24.1 23 23.4 24 23.4 C25 23.4 25.8 24.1 25.8 25.2 V29.5 Z" fill="#14171e"/>
  `,
};

export function normalizeHeraldicColors(colors: ManaColor[] | undefined | null): ManaColor[] {
  const unique = new Set<ManaColor>();
  for (const c of colors || []) {
    if (CANONICAL_WUBRG.includes(c)) unique.add(c);
  }
  const ordered = CANONICAL_WUBRG.filter((c) => unique.has(c));
  return ordered.length ? ordered : ['C'];
}

export function getColorIdentityName(colors: ManaColor[]): string {
  const key = normalizeHeraldicColors(colors).join('');
  return COLOR_IDENTITY_NAMES[key] || 'Colorless';
}

export function extractHouseTitle(commanderName: string): string {
  const clean = (commanderName || 'Commander').trim();
  const base = clean.split(',')[0].split(/\bthe\b/i)[0].trim();
  const token = base || clean;
  return `House of ${token}`;
}

export function resolveCommanderEmblem(types: string): EmblemSpec {
  const typeText = types || '';
  // Prefer subtypes after the em-dash/hyphen when present so e.g. "Artifact Creature — Goblin" matches Goblin before Artifact
  const dashSplit = typeText.split(/[—–-]/);
  const subtypePart = dashSplit.length > 1 ? dashSplit.slice(1).join(' ') : typeText;

  for (const rule of SUBTYPE_RULES) {
    if (rule.pattern.test(subtypePart)) {
      const m = subtypePart.match(rule.pattern);
      const subtype = m ? m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase() : rule.label;
      return {
        id: rule.id,
        label: rule.label,
        subtype,
        svg: rule.svg,
      };
    }
  }
  // Fallback: also check full type line (e.g. Artifact Creature with uncommon subtype)
  for (const rule of SUBTYPE_RULES) {
    if (rule.pattern.test(typeText)) {
      return {
        id: rule.id,
        label: rule.label,
        subtype: rule.label,
        svg: rule.svg,
      };
    }
  }
  return FALLBACK_EMBLEM;
}

export function computeCastleFlavor(colors: ManaColor[], types: string): string {
  const ordered = normalizeHeraldicColors(colors);
  const key = ordered.join('');
  const identityName = getColorIdentityName(ordered);

  const dashSplit = (types || '').split(/[—–-]/);
  const subtypePart = dashSplit.length > 1 ? dashSplit.slice(1).join(' ') : types || '';
  for (const rule of SUBTYPE_RULES) {
    if (rule.castleNoun && rule.pattern.test(subtypePart)) {
      return `${identityName} ${rule.castleNoun}`;
    }
  }
  return CASTLE_STYLE_BY_KEY[key] || `${identityName} Keep`;
}

export function computeReignStatus(state: GameState): ReignStatus {
  const cmdr = state.commander;
  const active = state.minions.filter((m) => !m.sideboarded);
  const sideboardedMinions = state.minions.length - active.length;

  let adoringCount = 0;
  let warmCount = 0;
  let neutralCount = 0;
  let hostileCount = 0;
  let totalOpinion = 0;

  for (const m of active) {
    const score = computeOpinion(m, cmdr, state).score;
    totalOpinion += score;
    if (score >= 40) adoringCount += 1;
    else if (score >= 10) warmCount += 1;
    else if (score <= -20) hostileCount += 1;
    else neutralCount += 1;
  }

  const avgOpinion = active.length ? Math.round(totalOpinion / active.length) : 0;
  const plotCount = state.plots.length;
  const highestPlotProgress = plotCount
    ? Math.max(...state.plots.map((p) => p.progress))
    : 0;
  const stressToBreak = Math.max(0, 85 - state.stress);

  let tier: ReignTier = 'steady';
  let label = 'Steady Rule';
  let summary = 'The court is murmuring, mostly in your favor.';
  let alertKind: AlertKind = null;

  if (plotCount > 0) {
    tier = 'crisis';
    label = plotCount > 1 ? `${plotCount} Mutiny Plots` : 'Mutiny Brewing';
    summary = `Hostile courtiers are actively scheming (${highestPlotProgress}% max progress).`;
    alertKind = 'plot';
  } else if (state.authority <= 25) {
    tier = 'crisis';
    label = 'Command Zone in Peril';
    summary = 'Authority is dangerously low—at 0, the 99 will stage a mutiny.';
    alertKind = 'authority';
  } else if (state.stress >= 70) {
    tier = 'crisis';
    label = 'Near Stress Break';
    summary = `${stressToBreak} Stress away from a Stress Break (at 85).`;
    alertKind = 'stress';
  } else if (state.stress >= 50 || state.authority < 45 || hostileCount >= 3) {
    tier = 'strained';
    label =
      state.stress >= 50
        ? 'Frayed Nerves'
        : state.authority < 45
          ? 'Slipping Grip'
          : 'Restless Court';
    summary =
      state.stress >= 50
        ? `Stress is climbing (${stressToBreak} until break). Consider De-Stress.`
        : state.authority < 45
          ? 'Authority is dipping below comfortable levels. Rally the 99.'
          : `${hostileCount} hostile minions may spark a mutiny plot soon.`;
    alertKind = 'strained';
  } else if (state.authority >= 75 && state.stress < 35 && avgOpinion >= 25) {
    tier = 'golden';
    label = 'Golden Reign';
    summary = 'High Authority, cool head, and a loyal Court behind your Throne.';
    alertKind = 'golden';
  }

  return {
    tier,
    label,
    summary,
    alertKind,
    avgOpinion,
    activeMinions: active.length,
    sideboardedMinions,
    adoringCount,
    warmCount,
    neutralCount,
    hostileCount,
    plotCount,
    highestPlotProgress,
    stressToBreak,
    houseTitle: extractHouseTitle(cmdr.name),
    colorIdentityName: getColorIdentityName(cmdr.colors),
    castleFlavor: computeCastleFlavor(cmdr.colors, cmdr.types),
    emblem: resolveCommanderEmblem(cmdr.types),
  };
}

function hashId(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0).toString(36);
}

function renderHeraldicField(colors: ManaColor[], gradPrefix: string): { defs: string; shapes: string } {
  const count = colors.length;
  const p = (idx: number) => HERALDIC_PALETTE[colors[idx] || 'C'] || HERALDIC_PALETTE.C;

  if (count === 1) {
    const pal = p(0);
    return {
      defs: `<linearGradient id="${gradPrefix}_0" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="${pal.light}"/>
        <stop offset="55%" stop-color="${pal.base}"/>
        <stop offset="100%" stop-color="${pal.dark}"/>
      </linearGradient>`,
      shapes: `<rect x="4" y="2" width="40" height="44" fill="url(#${gradPrefix}_0)"/>`,
    };
  }

  if (count === 2) {
    const p0 = p(0);
    const p1 = p(1);
    return {
      defs: `
        <linearGradient id="${gradPrefix}_0" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p0.light}"/><stop offset="100%" stop-color="${p0.base}"/>
        </linearGradient>
        <linearGradient id="${gradPrefix}_1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p1.base}"/><stop offset="100%" stop-color="${p1.dark}"/>
        </linearGradient>
      `,
      shapes: `
        <polygon points="4,2 44,2 4,46" fill="url(#${gradPrefix}_0)"/>
        <polygon points="44,2 44,46 4,46" fill="url(#${gradPrefix}_1)"/>
        <line x1="42" y1="4" x2="6" y2="44" stroke="rgba(17,19,23,0.34)" stroke-width="1"/>
      `,
    };
  }

  if (count === 3) {
    // Classic medieval tierced in pall (Y-division)
    return {
      defs: '',
      shapes: `
        <polygon points="4,2 44,2 24,23" fill="${p(0).base}"/>
        <polygon points="4,2 24,23 24,46 4,46" fill="${p(1).base}"/>
        <polygon points="44,2 44,46 24,46 24,23" fill="${p(2).base}"/>
        <path d="M6 6 L24 23 L42 6 M24 23 V45" fill="none" stroke="rgba(17,19,23,0.34)" stroke-width="1"/>
      `,
    };
  }

  if (count === 4) {
    // Classic heraldic quarterly
    return {
      defs: '',
      shapes: `
        <rect x="4" y="2" width="20" height="21" fill="${p(0).base}"/>
        <rect x="24" y="2" width="20" height="21" fill="${p(1).base}"/>
        <rect x="4" y="23" width="20" height="23" fill="${p(2).base}"/>
        <rect x="24" y="23" width="20" height="23" fill="${p(3).base}"/>
        <path d="M24 3 V45 M5 23 H43" fill="none" stroke="rgba(17,19,23,0.34)" stroke-width="1"/>
      `,
    };
  }

  // 5-color WUBRG sunburst (gyronny of 5 from shield center 24,23)
  const cx = 24;
  const cy = 23;
  const r = 34;
  const wedges: string[] = [];
  const dividers: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    const a0 = ((-90 - 36) + i * 72) * (Math.PI / 180);
    const a1 = ((-90 - 36) + (i + 1) * 72) * (Math.PI / 180);
    const x0 = (cx + Math.cos(a0) * r).toFixed(1);
    const y0 = (cy + Math.sin(a0) * r).toFixed(1);
    const x1 = (cx + Math.cos(a1) * r).toFixed(1);
    const y1 = (cy + Math.sin(a1) * r).toFixed(1);
    wedges.push(`<polygon points="${cx},${cy} ${x0},${y0} ${x1},${y1}" fill="${p(i).base}"/>`);
    dividers.push(`<line x1="${cx}" y1="${cy}" x2="${x0}" y2="${y0}" stroke="rgba(17,19,23,0.3)" stroke-width="0.9"/>`);
  }
  return {
    defs: '',
    shapes: `${wedges.join('')}${dividers.join('')}`,
  };
}

export function renderCommanderCrestSVG(
  commander: Pick<Entity, 'name' | 'colors' | 'types'>,
  status?: Pick<ReignStatus, 'tier' | 'emblem'>,
  instanceKey = 'sheet',
): string {
  const orderedColors = normalizeHeraldicColors(commander.colors);
  const emblem = status?.emblem || resolveCommanderEmblem(commander.types);
  const tier: ReignTier = status?.tier || 'steady';
  const uid = `hc_${hashId(`${commander.name}_${orderedColors.join('')}_${instanceKey}`)}`;

  const shieldPath = 'M24 4 L40 9.5 V22 C40 32.5 33 39.5 24 43.5 C15 39.5 8 32.5 8 22 V9.5 Z';
  const innerRimPath = 'M24 6.2 L38 11 V22 C38 31.2 31.8 37.5 24 41.2 C16.2 37.5 10 31.2 10 22 V11 Z';

  const rimColor =
    tier === 'crisis'
      ? '#e56464'
      : tier === 'strained'
        ? '#e5a93c'
        : tier === 'golden'
          ? '#f0c451'
          : 'rgba(240, 224, 185, 0.72)';

  const field = renderHeraldicField(orderedColors, uid);

  return `<svg viewBox="0 0 48 48" class="w-full h-full block" aria-hidden="true">
    <defs>
      <clipPath id="${uid}_clip">
        <path d="${shieldPath}"/>
      </clipPath>
      <linearGradient id="${uid}_sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.24"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0.04"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.26"/>
      </linearGradient>
      ${field.defs}
    </defs>
    <g clip-path="url(#${uid}_clip)">
      ${field.shapes}
      <rect x="4" y="2" width="40" height="44" fill="url(#${uid}_sheen)"/>
    </g>
    <path d="${innerRimPath}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.8"/>
    <path d="${shieldPath}" fill="none" stroke="${rimColor}" stroke-width="${tier === 'steady' ? '1.7' : '2.1'}" stroke-linejoin="round"/>
    <g style="color:#111317" opacity="0.55" transform="translate(0, 1)">
      ${emblem.svg}
    </g>
    <g style="color:#fbf7ec">
      ${emblem.svg}
    </g>
  </svg>`;
}

export function classifySpellWing(spell: Pick<SpellCard, 'cat' | 'types'>):
  | 'library'
  | 'armory'
  | 'stables'
  | 'treasury'
  | 'edicts'
  | 'guests'
  | 'grounds' {
  if (spell.cat === 'instant' || spell.cat === 'sorcery') return 'library';
  if (spell.cat === 'enchantment') return 'edicts';
  if (spell.cat === 'planeswalker') return 'guests';
  if (spell.cat === 'land') return 'grounds';
  if (spell.cat === 'artifact') {
    if (/\bequipment\b/i.test(spell.types || '')) return 'armory';
    if (/\bvehicle\b/i.test(spell.types || '')) return 'stables';
    return 'treasury';
  }
  return 'library';
}

export function computeCastleWings(state: GameState): CastleWingSummary[] {
  const activeMinions = state.minions.filter((m) => !m.sideboarded);
  const benchedMinions = state.minions.filter((m) => m.sideboarded);

  const buckets: Record<
    'library' | 'armory' | 'stables' | 'treasury' | 'edicts' | 'guests' | 'grounds',
    CastleWingCard[]
  > = {
    library: [],
    armory: [],
    stables: [],
    treasury: [],
    edicts: [],
    guests: [],
    grounds: [],
  };

  for (const s of state.spells) {
    const key = classifySpellWing(s);
    buckets[key].push({
      id: s.id,
      name: s.name,
      kind: 'spell',
      colors: s.colors,
      manaCost: s.manaCost,
      subtitle: s.types,
    });
  }

  const wings: CastleWingSummary[] = [
    {
      id: 'throne',
      name: 'Throne Room',
      loreRole: 'Command Zone — Sovereign seat of Authority & Stress',
      icon: '👑',
      cards: [
        {
          id: state.commander.id,
          name: state.commander.name,
          kind: 'commander',
          colors: state.commander.colors,
          manaCost: state.commander.manaCost,
          subtitle: state.commander.types,
        },
      ],
    },
    {
      id: 'court',
      name: 'The Great Hall (Court)',
      loreRole: 'Active Creature minions with opinions, traits, and rivalries',
      icon: '⚔️',
      cards: activeMinions.map((m) => ({
        id: m.id,
        name: m.name,
        kind: 'minion',
        colors: m.colors,
        manaCost: m.manaCost,
        subtitle: m.types,
      })),
    },
    {
      id: 'library',
      name: 'The Grand Library',
      loreRole: 'Instants & Sorceries shelved as scrolls and arcane rituals',
      icon: '📜',
      cards: buckets.library,
    },
    {
      id: 'treasury',
      name: 'The Treasury',
      loreRole: 'Artifacts, mana rocks, and relics hoarded in the vault',
      icon: '💰',
      cards: buckets.treasury,
    },
    {
      id: 'armory',
      name: 'The Armory',
      loreRole: 'Equipment racked and waiting to be issued (or stolen)',
      icon: '🛡️',
      cards: buckets.armory,
    },
    {
      id: 'stables',
      name: 'The Stables',
      loreRole: 'Vehicles parked in the outer yard awaiting crews',
      icon: '🐎',
      cards: buckets.stables,
    },
    {
      id: 'edicts',
      name: 'Edicts & Tapestries',
      loreRole: 'Enchantments woven into castle laws, wards, and walls',
      icon: '✨',
      cards: buckets.edicts,
    },
    {
      id: 'guests',
      name: 'The Guest Wing',
      loreRole: 'Visiting Planeswalker VIPs — dignitaries, never vassals',
      icon: '🌟',
      cards: buckets.guests,
    },
    {
      id: 'grounds',
      name: 'Castle Grounds & Estates',
      loreRole: 'Notable non-basic utility lands and mana veins',
      icon: '🏰',
      cards: buckets.grounds,
    },
    {
      id: 'dungeons',
      name: 'The Dungeons',
      loreRole: 'Sideboarded minions cooling off after mutinous antics',
      icon: '⛓️',
      cards: benchedMinions.map((m) => ({
        id: m.id,
        name: m.name,
        kind: 'minion',
        colors: m.colors,
        manaCost: m.manaCost,
        subtitle: m.types,
      })),
    },
  ];

  return wings;
}
