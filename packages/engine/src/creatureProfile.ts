import type {
  CreatureAbilityTag,
  CreatureProfile,
  CreatureStatArchetype,
  Entity,
  Stats,
} from './types.js';

export interface AbilityBadgeMeta {
  tag: CreatureAbilityTag;
  label: string;
  icon: string;
  kind: 'keyword' | 'role';
}

export const CREATURE_ABILITY_META: Record<CreatureAbilityTag, AbilityBadgeMeta> = {
  // Evergreen / combat keywords
  flying: { tag: 'flying', label: 'Flying', icon: '🪽', kind: 'keyword' },
  deathtouch: { tag: 'deathtouch', label: 'Deathtouch', icon: '☠️', kind: 'keyword' },
  lifelink: { tag: 'lifelink', label: 'Lifelink', icon: '💖', kind: 'keyword' },
  haste: { tag: 'haste', label: 'Haste', icon: '⚡', kind: 'keyword' },
  vigilance: { tag: 'vigilance', label: 'Vigilance', icon: '👁️', kind: 'keyword' },
  trample: { tag: 'trample', label: 'Trample', icon: '🦏', kind: 'keyword' },
  first_strike: { tag: 'first_strike', label: 'First Strike', icon: '🗡️', kind: 'keyword' },
  double_strike: { tag: 'double_strike', label: 'Double Strike', icon: '⚔️', kind: 'keyword' },
  menace: { tag: 'menace', label: 'Menace', icon: '😈', kind: 'keyword' },
  reach: { tag: 'reach', label: 'Reach', icon: '🏹', kind: 'keyword' },
  defender: { tag: 'defender', label: 'Defender', icon: '🧱', kind: 'keyword' },
  hexproof: { tag: 'hexproof', label: 'Hexproof', icon: '🛡️', kind: 'keyword' },
  shroud: { tag: 'shroud', label: 'Shroud', icon: '🌫️', kind: 'keyword' },
  ward: { tag: 'ward', label: 'Ward', icon: '🔮', kind: 'keyword' },
  indestructible: { tag: 'indestructible', label: 'Indestructible', icon: '💎', kind: 'keyword' },
  flash: { tag: 'flash', label: 'Flash', icon: '✨', kind: 'keyword' },
  // Oracle-text functional roles
  mana_dork: { tag: 'mana_dork', label: 'Mana Dork', icon: '🌿', kind: 'role' },
  treasure_maker: { tag: 'treasure_maker', label: 'Treasure Maker', icon: '🪙', kind: 'role' },
  card_draw: { tag: 'card_draw', label: 'Card Draw', icon: '📜', kind: 'role' },
  scry_surveil: { tag: 'scry_surveil', label: 'Scry / Surveil', icon: '🔭', kind: 'role' },
  token_maker: { tag: 'token_maker', label: 'Token Maker', icon: '🐝', kind: 'role' },
  sac_outlet: { tag: 'sac_outlet', label: 'Sac Outlet', icon: '🩸', kind: 'role' },
  death_trigger: { tag: 'death_trigger', label: 'Death Trigger', icon: '💀', kind: 'role' },
  etb_value: { tag: 'etb_value', label: 'ETB Value', icon: '🚪', kind: 'role' },
  graveyard_recursion: { tag: 'graveyard_recursion', label: 'Crypt Recursion', icon: '🪦', kind: 'role' },
  lifegain_drain: { tag: 'lifegain_drain', label: 'Lifegain / Drain', icon: '🍷', kind: 'role' },
  lord_buffer: { tag: 'lord_buffer', label: 'Tribal Lord', icon: '🚩', kind: 'role' },
  counters_matter: { tag: 'counters_matter', label: 'Counters', icon: '✦', kind: 'role' },
  pinger_burn: { tag: 'pinger_burn', label: 'Pinger / Burn', icon: '🔥', kind: 'role' },
  tax_stax: { tag: 'tax_stax', label: 'Tax / Stax', icon: '⚖️', kind: 'role' },
  theft_mill: { tag: 'theft_mill', label: 'Theft / Mill', icon: '🗝️', kind: 'role' },
};

export const STAT_ARCHETYPE_META: Record<
  CreatureStatArchetype,
  { label: string; icon: string; desc: string }
> = {
  variable_pt: { label: 'Variable */*', icon: '✳️', desc: 'Power or Toughness scales dynamically with the board.' },
  wall_defender: { label: 'Castle Wall', icon: '🧱', desc: 'Built to hold the line rather than swing recklessly.' },
  colossus: { label: 'Colossus', icon: '⛰️', desc: 'Massive battlefield presence that towers over the Great Hall.' },
  glass_cannon: { label: 'Glass Cannon', icon: '💥', desc: 'Hits like a freight train, shatters in a stiff breeze.' },
  fragile_one_toughness: { label: '1-Toughness', icon: '🪶', desc: 'Dangerously fragile—lives in quiet terror of Skullclamp.' },
  small_fry: { label: 'Small Fry', icon: '🐁', desc: 'Tiny 1/1 (or smaller) courtier punching above their weight.' },
  overcosted_bomb: { label: 'Late-Game Bomb', icon: '👑', desc: 'High mana value heavyweight built for dramatic late turns.' },
  cheap_engine: { label: 'Low-Curve Engine', icon: '⚙️', desc: 'Efficient early drop that powers the deck from Turn 1–2.' },
  balanced: { label: 'Balanced Body', icon: '⚔️', desc: 'Reliable all-around battlefield contributor.' },
};

const KEYWORD_PATTERNS: Array<[CreatureAbilityTag, string, RegExp]> = [
  ['double_strike', 'Double Strike', /\bdouble strike\b/i],
  ['first_strike', 'First Strike', /\bfirst strike\b/i],
  ['flying', 'Flying', /\bflying\b/i],
  ['deathtouch', 'Deathtouch', /\bdeathtouch\b/i],
  ['lifelink', 'Lifelink', /\blifelink\b/i],
  ['haste', 'Haste', /\bhaste\b/i],
  ['vigilance', 'Vigilance', /\bvigilance\b/i],
  ['trample', 'Trample', /\btrample\b/i],
  ['menace', 'Menace', /\bmenace\b/i],
  ['reach', 'Reach', /\breach\b/i],
  ['defender', 'Defender', /\bdefender\b/i],
  ['hexproof', 'Hexproof', /\bhexproof\b/i],
  ['shroud', 'Shroud', /\bshroud\b/i],
  ['ward', 'Ward', /\bward\b/i],
  ['indestructible', 'Indestructible', /\bindestructible\b/i],
  ['flash', 'Flash', /\bflash\b/i],
];

const KEYWORD_TO_TAG: Record<string, CreatureAbilityTag> = {
  flying: 'flying',
  deathtouch: 'deathtouch',
  lifelink: 'lifelink',
  haste: 'haste',
  vigilance: 'vigilance',
  trample: 'trample',
  'first strike': 'first_strike',
  'double strike': 'double_strike',
  menace: 'menace',
  reach: 'reach',
  defender: 'defender',
  hexproof: 'hexproof',
  shroud: 'shroud',
  ward: 'ward',
  indestructible: 'indestructible',
  flash: 'flash',
};

/**
 * Deterministic mana-value parser for MTG mana cost strings like "{2}{U}{U}" or "{X}{G}{G}".
 */
export function parseCmcFromManaCost(manaCost?: string | null): number | null {
  if (!manaCost || !manaCost.includes('{')) return null;
  const front = manaCost.split('//')[0];
  const matches = [...front.matchAll(/\{([^}]+)\}/g)];
  if (matches.length === 0) return null;

  let total = 0;
  for (const [, raw] of matches) {
    const token = raw.trim().toUpperCase();
    if (token === 'X' || token === 'Y' || token === 'Z') continue;
    if (/^\d+$/.test(token)) {
      total += parseInt(token, 10);
    } else if (/^2\/[WUBRG]$/.test(token)) {
      total += 2;
    } else {
      total += 1;
    }
  }
  return total;
}

/**
 * Extracts normalized keyword names and corresponding CreatureAbilityTags from Scryfall keywords + oracle text.
 */
export function extractKeywordsAndTags(
  oracleText?: string | null,
  rawKeywords?: string[] | null,
): { keywords: string[]; keywordTags: CreatureAbilityTag[] } {
  const kwSet = new Set<string>();
  const tagSet = new Set<CreatureAbilityTag>();

  if (Array.isArray(rawKeywords)) {
    for (const raw of rawKeywords) {
      const clean = String(raw || '').trim();
      if (!clean) continue;
      const mapped = KEYWORD_TO_TAG[clean.toLowerCase()];
      if (mapped) {
        tagSet.add(mapped);
        kwSet.add(CREATURE_ABILITY_META[mapped].label);
      } else {
        kwSet.add(clean);
      }
    }
  }

  const text = (oracleText || '').trim();
  if (text) {
    // Strip parenthesized reminder text so "(This creature can't be blocked except by creatures with flying or reach.)"
    // doesn't falsely grant Reach to a Flying creature.
    const withoutReminder = text.replace(/\([^)]*\)/g, ' ');
    for (const [tag, label, rx] of KEYWORD_PATTERNS) {
      // Only match keyword ability lines or standalone keyword phrasing (avoid "creatures with flying" / "loses flying")
      const grantedLines = withoutReminder
        .split(/\n+/)
        .filter((line) => !/\b(creatures? with|target .* gains?|loses?|without|can't have|blocking creatures with)\b/i.test(line));
      if (grantedLines.some((line) => rx.test(line))) {
        tagSet.add(tag);
        kwSet.add(label);
      }
    }
  }

  return {
    keywords: [...kwSet],
    keywordTags: [...tagSet],
  };
}

export interface ComputeCreatureProfileInput {
  name?: string;
  types?: string;
  stats?: Stats | null;
  printedPower?: string | null;
  printedToughness?: string | null;
  manaCost?: string | null;
  cmc?: number | null;
  oracleText?: string | null;
  keywords?: string[] | null;
}

/**
 * Computes a deterministic MTG stat & ability profile for a Creature card or Entity.
 */
export function computeCreatureProfile(input: ComputeCreatureProfileInput): CreatureProfile {
  const cmc =
    typeof input.cmc === 'number' && Number.isFinite(input.cmc)
      ? input.cmc
      : parseCmcFromManaCost(input.manaCost);

  const { keywords, keywordTags } = extractKeywordsAndTags(input.oracleText, input.keywords);
  const tags = new Set<CreatureAbilityTag>(keywordTags);

  const ox = (input.oracleText || '').toLowerCase();
  const tl = (input.types || '').toLowerCase();
  const nm = (input.name || '').toLowerCase();

  // Type-line / offline heuristics when oracle text isn't present
  if (tl.includes('wall') && !tags.has('defender')) {
    tags.add('defender');
    if (!keywords.includes('Defender')) keywords.push('Defender');
  }
  if ((tl.includes('angel') || tl.includes('dragon') || tl.includes('sphinx') || tl.includes('bird') || tl.includes('thopter')) && !ox && !tags.has('flying')) {
    tags.add('flying');
    if (!keywords.includes('Flying')) keywords.push('Flying');
  }

  // Oracle-text functional role parsing
  if (
    /\{t\}[^.\n]*:\s*add\b/i.test(ox) ||
    /\badd one mana of any color\b/i.test(ox) ||
    /\badd \{[wubrgc]\}/i.test(ox) ||
    /\b(birds of paradise|llanowar elves|elvish mystic|fyndhorn elves|bloom tender)\b/i.test(nm)
  ) {
    tags.add('mana_dork');
  }

  if (
    /\btreasure token/i.test(ox) ||
    /\b(dockside extortionist|pitiless plunderer|tireless provisioner|ragavan|lotho|prosper)\b/i.test(nm)
  ) {
    tags.add('treasure_maker');
  }

  if (
    /\bdraw (?:a |two |three |four |x |\d+ )?cards?\b/i.test(ox) ||
    /\b(esper sentinel|consecrated sphinx|toski|baleful strix|fathom mage|niv-mizzet|nekusar|yuriko)\b/i.test(nm)
  ) {
    tags.add('card_draw');
  }

  if (/\b(scry|surveil)\s+\d+/i.test(ox)) {
    tags.add('scry_surveil');
  }

  if (
    /\bcreate (?:a |an |two |three |x |\d+ )?.*token/i.test(ox) ||
    /\b(krenko|chatterfang|edgar markov|scute swarm|avenger of zendikar|elenda|deep forest hermit|lathril)\b/i.test(nm)
  ) {
    tags.add('token_maker');
  }

  if (
    /\bsacrifice (?:a |another )?(?:creature|goblin|vampire|squirrel|artifact|permanent)/i.test(ox) ||
    /\b(skirk prospector|falkenrath aristocrat|goblin trashmaster|ravenous squirrel|korvold|pashalik mons|sakura-tribe elder)\b/i.test(nm)
  ) {
    tags.add('sac_outlet');
  }

  if (
    /\bwhenever (?:this creature|a creature|another creature|.*?) dies\b/i.test(ox) ||
    /\bwhen (?:this creature|.*?) dies\b/i.test(ox) ||
    /\b(blood artist|zulaport cutthroat|elenda|pitiless plunderer|pashalik mons|solemn simulacrum|meren)\b/i.test(nm)
  ) {
    tags.add('death_trigger');
  }

  if (
    /\bwhen (?:this creature|.*?) enters\b/i.test(ox) ||
    /\bwhenever (?:another |a )?creature (?:you control )?enters\b/i.test(ox) ||
    /\b(eternal witness|solemn simulacrum|dockside extortionist|craterhoof behemoth|goblin matron|muxus|deepglow skate|gray merchant|purphoros|witty roastmaster|baleful strix|thassa's oracle)\b/i.test(nm)
  ) {
    tags.add('etb_value');
  }

  if (
    /\bfrom (?:your |a )?graveyard\b/i.test(ox) ||
    /\b(muldrotha|meren|sun titan|eternal witness|squee, the immortal)\b/i.test(nm)
  ) {
    tags.add('graveyard_recursion');
  }

  if (
    tags.has('lifelink') ||
    /\b(gain(?:s)? (?:\d+|x|that much) life|each opponent loses \d+ life and you gain)\b/i.test(ox) ||
    /\b(blood artist|zulaport cutthroat|vito|sheoldred, the apocalypse|gray merchant|malakir bloodwitch)\b/i.test(nm)
  ) {
    tags.add('lifegain_drain');
  }

  if (
    /\bother [a-z\s]+ (?:creatures? )?you control get \+\d+\/\+\d+/i.test(ox) ||
    /\bcreatures you control get \+\d+\/\+\d+/i.test(ox) ||
    /\b(goblin chieftain|goblin warchief|stromkirk captain|captivating vampire|squirrel sovereign|elesh norn|craterhoof behemoth)\b/i.test(nm)
  ) {
    tags.add('lord_buffer');
  }

  if (
    /\b(\+1\/\+1 counter|proliferate|experience counter)\b/i.test(ox) ||
    /\b(atraxa|vorinclex|corpsejack menace|deepglow skate|tekuthal|ezuri|master biomancer|flux channeler|drana, liberator|cordial vampire)\b/i.test(nm)
  ) {
    tags.add('counters_matter');
  }

  if (
    /\bdeals \d+ damage to (?:any target|each opponent|target)/i.test(ox) ||
    /\b(goblin sharpshooter|purphoros|witty roastmaster|niv-mizzet|nekusar|pashalik mons)\b/i.test(nm)
  ) {
    tags.add('pinger_burn');
  }

  if (
    /(unless .* pays \{|opponents can't cast|spells your opponents cast cost \{|control your opponents)/i.test(ox) ||
    /\b(esper sentinel|drannith magistrate|opposition agent|sheoldred)\b/i.test(nm)
  ) {
    tags.add('tax_stax');
  }

  if (
    /\b(mills? \d+|exile the top card of .* opponent's library|gain control of target)\b/i.test(ox) ||
    /\b(ragavan|fallen shinobi|opposition agent|olivia voldaren|captivating vampire)\b/i.test(nm)
  ) {
    tags.add('theft_mill');
  }

  // Derive stat archetype
  const power = input.stats?.power ?? 2;
  const toughness = input.stats?.toughness ?? 2;
  const hasVariablePT =
    /[*xX]/.test(input.printedPower || '') || /[*xX]/.test(input.printedToughness || '');

  let statArchetype: CreatureStatArchetype = 'balanced';
  if (hasVariablePT) {
    statArchetype = 'variable_pt';
  } else if (tags.has('defender') || (power === 0 && toughness >= 3)) {
    statArchetype = 'wall_defender';
  } else if (power >= 6 || toughness >= 6 || power + toughness >= 10) {
    statArchetype = 'colossus';
  } else if (power >= toughness + 2 || (toughness <= 1 && power >= 3)) {
    statArchetype = 'glass_cannon';
  } else if (toughness === 1) {
    statArchetype =
      power <= 1 && !tags.has('deathtouch')
        ? 'fragile_one_toughness'
        : 'fragile_one_toughness';
  } else if (power <= 1 && toughness <= 1 && !tags.has('deathtouch')) {
    statArchetype = 'small_fry';
  } else if (cmc !== null && cmc >= 6) {
    statArchetype = 'overcosted_bomb';
  } else if (cmc !== null && cmc <= 2 && tags.size > 0) {
    statArchetype = 'cheap_engine';
  }

  return {
    keywords,
    abilityTags: [...tags],
    statArchetype,
    cmc,
  };
}

/**
 * Returns the CreatureProfile for an Entity, computing a fallback deterministically
 * if the entity was restored from an older campaign save.
 */
export function getEntityProfile(entity: Entity): CreatureProfile {
  if (entity.abilityTags && entity.statArchetype) {
    return {
      keywords: entity.keywords ? [...entity.keywords] : [],
      abilityTags: [...entity.abilityTags],
      statArchetype: entity.statArchetype,
      cmc: entity.cmc ?? parseCmcFromManaCost(entity.manaCost),
    };
  }
  return computeCreatureProfile({
    name: entity.name,
    types: entity.types,
    stats: entity.baseStats,
    printedPower: entity.printedPower,
    printedToughness: entity.printedToughness,
    manaCost: entity.manaCost,
    cmc: entity.cmc,
    oracleText: entity.oracleText,
    keywords: entity.keywords,
  });
}

export function entityHasAbility(entity: Entity, tag: CreatureAbilityTag): boolean {
  return getEntityProfile(entity).abilityTags.includes(tag);
}

export function entityHasAnyAbility(entity: Entity, tags: CreatureAbilityTag[]): boolean {
  const profileTags = getEntityProfile(entity).abilityTags;
  return tags.some((t) => profileTags.includes(t));
}
