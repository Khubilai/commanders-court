import { describe, expect, it } from 'vitest';
import type { ClassifiedCard, SavedDeck } from '@commanders-court/engine';
import {
  buildSavedDeckFromCards,
  defaultSavedDeckName,
  mergeSavedDecks,
  parseSavedDeckSelectValue,
  readLocalSavedDecks,
  removeLocalSavedDeck,
  toSavedDeckSelectValue,
  upsertLocalSavedDeck,
} from './savedDecks.js';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

const sampleCommander: ClassifiedCard = {
  name: "Yuriko, the Tiger's Shadow",
  cat: 'creature',
  colors: ['U', 'B'],
  types: 'Legendary Creature — Human Ninja',
  cmdr: true,
  isSelectedCommander: true,
  artUrl: null,
  stats: { power: 1, toughness: 3 },
  traits: ['scheming'],
};

const sampleCreature: ClassifiedCard = {
  name: 'Baleful Strix',
  cat: 'creature',
  colors: ['U', 'B'],
  types: 'Artifact Creature — Bird',
  cmdr: false,
  artUrl: null,
  stats: { power: 1, toughness: 1 },
  traits: ['cautious'],
};

const sampleSpell: ClassifiedCard = {
  name: 'Sol Ring',
  cat: 'artifact',
  colors: ['C'],
  types: 'Artifact',
  cmdr: false,
  artUrl: null,
  stats: null,
  traits: null,
};

describe('savedDecks store helpers', () => {
  it('encodes and parses saved deck selector values without colliding with built-in presets', () => {
    expect(toSavedDeckSelectValue('deck_123')).toBe('saved:deck_123');
    expect(parseSavedDeckSelectValue('saved:deck_123')).toBe('deck_123');
    expect(parseSavedDeckSelectValue('krenko')).toBeNull();
    expect(parseSavedDeckSelectValue('saved:')).toBeNull();
    expect(parseSavedDeckSelectValue(null)).toBeNull();
  });

  it('builds a SavedDeck separating Creature minions from non-creature spells', () => {
    const deck = buildSavedDeckFromCards({
      name: '  Yuriko Ninja Squad  ',
      commander: sampleCommander,
      cards: [sampleCommander, sampleCreature, sampleSpell],
    });

    expect(deck.name).toBe('Yuriko Ninja Squad');
    expect(deck.commander.name).toBe("Yuriko, the Tiger's Shadow");
    expect(deck.commander.isSelectedCommander).toBeUndefined();
    expect(deck.creatures.map((c) => c.name)).toEqual(['Baleful Strix']);
    expect(deck.spells.map((s) => s.name)).toEqual(['Sol Ring']);

    const unnamed = buildSavedDeckFromCards({
      name: '   ',
      commander: sampleCommander,
      cards: [sampleCommander, sampleCreature],
    });
    expect(unnamed.name).toBe(defaultSavedDeckName("Yuriko, the Tiger's Shadow"));
  });

  it('persists, updates, merges, and removes saved decks in local storage', () => {
    const storage = createMemoryStorage();
    const deckA: SavedDeck = {
      id: 'd1',
      name: 'Deck A',
      commander: sampleCommander,
      creatures: [sampleCreature],
      spells: [sampleSpell],
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: '2026-12-13T10:00:00.000Z',
    };
    const deckB: SavedDeck = {
      ...deckA,
      id: 'd2',
      name: 'Deck B',
      updatedAt: '2026-12-13T12:00:00.000Z',
    };

    upsertLocalSavedDeck(deckA, storage);
    upsertLocalSavedDeck(deckB, storage);
    expect(readLocalSavedDecks(storage).map((d) => d.id)).toEqual(['d2', 'd1']);

    const newerDeckA: SavedDeck = {
      ...deckA,
      name: 'Deck A Renamed',
      updatedAt: '2026-12-13T14:00:00.000Z',
    };
    const merged = mergeSavedDecks(readLocalSavedDecks(storage), [newerDeckA]);
    expect(merged.map((d) => d.name)).toEqual(['Deck A Renamed', 'Deck B']);

    removeLocalSavedDeck('d1', storage);
    expect(readLocalSavedDecks(storage).map((d) => d.id)).toEqual(['d2']);
  });
});
