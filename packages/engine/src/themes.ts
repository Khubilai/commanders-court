import type { CardCategory, CardThemeTag, ManaColor } from './types.js';

export interface ThemeTagRule {
  tag: CardThemeTag;
  label: string;
  nameRx: RegExp;
  oracleRx?: RegExp;
  flavorRx?: RegExp;
  typeRx?: RegExp;
  /** Exclude cards matching this regex on type_line (e.g. Equipment swords named "Sword of Feast and Famine") */
  excludeTypeRx?: RegExp;
  /** Exclude cards matching this regex on name */
  excludeNameRx?: RegExp;
}

export const CARD_THEME_RULES: readonly ThemeTagRule[] = [
  {
    tag: 'feast',
    label: 'Royal Feast & Banquet',
    nameRx:
      /\b(feast|banquet|dine|dinner|supper|pie|bake|food|harvest|revel|goblet|toast|bread|cake|sweettooth|ginger|catering|kitchen|second breakfast)\b/i,
    oracleRx: /\bfood token|create a food|sacrifice a food|gain .* life.*food/i,
    flavorRx: /\b(feast|banquet|table|goblet|supper|dinner|appetite|delicacy|recipe|second breakfast)\b/i,
    typeRx: /\bfood\b/i,
    excludeTypeRx: /\bequipment\b/i,
    excludeNameRx: /\bsword of\b/i,
  },
  {
    tag: 'blood_ritual',
    label: 'Crimson Blood Ritual',
    nameRx:
      /\b(blood|crimson|sanguine|exsanguinate|siphon|vampir|hemorrhage|chalice of blood|bloodline|ichor)\b/i,
    oracleRx: /\bblood token|create a blood|each opponent loses .* life and you gain|drain|vampire you control/i,
    flavorRx: /\b(blood|crimson|vein|chalice|thirst|fang|vampire)\b/i,
    typeRx: /\bblood\b/i,
  },
  {
    tag: 'heist_bribe',
    label: 'Vault Heist & Bribery',
    nameRx:
      /\b(heist|bribe|bribery|extort|plunder|smuggle|black market|ransom|booty|robbery|burglar|cutthroat|big score|unexpected windfall|pirate's pillage|blood money)\b/i,
    oracleRx: /\bcreate (?:a |two |three |x |\d+ )?treasure tokens?|gain control of target .* you don't control|opponents? may pay/i,
    flavorRx: /\b(bribe|vault|coin|ransom|smuggle|plunder|gold|price|purse|ledger)\b/i,
  },
  {
    tag: 'duel_trial',
    label: 'Court Trial & Honor Duel',
    nameRx:
      /\b(duel|trial|judgment|brawl|fight|arena|gauntlet|tribunal|challenge|showdown|decree|magistrate|court of)\b/i,
    oracleRx: /\bfights target|each player chooses|become the monarch|monarch/i,
    flavorRx: /\b(trial|duel|honor|arena|verdict|gavel|sentence|guilty|challenger)\b/i,
    excludeNameRx: /\bsupreme verdict\b/i,
  },
  {
    tag: 'storm_cataclysm',
    label: 'Arcane Storm & Cataclysm',
    nameRx:
      /\b(storm|tempest|deluge|earthquake|meteor|cataclysm|inferno|apocalypse|hurricane|cyclone|blizzard|lightning|thunder|starstorm|comet|volcanic|maelstrom)\b/i,
    oracleRx: /\bstorm\b|deals .* damage to each creature|deals .* damage to each player/i,
    flavorRx: /\b(storm|tempest|lightning|thunder|hurricane|sky tore|cataclysm|ash)\b/i,
  },
  {
    tag: 'necromancy',
    label: 'Crypts Necromancy',
    nameRx:
      /\b(reanimate|unearth|exhume|rise of|necromanc|grave|crypt|buried|living death|victimize|dread return|animate dead|macabre|corpse|coffin|funeral|mausoleum)\b/i,
    oracleRx:
      /\breturn (?:target |all )?creature cards? from .* graveyard to the battlefield|put .* creature card from a graveyard onto the battlefield/i,
    flavorRx: /\b(grave|crypt|tomb|coffin|undead|buried|resurrect|bone|catacomb)\b/i,
  },
  {
    tag: 'alchemy_brew',
    label: 'Cellar Alchemy & Tonics',
    nameRx:
      /\b(potion|elixir|brew|cauldron|alchem|mutagen|serum|vial|tonic|concoction|distill|phial|flask|witch's oven|bubbling)\b/i,
    oracleRx: /\bproliferate|oil counter|poison counter|incubator/i,
    flavorRx: /\b(potion|elixir|cauldron|alchemy|brew|bubbling|vial|flask|concoction)\b/i,
  },
  {
    tag: 'diplomacy_vow',
    label: 'Royal Vows & Treaties',
    nameRx:
      /\b(wedding|vow|oath|pact|treaty|alliance|parley|council|vote|truce|ballot|diplomat|peace|accord|banquet|coronation|emissary)\b/i,
    oracleRx: /\bwill of the council|council's dilemma|voting|each player draws|partner with|ring-bearer/i,
    flavorRx: /\b(vow|oath|treaty|alliance|wedding|pact|council|diplomacy|truce|signed)\b/i,
  },
  {
    tag: 'arcane_time',
    label: 'Chronomancy & Time Loops',
    nameRx:
      /\b(time|temporal|chrono|nexus|warp|walk|savor the moment|extra turn|alrund|beacon of tomorrows|part the waterveil|karn's temporal|stitch in time)\b/i,
    oracleRx: /\btake an extra turn|extra turn after this one|suspend|time counter/i,
    flavorRx: /\b(time|clock|hourglass|tomorrow|yesterday|century|chronomancer|eternity)\b/i,
    excludeNameRx: /\bchaos warp\b/i,
  },
  {
    tag: 'wild_hunt',
    label: 'Royal Hunt & Beast Stampede',
    nameRx:
      /\b(hunt|stampede|overrun|overwhelming|predator|stalk|prowl|howl|pack|wilds|primal|feral|apex|behemoth|craterhoof|triumph of the hordes)\b/i,
    oracleRx: /\bcreatures you control get \+\d+\/\+\d+ and gain trample|target creature you control deals damage equal to its power/i,
    flavorRx: /\b(hunt|pack|howl|stampede|wilds|predator|prey|roar|fangs)\b/i,
  },
];

export interface ThemeTagInput {
  name: string;
  cat?: CardCategory;
  types?: string;
  oracleText?: string | null;
  flavorText?: string | null;
  keywords?: string[];
  colors?: ManaColor[];
}

/**
 * Deterministic, offline-safe thematic/flavor motif tagger.
 * Scores each motif using card name, subtypes, oracle text, flavor text, and keywords
 * so custom decklist cards inherit rich thematic court drama even when not hardcoded.
 */
export function deriveCardThemeTags(input: ThemeTagInput): CardThemeTag[] {
  const name = (input.name || '').trim();
  const types = (input.types || '').trim();
  const oracle = (input.oracleText || '').trim();
  const flavor = (input.flavorText || '').trim();
  const keywords = (input.keywords || []).join(' ');

  if (!name) return [];

  const scored: Array<{ tag: CardThemeTag; score: number }> = [];

  for (const rule of CARD_THEME_RULES) {
    if (rule.excludeTypeRx && rule.excludeTypeRx.test(types)) continue;
    if (rule.excludeNameRx && rule.excludeNameRx.test(name)) continue;

    let score = 0;
    if (rule.nameRx.test(name)) score += 5;
    if (rule.typeRx && rule.typeRx.test(types)) score += 4;
    if (rule.oracleRx && oracle && rule.oracleRx.test(oracle)) score += 3;
    if (rule.oracleRx && keywords && rule.oracleRx.test(keywords)) score += 2;
    if (rule.flavorRx && flavor && rule.flavorRx.test(flavor)) score += 2;

    if (score >= 3) {
      scored.push({ tag: rule.tag, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.tag);
}
