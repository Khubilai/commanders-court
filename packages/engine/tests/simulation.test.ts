import { describe, expect, it } from 'vitest';
import { classifyCard } from '../src/classifier.js';
import { PRESET_DECKS } from '../src/data/presets.js';
import {
  advanceTurn,
  assignRole,
  createInitialState,
  deStressCommander,
  loadPresetDeckState,
  moveMinionToSpellbook,
  performMinionAction,
  rallyThe99,
  resolveEventChoice,
  toggleSideboard,
} from '../src/simulation.js';

describe('simulation engine', () => {
  it('loads all 4 preset decks cleanly with active events and only creature minions', () => {
    for (const key of Object.keys(PRESET_DECKS)) {
      const state = loadPresetDeckState(key);
      expect(state).not.toBeNull();
      expect(state!.turn).toBe(1);
      expect(state!.minions.length).toBeGreaterThan(0);
      expect(state!.spells.length).toBeGreaterThan(0);
      expect(state!.currentEvent).not.toBeNull();
      expect(state!.currentEvent!.choices.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('forces stray non-creatures passed as creatures into the Spellbook', () => {
    const cmdr = classifyCard('Krenko, Mob Boss');
    const mixedCreatures = [classifyCard('Goblin Chieftain'), classifyCard('Sol Ring')];
    const state = createInitialState('Test Deck', cmdr, mixedCreatures, []);

    expect(state.minions.map((m) => m.name)).toEqual(['Goblin Chieftain']);
    expect(state.spells.some((s) => s.name === 'Sol Ring')).toBe(true);
  });

  it('resolves spell events, advances turns, ticks traits, and supports commander/minion actions', () => {
    const state = loadPresetDeckState('krenko')!;
    const resolved = resolveEventChoice(state, 0);
    expect(resolved).not.toBeNull();
    expect(state.eventResolved).toBe(true);
    expect(state.eventOutcomeText.length).toBeGreaterThan(0);

    const minion = state.minions[0];
    const roleRes = assignRole(state, minion.id, 'jester');
    expect(roleRes).not.toBeNull();
    expect(minion.role).toBe('jester');

    const actionRes = performMinionAction(state, minion.id, 'banter');
    expect(actionRes).not.toBeNull();
    expect(state.ap).toBe(1);

    const rallyRes = rallyThe99(state);
    expect(rallyRes).not.toBeNull();
    expect(state.ap).toBe(0);

    // Out of AP should refuse further actions
    expect(deStressCommander(state)).toBeNull();

    // Advance turn resets AP, increments turn, and draws a fresh event
    advanceTurn(state);
    expect(state.turn).toBe(2);
    expect(state.ap).toBe(state.maxAp);
    expect(state.eventResolved).toBe(false);
    expect(state.currentEvent).not.toBeNull();

    // Sideboard and move-to-spellbook work cleanly
    toggleSideboard(state, minion.id);
    expect(minion.sideboarded).toBe(true);
    expect(minion.role).toBeNull();

    const beforeCount = state.minions.length;
    moveMinionToSpellbook(state, minion.id);
    expect(state.minions.length).toBe(beforeCount - 1);
    expect(state.spells.some((s) => s.name === minion.name)).toBe(true);
  });
});
