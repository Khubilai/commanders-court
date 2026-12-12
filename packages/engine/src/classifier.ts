import { CARD_DB } from './data/cards.js';
import { PERM_TRAIT_POOL, TRAITS } from './data/traits.js';
import { capitalize, hashStr, seededPick } from './utils.js';
import type {
  CardCategory,
  ClassifiedCard,
  ManaColor,
  ScryfallCardData,
  Stats,
} from './types.js';

type CreatureKeywordRule = [RegExp, string, ManaColor[], string[]];

const RAW_CREATURE_KEYWORDS: Array<[string, string, ManaColor[], string[]]> = [
  ['goblins?', 'Goblin', ['R'], ['reckless', 'chaotic']],
  ['dragons?|hellkites?|whelps?|drakes?', 'Dragon', ['R'], ['colossal', 'arrogant']],
  ['el(?:f|ves)|elvish', 'Elf', ['G'], ['perfectionist', 'loyal']],
  ['(?:arch)?angels?|seraphs?|valkyries?', 'Angel', ['W'], ['pious', 'honest']],
  ['demons?|devils?|imps?|fiends?', 'Demon', ['B'], ['sadistic', 'ambitious']],
  ['vampires?', 'Vampire', ['B'], ['dramatic', 'bloodthirsty']],
  ['zombies?|ghouls?|liches?|skeletons?', 'Zombie', ['B'], ['undying', 'feral']],
  ['(?:arch|guild|battle|spell|chron|electro|pyro)?(?:wizards?|mages?|sorcerers?|sorceresses?|necromancers?|alchemists?|scholars?)', 'Wizard', ['U'], ['arrogant', 'perfectionist']],
  ['squirrels?', 'Squirrel', ['G'], ['tiny', 'hive_minded']],
  ['slivers?', 'Sliver', ['G'], ['hive_minded', 'feral']],
  ['knights?|paladins?|cavaliers?', 'Knight', ['W'], ['honest', 'loyal']],
  ['soldiers?|vanguards?|guards?|bodyguards?', 'Soldier', ['W'], ['stoic', 'loyal']],
  ['pirates?|corsairs?|buccaneers?', 'Pirate', ['R'], ['greedy', 'chaotic']],
  ['rogues?|bandits?|thieves?|cutthroats?|infiltrators?|prowlers?', 'Rogue', ['B'], ['scheming', 'cautious']],
  ['ninjas?|shinobi', 'Ninja', ['U', 'B'], ['scheming', 'cautious']],
  ['assassins?|slayers?|reapers?|executioners?', 'Assassin', ['B'], ['sadistic', 'scheming']],
  ['(?:battle|suture|soul|blood|sun|moon)?(?:clerics?|priests?|priestesses?|bishops?|acolytes?|pilgrims?|chaplains?)', 'Cleric', ['W'], ['pious', 'generous']],
  ['(?:arch|wild|wood|circle|spore|bloom)?(?:druids?|tenders?)', 'Druid', ['G'], ['pacifist', 'humble']],
  ['beasts?|behemoths?|baloths?|boars?|wolves?|bears?', 'Beast', ['G'], ['colossal', 'feral']],
  ['dinosaurs?|raptors?|tyrannosaurs?', 'Dinosaur', ['G', 'R'], ['colossal', 'reckless']],
  ['cats?|lions?|tigers?|leopards?|lynx', 'Cat', ['W', 'G'], ['arrogant', 'feral']],
  ['hounds?|dogs?|jackals?', 'Dog', ['W'], ['loyal', 'generous']],
  ['rats?', 'Rat', ['B'], ['tiny', 'hive_minded']],
  ['birds?|owls?|hawks?|eagles?|falcons?|ravens?|strix', 'Bird', ['U', 'W'], ['feeble', 'cautious']],
  ['sphinx(?:es)?', 'Sphinx', ['U'], ['arrogant', 'stoic']],
  ['merfolk|tritons?', 'Merfolk', ['U'], ['cautious', 'perfectionist']],
  ['spirits?|specters?|wraiths?|geists?|apparitions?', 'Spirit', ['W', 'U'], ['stoic', 'dramatic']],
  ['elementals?|incarnations?', 'Elemental', ['R', 'G'], ['chaotic', 'colossal']],
  ['eldrazi', 'Eldrazi', ['C'], ['colossal', 'stoic']],
  ['golems?|colossus|colossi|constructs?|automatons?|simulacrum', 'Golem', ['C'], ['stoic', 'loyal']],
  ['(?:blood|grave|bog|flame|storm|wild)?(?:shamans?|witches?|seers?|sages?|oracles?|prophets?|mystics?)', 'Shaman', ['G', 'R'], ['chaotic', 'humble']],
  ['warriors?|berserkers?|raiders?|marauders?|gladiators?|duelists?|brawlers?|samurai', 'Warrior', ['R'], ['bloodthirsty', 'reckless']],
  ['giants?|titans?|cyclops|ogres?|trolls?', 'Giant', ['R', 'W'], ['colossal', 'stoic']],
  ['treefolk|saprolings?|dryads?', 'Treefolk', ['G'], ['stoic', 'pacifist']],
  ['faeries?|sprites?', 'Faerie', ['U', 'B'], ['tiny', 'scheming']],
  ['hydras?|wurms?|leviathans?|krakens?|serpents?', 'Hydra', ['G'], ['colossal', 'feral']],
  ['phoenix(?:es)?', 'Phoenix', ['R'], ['undying', 'dramatic']],
  ['archons?|avatars?|praetors?|horrors?', 'Horror', ['B', 'W'], ['perfectionist', 'sadistic']],
  ['myr|thopters?|servos?', 'Construct', ['C'], ['tiny', 'loyal']],
  ['scouts?|rangers?|hunters?|stalkers?|archers?|trackers?', 'Scout', ['G'], ['cautious', 'humble']],
  ['warlocks?|cultists?|zealots?|fanatics?', 'Warlock', ['B'], ['scheming', 'ambitious']],
  ['artificers?|smiths?|forgers?|tinkerers?|engineers?', 'Artificer', ['U'], ['perfectionist', 'greedy']],
  ['monks?|shepherds?|menders?|healers?', 'Monk', ['W', 'U'], ['stoic', 'pious']],
  ['(?:soul|life|flame|storm|wood|grave|sky|sun|moon|star|mind|void|spell)?(?:weavers?|shapers?|speakers?|callers?|keepers?|wardens?|sentinels?|heralds?|emissaries?|champions?|captains?|marshals?|generals?|chieftains?|warchiefs?|matrons?|overlords?|aristocrats?|extortionists?|prospectors?|provisioners?|reclaimers?|visionaries?|seekers?)', 'Noble', ['W', 'R'], ['ambitious', 'loyal']],
];

// Strictly whole-word creature nouns (matched with \b word boundaries; non-creature patterns run FIRST!)
export const CREATURE_KEYWORDS: CreatureKeywordRule[] = RAW_CREATURE_KEYWORDS.map(
  ([pattern, tribe, cols, tr]) => [new RegExp(`\\b(?:${pattern})\\b`, 'i'), tribe, cols, tr],
);

// Checked BEFORE creature keywords so non-creature spells/lands/rocks/walkers NEVER slip into the Court!
export const SPELL_HINT_WORDS = {
  planeswalker: /\b(jace|liliana|chandra|garruk|ajani|sorin|teferi|oko|tamiyo|elspeth|nicol bolas|ugin|karn|nissa|vraska|ral|ashiok|narset|wrenn|gideon|kiora|vivien|saheeli|kaya|dack|venser|nahiri|ob nixilis|sarkhan|tibalt|xenagos|dovin|domri|huatli|daretti|tezzeret|freyalise|rowan|tyvar|kaito|wandering emperor|minsc|calix|basri|lukka)\b/i,
  land: /\b(tower|forest|island|swamp|mountain|plains|wastes|garden|fountain|tomb|crypt|shrine|pool|vents|foundry|grounds|passage|bog|coffers|sanctum|cradle|citadel|cavern|caverns|temple|marsh|flats|mesa|tarn|delta|strand|mire|foothills|heath|catacombs|rainforest|spire|orchard|plaza|haven|port|ridge|hollow|canyon|falls|keep|castle|triome|pathway|verge|stronghold|bazaar|wasteland|strip mine|bayou|savannah|scrubland|taiga|tundra|volcanic|badlands|plateau|confluence|refuge|lighthouse|depths|maze of|chasm|expanse|wilds|landscape|garrison|turf|boilerworks|chancery|basilica|aqueduct|rot farm|sanctuary|palace|school at|storehouse|endures|soaring city|seat of the empire|crucible of|hall of|vault of|field of|edge|woods|peak|isle|bridge|gate|outpost|campus|quarter|ruin|beacon|monastery|estate)\b/i,
  artifact: /\b(ring|signet|talisman|greaves|boots|clamp|skullclamp|altar|vessel|lantern|stone|orb|cube|citadel|henge|sword of|shield|helm|crown|chalice|top|monolith|vault|crypt|mox|diamond|lotus|mirror|lens|key|compass|idol|statue|engine|throne|wand|sphere|bauble|capsule|spellbomb|relic|amulet|vial|scepter|pod|panharmonicon|reservoir|ozolith|jitte|spear|cleave|coat of arms|horn|banner|door of|resonator|closet|vat|rack|map|dynamo|archive|ingot|torque|decanter|cage|totem|anvil|hammer|whip|bident|bow of|monument|cloak|plate|armor|boots|grimoire|codex|tome|journal|diary|machine|foundry|cauldron|wellspring|medallion|pearl|jet|ruby|emerald|sapphire|belcher|charbelcher)\b/i,
  enchantment: /\b(study|tithe|season|lives|procession|pact|arena|library|remora|bombardment|tremors|bond|crusade|scales|ascension|aura|curse|oath|vow|blessing|seal|leyline|presence|animosity|connections|doubling|rhystic|class|saga|nest|tempest|massacre|necropotence|bitterblossom|wake|resurgent|dictate|ascendancy|chorus|destiny|guidance|promenade|unsealing|war drums|trenches|hoard|virtue|court of|case of|talent|discovery|project|uprising|tribute to|greater good|shards|obedience|prison|propaganda|authority of|rest in peace|stony silence|rule of law|deafening|grove|wild growth|sprawl|fertile ground|carpet of|exploration|burgeoning|land tax|trouble in pairs|insight|emancipation|city on fire|violence|reflection|revel in|bastion of|animate dead|necromancy|deed|rhythm of|fires of|fervor|link|sanctuary|shrine|honden|impact|shared)\b/i,
  instant: /\b(bolt|counter|counterspell|charm|command|grace|intervention|protection|plowshares|exile|negate|denial|rift|warp|swat|rollick|ritual|stroke|snap|shock|push|blast|flash|murder|terminate|doom blade|generous gift|beast within|brainstorm|opt|dispel|swan song|veto|drain|force of|silence|abrade|grip|claim|pongify|hybridization|reality shift|resculpt|despark|unmaking|trophy|dispute|rites|conviction|plumb|maneuver|concealment|will|entomb|harrow|crop rotation|chord|retort|ambush|charge|offer you|deflecting|fierce|deadly|flawless|obscuring|heroic|cyclonic|path to|swords to|vampiric|worldly|enlightened|mystical)\b/i,
  sorcery: /\b(wrath|damnation|act|cultivate|reach|growth|farseek|lore|visits|reanimate|death|tutor|ramp|storm|revelation|wheel|windfall|farewell|deluge|verdict|feast|vandalblast|decree|expropriate|torment|rise of|living|overrun|ponder|preordain|looting|whisper|sign in blood|read the bones|harmonize|vindicate|vanquish|eviction|nova|reaction|by force|evacuation|flood of|rebuke|plague wind|gamble|finale of|zenith|buried alive|victimize|dread return|bidding|dominance|triumph|exsanguinate|crackle|geyser|seething|approach|consultation|bargain|impulse|resolve|big score|harvest|chatter of|offensive|grenade|outburst|new blood|skyshroud|vegetation|migration|open the way|realms|discovery|promise|scapeshift|cataclysm|day of judgment|blasphemous|toxic|merciless|cleansing|austere|jeska's|demonic|diabolic|idyllic|grim)\b/i,
} as const;

const VALID_COLORS = new Set<ManaColor>(['W', 'U', 'B', 'R', 'G', 'C']);

function normalizeColors(raw?: string[]): ManaColor[] {
  if (!raw || raw.length === 0) return ['C'];
  const filtered = raw.filter((c): c is ManaColor => VALID_COLORS.has(c as ManaColor));
  return filtered.length > 0 ? filtered : ['C'];
}

export function areOppositeTraits(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  const pairs: Array<[string, string]> = [
    ['reckless', 'cautious'], ['greedy', 'generous'], ['honest', 'scheming'],
    ['bloodthirsty', 'pacifist'], ['stoic', 'dramatic'], ['humble', 'arrogant'],
    ['colossal', 'tiny'], ['chaotic', 'perfectionist'],
  ];
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

export function parsePTValue(raw?: string | null): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^-?\d+$/.test(trimmed)) return parseInt(trimmed, 10);
  const numMatch = trimmed.match(/-?\d+/);
  if (numMatch) return Math.max(0, parseInt(numMatch[0], 10));
  if (/[*xX]/.test(trimmed)) return 0;
  return null;
}

export function buildProceduralStatsAndTraits(
  name: string,
  typeLine: string,
  colors: ManaColor[],
  power: string | null = null,
  toughness: string | null = null,
  oracle = '',
  seedTraits: string[] = [],
): { stats: Stats; traits: string[] } {
  void colors;
  const seed = hashStr(name.toLowerCase());
  const pNum = parsePTValue(power);
  const tNum = parsePTValue(toughness);
  const tl = (typeLine || '').toLowerCase();
  const ox = (oracle || '').toLowerCase();

  let fallbackPower = 2 + (seed % 3); // 2..4
  let fallbackToughness = 2 + ((seed >>> 3) % 3); // 2..4
  if (/\b(dragon|eldrazi|hydra|giant|wurm|leviathan|kraken|behemoth|dinosaur|avatar|titan|colossus)\b/i.test(tl)) {
    fallbackPower = 5 + (seed % 3); // 5..7
    fallbackToughness = 5 + ((seed >>> 3) % 3);
  } else if (/\b(squirrel|rat|bird|faerie|thopter|servo|insect|goblin|elf)\b/i.test(tl)) {
    fallbackPower = 1 + (seed % 2); // 1..2
    fallbackToughness = 1 + ((seed >>> 3) % 2);
  } else if (tl.includes('legendary')) {
    fallbackPower = 3 + (seed % 3); // 3..5
    fallbackToughness = 3 + ((seed >>> 3) % 3);
  }

  const stats: Stats = {
    power: pNum !== null ? Math.max(0, pNum) : fallbackPower,
    toughness: tNum !== null ? Math.max(0, tNum) : fallbackToughness,
  };

  const traits: string[] = [];
  const addTrait = (t?: string) => {
    if (t && TRAITS[t] && !traits.includes(t)) traits.push(t);
  };

  for (const [rx, , , tr] of CREATURE_KEYWORDS) {
    if (rx.test(tl)) {
      addTrait(tr[0]);
      break;
    }
  }
  seedTraits.forEach((t) => {
    if (traits.length < 2) addTrait(t);
  });

  if (ox.includes('treasure') || ox.includes('add {')) addTrait('greedy');
  if (ox.includes('sacrifice')) addTrait('sadistic');
  if (ox.includes('flying') && pNum !== null && pNum <= 1) addTrait('feeble');
  if (pNum !== null && pNum >= 6) addTrait('colossal');
  if (ox.includes('graveyard')) addTrait('undying');
  if (ox.includes('token')) addTrait('hive_minded');

  let tries = 0;
  while (traits.length < 2 && tries < 20) {
    const candidate = seededPick(PERM_TRAIT_POOL, seed, tries + 7);
    if (!areOppositeTraits(candidate, traits[0])) addTrait(candidate);
    tries++;
  }
  if (typeLine.includes('Legendary') && traits.length < 3) {
    const third = seededPick(
      ['ambitious', 'dramatic', 'arrogant', 'loyal', 'chaotic', 'perfectionist', 'generous'],
      seed,
      19,
    );
    if (!areOppositeTraits(third, traits[0]) && !areOppositeTraits(third, traits[1])) addTrait(third);
  }
  return { stats, traits: traits.slice(0, 3) };
}

export function classifyCard(
  rawName: string,
  sectionHint: string | null = null,
  scryfallData: ScryfallCardData | null = null,
): ClassifiedCard {
  const cleanName = rawName.trim();
  const key = cleanName.toLowerCase();
  const seed = hashStr(key);

  // 1. If Scryfall live data arrived, use exact MTG FRONT-FACE types/colors/P&T + official art!
  if (scryfallData) {
    const fullTl = scryfallData.type_line || '';
    const frontTl = fullTl.split('//')[0].toLowerCase();
    let cat: CardCategory = 'sorcery';
    // Strictly summon spells (Creatures on front face) join the Court!
    if (frontTl.includes('creature')) cat = 'creature';
    else if (frontTl.includes('planeswalker')) cat = 'planeswalker';
    else if (frontTl.includes('land')) cat = 'land';
    else if (frontTl.includes('enchantment')) cat = 'enchantment';
    else if (frontTl.includes('artifact')) cat = 'artifact';
    else if (frontTl.includes('instant')) cat = 'instant';
    else if (frontTl.includes('sorcery')) cat = 'sorcery';

    const colors = normalizeColors(
      scryfallData.color_identity && scryfallData.color_identity.length > 0
        ? scryfallData.color_identity
        : scryfallData.colors,
    );
    const artUrl =
      scryfallData.image_uris?.art_crop ||
      scryfallData.card_faces?.[0]?.image_uris?.art_crop ||
      null;
    const imageUrl =
      scryfallData.image_uris?.normal ||
      scryfallData.card_faces?.[0]?.image_uris?.normal ||
      null;
    const manaCost =
      scryfallData.mana_cost || scryfallData.card_faces?.[0]?.mana_cost || null;
    const rawPower = scryfallData.power ?? scryfallData.card_faces?.[0]?.power ?? null;
    const rawToughness = scryfallData.toughness ?? scryfallData.card_faces?.[0]?.toughness ?? null;
    const parsedPower = parsePTValue(rawPower);
    const parsedToughness = parsePTValue(rawToughness);
    const base = CARD_DB[key];
    const generated = buildProceduralStatsAndTraits(
      cleanName,
      fullTl,
      colors,
      rawPower,
      rawToughness,
      scryfallData.oracle_text || scryfallData.card_faces?.[0]?.oracle_text || '',
    );
    const scryfallStats: Stats | null =
      parsedPower !== null && parsedToughness !== null
        ? { power: Math.max(0, parsedPower), toughness: Math.max(0, parsedToughness) }
        : null;
    return {
      name: scryfallData.name || cleanName,
      cat,
      colors,
      types: fullTl || (cat === 'creature' ? 'Creature' : capitalize(cat)),
      cmdr: frontTl.includes('legendary') && frontTl.includes('creature'),
      artUrl,
      imageUrl,
      manaCost,
      stats: cat === 'creature' ? (scryfallStats ?? (base?.stats ? { ...base.stats } : generated.stats)) : null,
      printedPower: cat === 'creature' ? (rawPower ?? base?.printedPower ?? null) : null,
      printedToughness: cat === 'creature' ? (rawToughness ?? base?.printedToughness ?? null) : null,
      traits: cat === 'creature' ? (base?.traits ? [...base.traits] : generated.traits) : null,
    };
  }

  // 2. Check handcrafted DB
  if (CARD_DB[key]) {
    const entry = CARD_DB[key];
    return {
      name: cleanName,
      cat: entry.cat,
      colors: [...entry.colors],
      types: entry.types,
      cmdr: !!entry.cmdr,
      artUrl: null,
      imageUrl: null,
      manaCost: entry.manaCost || null,
      stats: entry.cat === 'creature' && entry.stats ? { ...entry.stats } : null,
      printedPower: entry.cat === 'creature' ? (entry.printedPower ?? null) : null,
      printedToughness: entry.cat === 'creature' ? (entry.printedToughness ?? null) : null,
      traits: entry.cat === 'creature' && entry.traits ? [...entry.traits] : null,
    };
  }

  // 3. Trust explicit section header if present (Archidekt/Moxfield/CSV)
  let cat: CardCategory | null = null;
  if (sectionHint) {
    const sh = sectionHint.toLowerCase();
    if (sh.includes('commander') || sh.includes('creature') || sh.includes('summon')) cat = 'creature';
    else if (sh.includes('planeswalker')) cat = 'planeswalker';
    else if (sh.includes('land')) cat = 'land';
    else if (sh.includes('instant')) cat = 'instant';
    else if (sh.includes('sorcer')) cat = 'sorcery';
    else if (sh.includes('artifact')) cat = 'artifact';
    else if (sh.includes('enchant')) cat = 'enchantment';
  }

  // 4. Whole-word creature noun match (used for tribe info AND only as creature signal if not a non-creature spell!)
  let matchedTribe: string | null = null;
  let colors: ManaColor[] = [];
  let suggestedTraits: string[] = [];
  for (const [rx, tribe, cols, tr] of CREATURE_KEYWORDS) {
    if (rx.test(cleanName)) {
      matchedTribe = tribe;
      colors = [...cols];
      suggestedTraits = [...tr];
      break;
    }
  }

  // 5. Strict non-creature-first heuristic (NEVER randomly guess 'creature'!)
  if (!cat) {
    if (SPELL_HINT_WORDS.planeswalker.test(cleanName)) cat = 'planeswalker';
    else if (SPELL_HINT_WORDS.land.test(cleanName)) cat = 'land';
    else if (SPELL_HINT_WORDS.artifact.test(cleanName)) cat = 'artifact';
    else if (SPELL_HINT_WORDS.enchantment.test(cleanName)) cat = 'enchantment';
    else if (SPELL_HINT_WORDS.instant.test(cleanName)) cat = 'instant';
    else if (SPELL_HINT_WORDS.sorcery.test(cleanName)) cat = 'sorcery';
    else if (matchedTribe) cat = 'creature';
    else if (cleanName.includes(',') && !/\bof the\b.*\b(sea|sky|earth|sun|moon)\b/i.test(cleanName)) {
      cat = 'creature';
    } else {
      cat = 'sorcery'; // Safe default: unknown cards become Spell Events, never fake Court characters!
    }
  }

  if (colors.length === 0) {
    if (cat === 'artifact' || cat === 'land') colors = ['C'];
    else colors = [seededPick<ManaColor>(['W', 'U', 'B', 'R', 'G'], seed, 3)];
  }

  const isLegendary = cleanName.includes(',') || !!sectionHint?.toLowerCase().includes('commander');
  const types =
    cat === 'creature'
      ? `${isLegendary ? 'Legendary ' : ''}Creature — ${
          matchedTribe || seededPick(['Adventurer', 'Mystic', 'Mercenary', 'Construct', 'Scout'], seed, 4)
        }`
      : capitalize(cat);

  const generated = buildProceduralStatsAndTraits(cleanName, types, colors, null, null, '', suggestedTraits);
  return {
    name: cleanName,
    cat,
    colors,
    types,
    cmdr: isLegendary && cat === 'creature',
    artUrl: null,
    imageUrl: null,
    manaCost: null,
    stats: cat === 'creature' ? generated.stats : null,
    traits: cat === 'creature' ? generated.traits : null,
  };
}
