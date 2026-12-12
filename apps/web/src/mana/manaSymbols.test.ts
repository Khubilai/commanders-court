import { describe, expect, it } from 'vitest';
import {
  getManaSymbolAsset,
  getManaSymbolLabel,
  renderInlineManaInEscaped,
  renderManaSymbol,
  renderPips,
  resolveManaSymbolKey,
} from './manaSymbols.js';
import { SCRYFALL_MANA_SYMBOLS } from './scryfallSymbols.js';

describe('manaSymbols', () => {
  it('bundles all core, generic (0-20), hybrid, Phyrexian, snow, and utility symbols', () => {
    const required = [
      'W', 'U', 'B', 'R', 'G', 'C', 'S', 'X',
      '0', '1', '2', '3', '10', '15', '20',
      'W/U', 'W/B', 'U/B', 'U/R', 'B/R', 'B/G', 'R/G', 'R/W', 'G/W', 'G/U',
      '2/W', '2/U', '2/B', '2/R', '2/G',
      'C/W', 'C/U', 'C/B', 'C/R', 'C/G',
      'W/P', 'U/P', 'B/P', 'R/P', 'G/P', 'H',
      'W/U/P', 'G/U/P', 'B/G/P',
      'T', 'Q', 'E',
    ];
    for (const sym of required) {
      expect(SCRYFALL_MANA_SYMBOLS[sym], `missing symbol ${sym}`).toBeDefined();
      expect(SCRYFALL_MANA_SYMBOLS[sym].svg).toContain('<svg ');
      expect(SCRYFALL_MANA_SYMBOLS[sym].svg).not.toMatch(/\bid=/);
      expect(SCRYFALL_MANA_SYMBOLS[sym].svg).toContain('aria-hidden="true"');
    }
  });

  it('resolves exact, lowercase, braced, and transposed hybrid/Phyrexian symbols', () => {
    expect(resolveManaSymbolKey('w')).toBe('W');
    expect(resolveManaSymbolKey('{u/w}')).toBe('W/U');
    expect(resolveManaSymbolKey('W/2')).toBe('2/W');
    expect(resolveManaSymbolKey('P/W')).toBe('W/P');
    expect(resolveManaSymbolKey('U/G/P')).toBe('G/U/P');
    expect(resolveManaSymbolKey('W/C')).toBe('C/W');
    expect(resolveManaSymbolKey('NOT_A_SYMBOL')).toBeNull();
  });

  it('renders authentic Scryfall SVGs with accessible title and aria-label', () => {
    const html = renderManaSymbol('W/U', false);
    expect(html).toContain('class="mana-pip"');
    expect(html).toContain('role="img"');
    expect(html).toContain('title="White or blue mana"');
    expect(html).toContain('aria-label="White or blue mana"');
    expect(html).toContain(SCRYFALL_MANA_SYMBOLS['W/U'].svg);
  });

  it('applies inline and non-circular/monochrome classes appropriately', () => {
    const inlineSnow = renderManaSymbol('S', true);
    expect(inlineSnow).toContain('class="mana-pip mana-inline"');
    expect(inlineSnow).toContain('Snow mana');

    const energy = renderManaSymbol('E', true);
    expect(energy).toContain('mana-pip-icon');
    expect(energy).not.toContain('mana-pip-monochrome');

    const phyrexianGeneric = renderManaSymbol('H', false);
    expect(phyrexianGeneric).toContain('mana-pip-icon');
    expect(phyrexianGeneric).toContain('mana-pip-monochrome');
  });

  it('falls back gracefully for out-of-range generic numbers', () => {
    const html = renderManaSymbol('25', false);
    expect(getManaSymbolAsset('25')).toBeNull();
    expect(getManaSymbolLabel('25')).toBe('25 generic mana');
    expect(html).toContain('title="25 generic mana"');
    expect(html).toContain('>25</text>');
  });

  it('renders full mana costs via renderPips and falls back to color identity', () => {
    const hybridCost = renderPips(['W', 'U'], '{2}{W/U}{G/U/P}{S}');
    expect(hybridCost).toContain(SCRYFALL_MANA_SYMBOLS['2'].svg);
    expect(hybridCost).toContain(SCRYFALL_MANA_SYMBOLS['W/U'].svg);
    expect(hybridCost).toContain(SCRYFALL_MANA_SYMBOLS['G/U/P'].svg);
    expect(hybridCost).toContain(SCRYFALL_MANA_SYMBOLS['S'].svg);

    const splitCost = renderPips(['R'], '{1}{R} // {3}{R}{R}');
    expect(splitCost).toContain('mana-split-sep');
    expect(splitCost).toContain(SCRYFALL_MANA_SYMBOLS['1'].svg);
    expect(splitCost).toContain(SCRYFALL_MANA_SYMBOLS['3'].svg);

    const colorFallback = renderPips(['B', 'G'], null);
    expect(colorFallback).toContain(SCRYFALL_MANA_SYMBOLS.B.svg);
    expect(colorFallback).toContain(SCRYFALL_MANA_SYMBOLS.G.svg);
  });

  it('replaces inline symbols including hybrid, Phyrexian, snow, and tap while ignoring non-symbols', () => {
    const text = 'Pay {2/W}, {G/U/P}, {S}, {T}, or {1} — ignore {foo} and {not/real}';
    const rendered = renderInlineManaInEscaped(text);
    expect(rendered).toContain('mana-inline');
    expect(rendered).toContain(SCRYFALL_MANA_SYMBOLS['2/W'].svg);
    expect(rendered).toContain(SCRYFALL_MANA_SYMBOLS['G/U/P'].svg);
    expect(rendered).toContain(SCRYFALL_MANA_SYMBOLS.S.svg);
    expect(rendered).toContain(SCRYFALL_MANA_SYMBOLS.T.svg);
    expect(rendered).toContain(SCRYFALL_MANA_SYMBOLS['1'].svg);
    expect(rendered).toContain('{foo}');
    expect(rendered).toContain('{not/real}');
  });
});
