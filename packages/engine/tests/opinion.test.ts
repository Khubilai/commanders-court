import { describe, expect, it } from 'vitest';
import { classifyCard } from '../src/classifier.js';
import { addMemory, addTempTrait } from '../src/mutations.js';
import { computeOpinion, computePairOpinion, getEffectiveStats, opinionMoodLabel } from '../src/opinion.js';
import { createEntityFromCard } from '../src/simulation.js';

describe('opinion and stats engine', () => {
  it('keeps printed Power & Toughness immutable to permanent traits while applying temporary modifiers and 3/3 Elk overrides', () => {
    const birds = createEntityFromCard(classifyCard('Birds of Paradise'), 1);
    const before = getEffectiveStats(birds);
    expect(before.power.printed).toBe(0);
    expect(before.toughness.printed).toBe(1);
    expect(before.power.total).toBe(0);
    expect(before.toughness.total).toBe(1);
    expect(before.power.mod).toBe(0);
    expect(before.toughness.mod).toBe(0);
    expect(before.power.sources.some((s) => s.label === 'Feeble')).toBe(false);

    addTempTrait(birds, 'greaves_zoomies', 3);
    const zoomed = getEffectiveStats(birds);
    expect(zoomed.power.mod).toBe(before.power.mod + 2);

    const krenko = createEntityFromCard(classifyCard('Krenko, Mob Boss'), 0);
    const krenkoBefore = getEffectiveStats(krenko);
    expect(krenkoBefore.power.printed).toBe(3);
    expect(krenkoBefore.toughness.printed).toBe(3);
    expect(krenkoBefore.power.total).toBe(3);
    expect(krenkoBefore.toughness.total).toBe(3);

    addTempTrait(krenko, 'skullclamped', 3);
    const clamped = getEffectiveStats(krenko);
    expect(clamped.power.mod).toBe(krenkoBefore.power.mod + 1);
    expect(clamped.toughness.mod).toBe(krenkoBefore.toughness.mod - 1);

    const urDragon = createEntityFromCard(classifyCard('The Ur-Dragon'), 2);
    expect(getEffectiveStats(urDragon).power.printed).toBe(10);
    expect(getEffectiveStats(urDragon).toughness.printed).toBe(10);
    addTempTrait(urDragon, 'turned_into_elk', 3);
    const elked = getEffectiveStats(urDragon);
    expect(elked.power.overridden).toBe(true);
    expect(elked.power.base).toBe(3);
    expect(elked.toughness.base).toBe(3);
    expect(elked.power.sources.some((s) => s.kind === 'override')).toBe(true);
  });

  it('computes itemized opinion breakdown including kinship, trait chemistry, roles, memories, and authority', () => {
    const krenko = createEntityFromCard(classifyCard('Krenko, Mob Boss'), 0);
    const goblin = createEntityFromCard(classifyCard('Goblin Chieftain'), 1);
    goblin.role = 'lieutenant';
    addMemory(goblin, 'Great banter', 15, 4);

    const res = computeOpinion(goblin, krenko, { authority: 90 });
    expect(res.score).toBeGreaterThan(40);
    expect(res.score).toBeLessThanOrEqual(100);
    expect(res.breakdown.some((b) => b.label.includes('Fellow Goblin'))).toBe(true);
    expect(res.breakdown.some((b) => b.category === 'role')).toBe(true);
    expect(res.breakdown.some((b) => b.category === 'authority')).toBe(true);
    expect(opinionMoodLabel(res.score).label).toMatch(/Loyal Ally|Devoted Fanatic/);
  });

  it('computes minion-to-minion pair opinion with pairMods', () => {
    const a = createEntityFromCard(classifyCard('Goblin Chieftain'), 1);
    const b = createEntityFromCard(classifyCard('Goblin Warchief'), 2);
    const baseScore = computePairOpinion(a, b);
    const pairKey = [a.id, b.id].sort().join('::');
    const boosted = computePairOpinion(a, b, { [pairKey]: 20 });
    expect(boosted).toBeGreaterThanOrEqual(baseScore);
  });
});
