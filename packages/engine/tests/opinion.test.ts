import { describe, expect, it } from 'vitest';
import { classifyCard } from '../src/classifier.js';
import { addMemory, addTempTrait } from '../src/mutations.js';
import { computeOpinion, computePairOpinion, getEffectiveStats, opinionMoodLabel } from '../src/opinion.js';
import { createEntityFromCard } from '../src/simulation.js';

describe('opinion and stats engine', () => {
  it('computes effective stats with permanent and temporary trait modifiers', () => {
    const entity = createEntityFromCard(classifyCard('Birds of Paradise'), 1);
    const before = getEffectiveStats(entity);
    expect(before.might.sources.some((s) => s.label === 'Feeble')).toBe(true);

    addTempTrait(entity, 'greaves_zoomies', 3);
    const after = getEffectiveStats(entity);
    expect(after.might.mod).toBe(before.might.mod + 3);
    expect(after.cunning.total).toBe(before.cunning.total + 2);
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
