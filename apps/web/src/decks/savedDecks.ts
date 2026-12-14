import type { ClassifiedCard, SavedDeck } from '@commanders-court/engine';

export const SAVED_DECKS_STORAGE_KEY = 'commanders_court_saved_decks_v1';
export const SAVED_DECK_PREFIX = 'saved:';

export function toSavedDeckSelectValue(deckId: string): string {
  return `${SAVED_DECK_PREFIX}${deckId}`;
}

export function parseSavedDeckSelectValue(selectValue: string | null | undefined): string | null {
  if (!selectValue || !selectValue.startsWith(SAVED_DECK_PREFIX)) return null;
  const id = selectValue.slice(SAVED_DECK_PREFIX.length).trim();
  return id || null;
}

export function defaultSavedDeckName(commanderName: string): string {
  const clean = (commanderName || 'Custom Commander').trim();
  return `${clean} — Custom Deck`;
}

export function generateSavedDeckId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `deck_${Date.now().toString(36)}_${rand}`;
}

function isValidSavedDeck(item: unknown): item is SavedDeck {
  if (!item || typeof item !== 'object') return false;
  const d = item as Partial<SavedDeck>;
  return (
    typeof d.id === 'string' &&
    d.id.trim().length > 0 &&
    typeof d.name === 'string' &&
    d.name.trim().length > 0 &&
    !!d.commander &&
    typeof d.commander.name === 'string' &&
    Array.isArray(d.creatures) &&
    Array.isArray(d.spells)
  );
}

export function sortSavedDecks(decks: SavedDeck[]): SavedDeck[] {
  return [...decks].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function mergeSavedDecks(localDecks: SavedDeck[], serverDecks: SavedDeck[]): SavedDeck[] {
  const byId = new Map<string, SavedDeck>();
  for (const d of [...localDecks, ...serverDecks]) {
    if (!isValidSavedDeck(d)) continue;
    const prev = byId.get(d.id);
    if (!prev || (d.updatedAt || '') >= (prev.updatedAt || '')) {
      byId.set(d.id, d);
    }
  }
  return sortSavedDecks([...byId.values()]);
}

export function readLocalSavedDecks(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): SavedDeck[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return sortSavedDecks(parsed.filter(isValidSavedDeck));
  } catch {
    return [];
  }
}

export function writeLocalSavedDecks(
  decks: SavedDeck[],
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(sortSavedDecks(decks)));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function upsertLocalSavedDeck(
  deck: SavedDeck,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): SavedDeck[] {
  const current = readLocalSavedDecks(storage);
  const next = mergeSavedDecks(
    current.filter((d) => d.id !== deck.id),
    [deck],
  );
  writeLocalSavedDecks(next, storage);
  return next;
}

export function removeLocalSavedDeck(
  deckId: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): SavedDeck[] {
  const current = readLocalSavedDecks(storage);
  const next = current.filter((d) => d.id !== deckId);
  writeLocalSavedDecks(next, storage);
  return next;
}

export function buildSavedDeckFromCards(input: {
  id?: string;
  name?: string;
  commander: ClassifiedCard;
  cards: ClassifiedCard[];
}): SavedDeck {
  const now = new Date().toISOString();
  const cmdrLower = input.commander.name.trim().toLowerCase();
  const creatures: ClassifiedCard[] = [];
  const spells: ClassifiedCard[] = [];

  for (const card of input.cards) {
    if (card === input.commander || card.isSelectedCommander) continue;
    if (card.name.trim().toLowerCase() === cmdrLower) continue;
    const clone: ClassifiedCard = { ...card };
    delete clone.isSelectedCommander;
    if (clone.cat === 'creature') {
      creatures.push(clone);
    } else {
      spells.push(clone);
    }
  }

  const cleanCommander: ClassifiedCard = {
    ...input.commander,
    cat: 'creature',
    cmdr: true,
  };
  delete cleanCommander.isSelectedCommander;

  const trimmedName = (input.name || '').trim() || defaultSavedDeckName(cleanCommander.name);

  return {
    id: input.id?.trim() || generateSavedDeckId(),
    name: trimmedName,
    commander: cleanCommander,
    creatures,
    spells,
    createdAt: now,
    updatedAt: now,
  };
}
