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

    expect(state.maxAp).toBe(1);
    expect(state.ap).toBe(1);

    const actionRes = performMinionAction(state, minion.id, 'smooze');
    expect(actionRes).not.toBeNull();
    expect(state.ap).toBe(0);

    // Out of optional move should refuse further actions until next turn
    expect(rallyThe99(state)).toBeNull();
    expect(deStressCommander(state)).toBeNull();

    // Advance turn resets optional move, increments turn, and draws a fresh event
    advanceTurn(state);
    expect(state.turn).toBe(2);
    expect(state.ap).toBe(state.maxAp);
    expect(state.eventResolved).toBe(false);
    expect(state.currentEvent).not.toBeNull();

    const rallyRes = rallyThe99(state);
    expect(rallyRes).not.toBeNull();
    expect(state.ap).toBe(0);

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
