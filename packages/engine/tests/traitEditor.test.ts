import { describe, expect, it } from 'vitest';
import {
  MAX_PERMANENT_TRAITS,
  getConflictingPermTrait,
  togglePermanentTrait,
} from '../src/mutations.js';
import { computeOpinion, getEffectiveStats } from '../src/opinion.js';
import { loadPresetDeckState } from '../src/simulation.js';

describe('custom permanent trait editor', () => {
  it('adds and removes permanent traits on both Commander and minions and updates stats/opinions live', () => {
    const state = loadPresetDeckState('krenko')!;
    const minion = state.minions[0];

    // Start from known baseline traits
    state.commander.permTraits = ['reckless'];
    minion.permTraits = ['humble'];

    const beforeStats = getEffectiveStats(minion);
    const beforeOpinion = computeOpinion(minion, state.commander, state).score;

    // Make minion Bloodthirsty (+2 power, -1 toughness, likes Reckless +14)
    const addRes = togglePermanentTrait(state, minion.id, 'bloodthirsty');
    expect(addRes.ok).toBe(true);
    expect(addRes.action).toBe('added');
    expect(minion.permTraits).toContain('bloodthirsty');

    const afterStats = getEffectiveStats(minion);
    const afterOpinion = computeOpinion(minion, state.commander, state).score;
    expect(afterStats.power.total).toBe(beforeStats.power.total + 2);
    expect(afterOpinion).toBeGreaterThan(beforeOpinion);

    // Toggle Commander trait using 'commander' target
    const cmdrAdd = togglePermanentTrait(state, 'commander', 'generous');
    expect(cmdrAdd.ok).toBe(true);
    expect(cmdrAdd.action).toBe('added');
    expect(state.commander.permTraits).toContain('generous');

    // Removing the trait works and restores state
    const removeRes = togglePermanentTrait(state, minion.id, 'bloodthirsty');
    expect(removeRes.ok).toBe(true);
    expect(removeRes.action).toBe('removed');
    expect(minion.permTraits).not.toContain('bloodthirsty');
    expect(getEffectiveStats(minion).power.total).toBe(beforeStats.power.total);
  });

  it('enforces the maximum of 4 permanent traits per character', () => {
    const state = loadPresetDeckState('krenko')!;
    state.commander.permTraits = ['reckless', 'greedy', 'ambitious', 'feral'];
    expect(state.commander.permTraits.length).toBe(MAX_PERMANENT_TRAITS);

    const blocked = togglePermanentTrait(state, 'commander', 'loyal');
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('max_reached');
    expect(state.commander.permTraits).toHaveLength(4);

    // Removing one frees up a slot
    const removed = togglePermanentTrait(state, 'commander', 'feral');
    expect(removed.ok).toBe(true);
    const added = togglePermanentTrait(state, 'commander', 'loyal');
    expect(added.ok).toBe(true);
    expect(state.commander.permTraits).toHaveLength(4);
    expect(state.commander.permTraits).toContain('loyal');
  });

  it('prevents contradictory trait pairs using areOppositeTraits and rejects temporary traits', () => {
    const state = loadPresetDeckState('krenko')!;
    const minion = state.minions[0];
    minion.permTraits = ['pacifist'];

    expect(getConflictingPermTrait(minion, 'bloodthirsty')).toBe('pacifist');
    expect(getConflictingPermTrait(minion, 'loyal')).toBeNull();

    const conflict = togglePermanentTrait(state, minion.id, 'bloodthirsty');
    expect(conflict.ok).toBe(false);
    expect(conflict.reason).toBe('opposite_conflict');
    expect(conflict.conflictTraitId).toBe('pacifist');
    expect(minion.permTraits).toEqual(['pacifist']);

    // Removing pacifist unlocks bloodthirsty
    expect(togglePermanentTrait(state, minion.id, 'pacifist').ok).toBe(true);
    expect(togglePermanentTrait(state, minion.id, 'bloodthirsty').ok).toBe(true);
    expect(minion.permTraits).toEqual(['bloodthirsty']);

    // Rejects temporary or unknown trait IDs
    const tempAttempt = togglePermanentTrait(state, minion.id, 'skullclamped');
    expect(tempAttempt.ok).toBe(false);
    expect(tempAttempt.reason).toBe('invalid_trait');
  });
});
