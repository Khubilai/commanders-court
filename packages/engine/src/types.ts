export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'C';

export type StatKey = 'power' | 'toughness';

export type CardCategory =
  | 'creature'
  | 'instant'
  | 'sorcery'
  | 'artifact'
  | 'enchantment'
  | 'planeswalker'
  | 'land';

export type CastleWing =
  | 'throne_room'
  | 'great_hall'
  | 'library'
  | 'treasury'
  | 'armory'
  | 'stables'
  | 'sanctum'
  | 'grounds'
  | 'guest_wing'
  | 'maybe_castle'
  | 'dungeons'
  | 'crypts';

export interface CastleWingMeta {
  id: CastleWing;
  label: string;
  shortLabel: string;
  icon: string;
  loreRole: string;
}

export type CardFunctionTag =
  | 'equipment'
  | 'vehicle'
  | 'mana_rock'
  | 'treasure'
  | 'ramp'
  | 'card_draw'
  | 'removal'
  | 'boardwipe'
  | 'counterspell'
  | 'tutor'
  | 'tokens'
  | 'reanimate'
  | 'tax_stax'
  | 'aura_curse'
  | 'saga'
  | 'sacrifice'
  | 'planeswalker'
  | 'utility_land';

export type EventSource = 'spell' | 'creature' | 'court' | 'crisis' | 'followup';

export type CastleFlagValue = boolean | string | number;

export interface PendingFollowUp {
  id: string;
  eventId: string;
  dueTurn: number;
  spellId?: string;
  m1Id?: string;
  m2Id?: string;
  payload?: Record<string, CastleFlagValue>;
}

export type CourtRole = 'lieutenant' | 'jester' | 'clamp_volunteer' | null;

export type MinionActionType = 'banter' | 'bribe' | 'spar' | 'scheme';

export type ChronicleTone = 'neutral' | 'good' | 'warn' | 'bad';

export interface StatDef {
  key: StatKey;
  label: string;
  short: string;
  desc: string;
}

export type Stats = Record<StatKey, number>;

export interface StatSource {
  label: string;
  delta: number;
  kind?: 'base' | 'override' | 'mod';
}

export interface EffectiveStat {
  printed: number;
  base: number;
  mod: number;
  total: number;
  overridden: boolean;
  printedText?: string | null;
  sources: StatSource[];
}

export type EffectiveStats = Record<StatKey, EffectiveStat>;

export interface TraitDef {
  id: string;
  name: string;
  kind: 'permanent' | 'temporary';
  tone?: 'good' | 'bad' | 'neutral';
  icon: string;
  defaultDuration?: number;
  stats?: Partial<Stats>;
  baseOverride?: Partial<Stats>;
  sameOpinion?: number;
  likes?: Record<string, number>;
  dislikes?: Record<string, number>;
  general: number;
  stressFit?: string[];
  stressClash?: string[];
  flavor: string;
}

export interface TempTrait {
  id: string;
  turns: number;
}

export interface Memory {
  label: string;
  delta: number;
  turns: number;
}

export type CreatureAbilityTag =
  // Evergreen / combat keywords
  | 'flying'
  | 'deathtouch'
  | 'lifelink'
  | 'haste'
  | 'vigilance'
  | 'trample'
  | 'first_strike'
  | 'double_strike'
  | 'menace'
  | 'reach'
  | 'defender'
  | 'hexproof'
  | 'shroud'
  | 'ward'
  | 'indestructible'
  | 'flash'
  // Oracle-text functional roles
  | 'mana_dork'
  | 'treasure_maker'
  | 'card_draw'
  | 'scry_surveil'
  | 'token_maker'
  | 'sac_outlet'
  | 'death_trigger'
  | 'etb_value'
  | 'graveyard_recursion'
  | 'lifegain_drain'
  | 'lord_buffer'
  | 'counters_matter'
  | 'pinger_burn'
  | 'tax_stax'
  | 'theft_mill';

export type CreatureStatArchetype =
  | 'variable_pt'
  | 'wall_defender'
  | 'colossus'
  | 'glass_cannon'
  | 'fragile_one_toughness'
  | 'small_fry'
  | 'overcosted_bomb'
  | 'cheap_engine'
  | 'balanced';

export interface CreatureProfile {
  keywords: string[];
  abilityTags: CreatureAbilityTag[];
  statArchetype: CreatureStatArchetype;
  cmc: number | null;
}

export interface CardDbEntry {
  cat: CardCategory;
  colors: ManaColor[];
  types: string;
  cmdr?: boolean;
  manaCost?: string | null;
  cmc?: number | null;
  oracleText?: string | null;
  keywords?: string[];
  stats?: Stats;
  printedPower?: string | null;
  printedToughness?: string | null;
  traits?: string[];
  wing?: CastleWing;
  functionTags?: CardFunctionTag[];
}

export type CardThemeTag =
  | 'feast'
  | 'blood_ritual'
  | 'heist_bribe'
  | 'duel_trial'
  | 'storm_cataclysm'
  | 'necromancy'
  | 'alchemy_brew'
  | 'diplomacy_vow'
  | 'arcane_time'
  | 'wild_hunt';

export interface CardPrinting {
  scryfallId: string;
  name: string;
  set: string;
  setName: string;
  collectorNumber: string;
  releasedAt: string | null;
  artist: string | null;
  artUrl: string | null;
  imageUrl: string | null;
}

export interface CardLookupDescriptor {
  name: string;
  set?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
}

export interface ClassifiedCard {
  name: string;
  cat: CardCategory;
  colors: ManaColor[];
  types: string;
  cmdr: boolean;
  explicitCmdr?: boolean;
  isSelectedCommander?: boolean;
  artUrl: string | null;
  imageUrl?: string | null;
  manaCost?: string | null;
  cmc?: number | null;
  oracleText?: string | null;
  flavorText?: string | null;
  keywords?: string[];
  stats: Stats | null;
  printedPower?: string | null;
  printedToughness?: string | null;
  traits: string[] | null;
  abilityTags?: CreatureAbilityTag[];
  statArchetype?: CreatureStatArchetype | null;
  wing?: CastleWing;
  functionTags?: CardFunctionTag[];
  themeTags?: CardThemeTag[];
  set?: string | null;
  setName?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
  artist?: string | null;
}

export interface ScryfallImageUris {
  art_crop?: string;
  normal?: string;
  small?: string;
  large?: string;
}

export interface ScryfallCardFace {
  name?: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  flavor_text?: string;
  power?: string;
  toughness?: string;
  image_uris?: ScryfallImageUris;
}

export interface ScryfallCardData {
  id?: string;
  name: string;
  set?: string;
  set_name?: string;
  collector_number?: string;
  released_at?: string;
  artist?: string;
  type_line?: string;
  mana_cost?: string;
  cmc?: number;
  keywords?: string[];
  color_identity?: string[];
  colors?: string[];
  power?: string;
  toughness?: string;
  oracle_text?: string;
  flavor_text?: string;
  image_uris?: ScryfallImageUris;
  card_faces?: ScryfallCardFace[];
}

export interface Entity {
  id: string;
  name: string;
  types: string;
  colors: ManaColor[];
  artUrl: string | null;
  imageUrl: string | null;
  manaCost: string | null;
  cmc?: number | null;
  oracleText?: string | null;
  flavorText?: string | null;
  keywords?: string[];
  abilityTags?: CreatureAbilityTag[];
  statArchetype?: CreatureStatArchetype | null;
  baseStats: Stats;
  printedPower?: string | null;
  printedToughness?: string | null;
  permTraits: string[];
  tempTraits: TempTrait[];
  memories: Memory[];
  role: CourtRole;
  sideboarded: boolean;
  interactedThisTurn: boolean;
  set?: string | null;
  setName?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
  artist?: string | null;
}

export interface SpellCard {
  id: string;
  name: string;
  cat: CardCategory;
  colors: ManaColor[];
  types: string;
  artUrl: string | null;
  imageUrl?: string | null;
  manaCost?: string | null;
  cmc?: number | null;
  oracleText?: string | null;
  flavorText?: string | null;
  keywords?: string[];
  timesCast: number;
  wing?: CastleWing;
  functionTags?: CardFunctionTag[];
  themeTags?: CardThemeTag[];
  set?: string | null;
  setName?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
  artist?: string | null;
}

export interface EventFeaturedCard {
  name: string;
  cat: CardCategory;
  colors: ManaColor[];
  types: string;
  artUrl: string | null;
  imageUrl?: string | null;
  manaCost?: string | null;
  set?: string | null;
  collectorNumber?: string | null;
  scryfallId?: string | null;
}

export interface Plot {
  id: string;
  leaderId: string;
  title: string;
  progress: number;
}

export interface ChronicleEntry {
  turn: number;
  text: string;
  tone: ChronicleTone;
}

export interface EventChoice {
  label: string;
  sub: string;
  tags?: string[];
  special?: string;
  stressDelta?: number;
  run: () => string;
}

export type CreatureEventValence = 'positive' | 'negative';

export interface CreatureEventContext {
  entityId: string;
  entityName: string;
  opinionScore: number;
  moodLabel: string;
  valence: CreatureEventValence;
}

export interface CourtEvent {
  id: string;
  wing: CastleWing;
  source: EventSource;
  featuredCard: EventFeaturedCard;
  spell: SpellCard;
  m1: Entity | undefined;
  m2: Entity | undefined;
  headline: string;
  body: string;
  choices: EventChoice[];
  creatureContext?: CreatureEventContext;
}

export type SpellEvent = CourtEvent;

export interface EventBuildContext {
  state: GameState;
  spell?: SpellCard;
  m1?: Entity;
  m2?: Entity;
  followUp?: PendingFollowUp;
}

export interface EventDefinition {
  id: string;
  wing: CastleWing;
  source: EventSource;
  cooldown: number;
  baseWeight: number;
  spellNames?: string[];
  requiredCategories?: CardCategory[];
  requiredTags?: CardFunctionTag[];
  requiredThemeTags?: CardThemeTag[];
  requiredFlags?: string[];
  requiredWing?: CastleWing;
  isFollowUpOnly?: boolean;
  canTrigger?: (ctx: EventBuildContext) => boolean;
  weight?: (ctx: EventBuildContext) => number;
  build: (ctx: EventBuildContext) => CourtEvent;
}

export interface MilestoneInfo {
  title: string;
  desc: string;
  tone: 'good' | 'bad';
}

export type MinionRelationKind = 'alliance' | 'rivalry';

export interface MinionRelation {
  id: string;
  kind: MinionRelationKind;
  memberIds: [string, string];
  formedTurn: number;
  label?: string;
}

export interface CoalitionFaction {
  id: string;
  name: string;
  memberIds: string[];
  progress: number;
  formedTurn: number;
}

export interface GameState {
  deckName: string;
  turn: number;
  authority: number;
  stress: number;
  ap: number;
  maxAp: number;
  commander: Entity;
  minions: Entity[];
  spells: SpellCard[];
  currentEvent: CourtEvent | null;
  eventResolved: boolean;
  eventOutcomeText: string;
  plots: Plot[];
  relations: MinionRelation[];
  coalitions: CoalitionFaction[];
  pairMods: Record<string, number>;
  chronicle: ChronicleEntry[];
  milestoneShown: string | null;
  eventHistory: Record<string, number>;
  castleFlags: Record<string, CastleFlagValue>;
  itemCustody: Record<string, string>;
  pendingFollowUps: PendingFollowUp[];
}

export interface OpinionBreakdownItem {
  label: string;
  delta: number;
  category: 'kinship' | 'trait' | 'commander' | 'temp' | 'role' | 'memory' | 'authority';
}

export interface OpinionResult {
  score: number;
  raw: number;
  breakdown: OpinionBreakdownItem[];
}

export interface MoodLabel {
  label: string;
  color: string;
}

export interface PresetDeck {
  name: string;
  commander: string;
  creatures: string[];
  spells: string[];
}

export interface SavedDeck {
  id: string;
  name: string;
  commander: ClassifiedCard;
  creatures: ClassifiedCard[];
  spells: ClassifiedCard[];
  createdAt: string;
  updatedAt: string;
}

export interface ActionResult {
  message: string;
  tone: ChronicleTone;
}

export interface ToggleTraitResult {
  ok: boolean;
  action?: 'added' | 'removed';
  reason?: 'not_found' | 'invalid_trait' | 'max_reached' | 'opposite_conflict';
  traitId: string;
  conflictTraitId?: string;
  message: string;
}

export interface EnrichOptions {
  apiEndpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface EnrichResult {
  enrichedCount: number;
  source: 'api' | 'scryfall' | 'fallback';
  cards: ClassifiedCard[];
}
