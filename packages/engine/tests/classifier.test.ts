import { describe, expect, it } from 'vitest';
import { classifyCard } from '../src/classifier.js';

describe('classifyCard', () => {
  it('classifies known creatures from CARD_DB with exact Power/Toughness and traits', () => {
    const card = classifyCard('Krenko, Mob Boss');
    expect(card.cat).toBe('creature');
    expect(card.cmdr).toBe(true);
    expect(card.colors).toEqual(['R']);
    expect(card.stats).toEqual({ power: 3, toughness: 3 });
    expect(card.traits).toContain('reckless');

    const birds = classifyCard('Birds of Paradise');
    expect(birds.stats).toEqual({ power: 0, toughness: 1 });
  });

  it('never classifies non-creature cards as Court creatures', () => {
    const nonCreatures = [
      'Sol Ring',
      'Command Tower',
      'Rhystic Study',
      'Swords to Plowshares',
      'Blasphemous Act',
      'Oko, Thief of Crowns',
      'Arcane Signet',
      'Lightning Greaves',
    ];
    for (const name of nonCreatures) {
      const card = classifyCard(name);
      expect(card.cat).not.toBe('creature');
      expect(card.stats).toBeNull();
      expect(card.traits).toBeNull();
    }
  });

  it('defaults unknown obscure cards safely to Spell Events, never fake minions', () => {
    const unknown = classifyCard('Totally Invented Arcane Nonsense');
    expect(unknown.cat).not.toBe('creature');
    expect(unknown.cat).toBe('sorcery');
  });

  it('checks only the front face of double-faced cards from Scryfall data and parses P/T', () => {
    const frontLandBackCreature = classifyCard('Test DFC', null, {
      name: 'Mystic Shrine // Awakened Elemental',
      type_line: 'Land // Creature — Elemental',
      color_identity: ['G'],
    });
    expect(frontLandBackCreature.cat).toBe('land');

    const frontCreatureBackEnchantment = classifyCard('Test Creature DFC', null, {
      name: 'Fable Keeper // Song of Tales',
      type_line: 'Legendary Creature — Human Bard // Enchantment',
      color_identity: ['W', 'U'],
      card_faces: [
        {
          mana_cost: '{1}{W}{U}',
          power: '2',
          toughness: '3',
          image_uris: {
            art_crop: 'https://example.com/art.jpg',
            normal: 'https://example.com/normal.jpg',
          },
        },
      ],
    });
    expect(frontCreatureBackEnchantment.cat).toBe('creature');
    expect(frontCreatureBackEnchantment.cmdr).toBe(true);
    expect(frontCreatureBackEnchantment.artUrl).toBe('https://example.com/art.jpg');
    expect(frontCreatureBackEnchantment.imageUrl).toBe('https://example.com/normal.jpg');
    expect(frontCreatureBackEnchantment.manaCost).toBe('{1}{W}{U}');
    expect(frontCreatureBackEnchantment.stats).toEqual({ power: 2, toughness: 3 });

    const starCreature = classifyCard('Tarmogoyf', null, {
      name: 'Tarmogoyf',
      type_line: 'Creature — Lhurgoyf',
      color_identity: ['G'],
      power: '*',
      toughness: '1+*',
    });
    expect(starCreature.stats).toEqual({ power: 0, toughness: 1 });
    expect(starCreature.printedPower).toBe('*');
    expect(starCreature.printedToughness).toBe('1+*');
  });
});
