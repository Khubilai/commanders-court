import { describe, expect, it } from 'vitest';
import { loadPresetDeckState } from '@commanders-court/engine';
import {
  classifySpellWing,
  computeCastleFlavor,
  computeCastleWings,
  computeReignStatus,
  extractHouseTitle,
  getColorIdentityName,
  normalizeHeraldicColors,
  renderCommanderCrestSVG,
  resolveCommanderEmblem,
} from './commanderCrest.js';

describe('commanderCrest heraldry', () => {
  it('normalizes color identity in canonical WUBRG order with colorless fallback', () => {
    expect(normalizeHeraldicColors(['G', 'W', 'B', 'U'])).toEqual(['W', 'U', 'B', 'G']);
    expect(normalizeHeraldicColors(['R', 'R'])).toEqual(['R']);
    expect(normalizeHeraldicColors([])).toEqual(['C']);
    expect(normalizeHeraldicColors(['C'])).toEqual(['C']);
  });

  it('names MTG color identities and extracts clean House titles', () => {
    expect(getColorIdentityName(['R'])).toBe('Mono-Red');
    expect(getColorIdentityName(['B', 'G'])).toBe('Golgari');
    expect(getColorIdentityName(['W', 'B', 'R'])).toBe('Mardu');
    expect(getColorIdentityName(['W', 'U', 'B', 'G'])).toBe('Witch-Maw');
    expect(getColorIdentityName(['W', 'U', 'B', 'R', 'G'])).toBe('Five-Color');

    expect(extractHouseTitle('Krenko, Mob Boss')).toBe('House of Krenko');
    expect(extractHouseTitle("Atraxa, Praetors' Voice")).toBe('House of Atraxa');
    expect(extractHouseTitle('Edgar Markov')).toBe('House of Edgar Markov');
    expect(extractHouseTitle("Yuriko, the Tiger's Shadow")).toBe('House of Yuriko');
  });

  it('resolves iconic subtype emblems and falls back to Royal Keep', () => {
    expect(resolveCommanderEmblem('Legendary Creature — Goblin Warrior').id).toBe('goblin');
    expect(resolveCommanderEmblem('Legendary Creature — Phyrexian Angel Horror').id).toBe('phyrexian');
    expect(resolveCommanderEmblem('Legendary Creature — Vampire Knight').id).toBe('vampire');
    expect(resolveCommanderEmblem('Legendary Creature — Squirrel Warrior').id).toBe('squirrel');
    expect(resolveCommanderEmblem('Legendary Creature — Human Ninja').id).toBe('ninja');
    expect(resolveCommanderEmblem('Legendary Creature — Angel').id).toBe('angel');
    expect(resolveCommanderEmblem('Legendary Artifact Creature — Goblin Artificer').id).toBe('goblin');
    expect(resolveCommanderEmblem('Legendary Creature — Human Noble').id).toBe('keep');
  });

  it('renders multi-color heraldic shield divisions without letter text and with unique clip ids', () => {
    const mono = renderCommanderCrestSVG(
      { name: 'Krenko, Mob Boss', colors: ['R'], types: 'Legendary Creature — Goblin Warrior' },
      undefined,
      'sheet',
    );
    const quad = renderCommanderCrestSVG(
      { name: "Atraxa, Praetors' Voice", colors: ['W', 'U', 'B', 'G'], types: 'Legendary Creature — Phyrexian Angel Horror' },
      undefined,
      'sheet',
    );
    const quadModal = renderCommanderCrestSVG(
      { name: "Atraxa, Praetors' Voice", colors: ['W', 'U', 'B', 'G'], types: 'Legendary Creature — Phyrexian Angel Horror' },
      undefined,
      'modal',
    );
    const five = renderCommanderCrestSVG(
      { name: 'Kenrith, the Returned King', colors: ['W', 'U', 'B', 'R', 'G'], types: 'Legendary Creature — Human Noble' },
      undefined,
      'sheet',
    );

    expect(mono).not.toContain('<text');
    expect(quad).toContain('width="20" height="21"'); // quarterly 4-color division
    expect(five.match(/<polygon /g)?.length).toBe(5); // 5-color sunburst wedges
    expect(quad).not.toBe(quadModal);
  });

  it('builds castle flavor descriptions combining color identity and tribe', () => {
    expect(computeCastleFlavor(['R'], 'Legendary Creature — Goblin Warrior')).toBe('Mono-Red Goblin Fort');
    expect(computeCastleFlavor(['W', 'B', 'R'], 'Legendary Creature — Vampire Knight')).toBe('Mardu Vampire Keep');
    expect(computeCastleFlavor(['B', 'G'], 'Legendary Creature — Squirrel Warrior')).toBe('Golgari Squirrel Warren');
  });

  it('computes live reign status tiers across plots, stress, authority, and golden reign', () => {
    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset state');

    state.plots = [{ id: 'p1', leaderId: state.minions[0].id, title: 'Strike', progress: 60 }];
    const plotStatus = computeReignStatus(state);
    expect(plotStatus.tier).toBe('crisis');
    expect(plotStatus.alertKind).toBe('plot');

    state.plots = [];
    state.authority = 20;
    const lowAuth = computeReignStatus(state);
    expect(lowAuth.tier).toBe('crisis');
    expect(lowAuth.alertKind).toBe('authority');

    state.authority = 70;
    state.stress = 75;
    const highStress = computeReignStatus(state);
    expect(highStress.tier).toBe('crisis');
    expect(highStress.alertKind).toBe('stress');
    expect(highStress.stressToBreak).toBe(10);

    state.stress = 55;
    const strained = computeReignStatus(state);
    expect(strained.tier).toBe('strained');
    expect(strained.alertKind).toBe('strained');

    state.authority = 90;
    state.stress = 10;
    for (const m of state.minions) {
      m.memories.push({ label: 'Loved speech', delta: 40, turns: 5 });
    }
    const golden = computeReignStatus(state);
    expect(golden.tier).toBe('golden');
    expect(golden.alertKind).toBe('golden');
  });

  it('routes deck cards into canonical LORE.md Castle Wings', () => {
    expect(classifySpellWing({ cat: 'instant', types: 'Instant' })).toBe('library');
    expect(classifySpellWing({ cat: 'sorcery', types: 'Sorcery' })).toBe('library');
    expect(classifySpellWing({ cat: 'artifact', types: 'Artifact — Equipment' })).toBe('armory');
    expect(classifySpellWing({ cat: 'artifact', types: 'Artifact — Vehicle' })).toBe('stables');
    expect(classifySpellWing({ cat: 'artifact', types: 'Artifact' })).toBe('treasury');
    expect(classifySpellWing({ cat: 'enchantment', types: 'Enchantment' })).toBe('edicts');
    expect(classifySpellWing({ cat: 'planeswalker', types: 'Legendary Planeswalker — Jace' })).toBe('guests');
    expect(classifySpellWing({ cat: 'land', types: 'Land' })).toBe('grounds');

    const state = loadPresetDeckState('krenko');
    if (!state) throw new Error('Expected krenko preset state');
    state.minions[0].sideboarded = true;
    const wings = computeCastleWings(state);
    const byId = Object.fromEntries(wings.map((w) => [w.id, w]));

    expect(byId.throne.cards).toHaveLength(1);
    expect(byId.court.cards).toHaveLength(state.minions.length - 1);
    expect(byId.dungeons.cards).toHaveLength(1);
    expect(byId.armory.cards.some((c) => c.name === 'Skullclamp' || c.name === 'Lightning Greaves')).toBe(true);
    expect(byId.treasury.cards.some((c) => c.name === 'Sol Ring')).toBe(true);
  });
});
