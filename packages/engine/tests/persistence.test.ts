import { describe, expect, it } from 'vitest';
import { computeOpinion } from '../src/opinion.js';
import {
  CAMPAIGN_SAVE_VERSION,
  deserializeGameState,
  formatChronicleMarkdown,
  formatSharedChronicleMarkdown,
  serializeGameState,
} from '../src/persistence.js';
import {
  advanceTurn,
  assignRole,
  loadPresetDeckState,
  performMinionAction,
  resolveEventChoice,
} from '../src/simulation.js';

describe('campaign persistence and chronicle export', () => {
  it('round-trips game state through JSON with intact opinions, traits, chronicle, and live event choices', () => {
    const state = loadPresetDeckState('atraxa')!;
    const minion = state.minions[0];
    assignRole(state, minion.id, 'lieutenant');
    performMinionAction(state, minion.id, 'banter');
    advanceTurn(state);

    const beforeOpinion = computeOpinion(minion, state.commander, state).score;
    const serialized = serializeGameState(state, { presetKey: 'atraxa' });
    expect(serialized.version).toBe(CAMPAIGN_SAVE_VERSION);

    const rawJson = JSON.stringify(serialized);
    const restored = deserializeGameState(JSON.parse(rawJson));
    expect(restored).not.toBeNull();
    expect(restored!.presetKey).toBe('atraxa');

    const loaded = restored!.state;
    expect(loaded.deckName).toBe(state.deckName);
    expect(loaded.turn).toBe(2);
    expect(loaded.commander.name).toBe(state.commander.name);
    expect(loaded.minions.length).toBe(state.minions.length);
    expect(loaded.chronicle.length).toBe(state.chronicle.length);

    const loadedMinion = loaded.minions.find((m) => m.id === minion.id)!;
    expect(loadedMinion.role).toBe('lieutenant');
    expect(computeOpinion(loadedMinion, loaded.commander, loaded).score).toBe(beforeOpinion);

    // Rehydrated currentEvent must have executable choice closures bound to loaded state
    expect(loaded.currentEvent).not.toBeNull();
    const res = resolveEventChoice(loaded, 0);
    expect(res).not.toBeNull();
    expect(loaded.eventResolved).toBe(true);
    expect(loaded.eventOutcomeText.length).toBeGreaterThan(0);
  });

  it('preserves resolved event state and rejects corrupt payloads safely', () => {
    const state = loadPresetDeckState('krenko')!;
    resolveEventChoice(state, 0);
    expect(state.eventResolved).toBe(true);

    const saved = JSON.parse(JSON.stringify(serializeGameState(state, { presetKey: 'krenko' })));
    const restored = deserializeGameState(saved);
    expect(restored).not.toBeNull();
    expect(restored!.state.eventResolved).toBe(true);
    expect(restored!.state.eventOutcomeText).toBe(state.eventOutcomeText);

    expect(deserializeGameState(null)).toBeNull();
    expect(deserializeGameState({})).toBeNull();
    expect(deserializeGameState({ deckName: 'Bad', turn: 0 })).toBeNull();
  });

  it('formats a clean Discord-ready Markdown Chronicle recap', () => {
    const state = loadPresetDeckState('edgar')!;
    assignRole(state, state.minions[0].id, 'jester');
    resolveEventChoice(state, 0);
    advanceTurn(state);

    const md = formatChronicleMarkdown(state, {
      shareUrl: 'https://example.com/?chronicle=abc123',
    });

    expect(md).toContain("## 👑 Commander's Court — Edgar Markov");
    expect(md).toContain('**Turn 2**');
    expect(md).toContain('Court Jester');
    expect(md).toContain('### 📜 Chronicle Recap');
    expect(md).toContain('**T1:**');
    expect(md).toContain('https://example.com/?chronicle=abc123');

    const sharedMd = formatSharedChronicleMarkdown({
      deckName: state.deckName,
      commanderName: state.commander.name,
      turns: state.turn,
      entries: state.chronicle,
    });
    expect(sharedMd).toContain("Commander's Court — Edgar Markov");
    expect(sharedMd).toContain('**Turns Played:** 2');
  });
});
