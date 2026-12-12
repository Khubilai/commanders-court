import type { ManaColor } from '@commanders-court/engine';
import { SCRYFALL_MANA_SYMBOLS, type ManaSymbolAsset } from './scryfallSymbols.js';

function escAttr(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return ch;
    }
  });
}

// Build canonical lookup for transposable hybrid/Phyrexian symbols (e.g., U/W -> W/U, W/2 -> 2/W, P/W -> W/P)
const TRANSPOSED_ALIASES: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [key, asset] of Object.entries(SCRYFALL_MANA_SYMBOLS)) {
    if (!asset.transposable) continue;
    const parts = key.split('/');
    if (parts.length === 2) {
      const reversed = `${parts[1]}/${parts[0]}`;
      if (!SCRYFALL_MANA_SYMBOLS[reversed]) {
        map.set(reversed, key);
      }
    } else if (parts.length === 3) {
      const [a, b, c] = parts;
      const perms = [
        `${a}/${c}/${b}`,
        `${b}/${a}/${c}`,
        `${b}/${c}/${a}`,
        `${c}/${a}/${b}`,
        `${c}/${b}/${a}`,
      ];
      for (const p of perms) {
        if (!SCRYFALL_MANA_SYMBOLS[p]) {
          map.set(p, key);
        }
      }
    }
  }
  return map;
})();

function normalizeSymbolToken(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^\{|\}$/g, '')
    .toUpperCase();
}

/**
 * Resolves a mana/card symbol token (with or without braces, any casing, or transposed hybrid order)
 * to its canonical Scryfall symbol key, or null if not in the bundled symbol catalog.
 */
export function resolveManaSymbolKey(raw: string): string | null {
  const token = normalizeSymbolToken(raw);
  if (!token) return null;
  if (SCRYFALL_MANA_SYMBOLS[token]) return token;
  const alias = TRANSPOSED_ALIASES.get(token);
  if (alias) return alias;
  return null;
}

export function getManaSymbolAsset(raw: string): ManaSymbolAsset | null {
  const key = resolveManaSymbolKey(raw);
  return key ? SCRYFALL_MANA_SYMBOLS[key] : null;
}

export function getManaSymbolLabel(raw: string): string {
  const asset = getManaSymbolAsset(raw);
  if (asset) return asset.label;
  const token = normalizeSymbolToken(raw) || 'C';
  return `${token} generic mana`;
}

function renderFallbackGenericSvg(token: string): string {
  const fs = token.length >= 3 ? 38 : token.length === 2 ? 52 : 62;
  return `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#CAC5C0"/><text x="50" y="69" text-anchor="middle" font-size="${fs}" font-weight="800" font-family="Georgia, serif" fill="#0D0F0F">${escAttr(token)}</text></svg>`;
}

export function renderManaSymbol(sym: string, inline = false): string {
  const token = normalizeSymbolToken(sym) || 'C';
  const asset = getManaSymbolAsset(token);
  const title = asset ? asset.label : `${token} generic mana`;
  const classes = ['mana-pip'];
  if (inline) classes.push('mana-inline');
  if (asset && !asset.circular) classes.push('mana-pip-icon');
  if (asset?.monochrome) classes.push('mana-pip-monochrome');

  const svg = asset ? asset.svg : renderFallbackGenericSvg(token);
  return `<span class="${classes.join(' ')}" title="${escAttr(title)}" role="img" aria-label="${escAttr(title)}">${svg}</span>`;
}

export function renderPips(colors?: ManaColor[], manaCost: string | null = null): string {
  if (manaCost && /\{[^}]+\}/.test(manaCost)) {
    // Support split/adventure mana costs like "{1}{R} // {3}{R}{R}" cleanly if encountered
    if (manaCost.includes('//')) {
      const faces = manaCost
        .split('//')
        .map((face) => {
          const syms = [...face.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
          return syms.map((sym) => renderManaSymbol(sym, false)).join('');
        })
        .filter(Boolean);
      if (faces.length > 0) {
        return faces.join('<span class="mana-split-sep" aria-hidden="true">//</span>');
      }
    }
    const syms = [...manaCost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
    if (syms.length) {
      return syms.map((sym) => renderManaSymbol(sym, false)).join('');
    }
  }
  return (colors && colors.length ? colors : (['C'] as ManaColor[]))
    .map((c) => renderManaSymbol(c, false))
    .join('');
}

const INLINE_SYMBOL_RE = /\{([A-Za-z0-9]+(?:\/[A-Za-z0-9]+){0,2})\}/g;

/**
 * Replaces MTG mana/card symbols inside already HTML-escaped prose text with inline authentic SVGs.
 * Unknown brace tokens (e.g., "{not_a_symbol}") are left untouched.
 */
export function renderInlineManaInEscaped(escapedStr: string): string {
  return escapedStr.replace(INLINE_SYMBOL_RE, (fullMatch, sym: string) => {
    if (resolveManaSymbolKey(sym) || /^\d{1,2}$/.test(sym)) {
      return renderManaSymbol(sym, true);
    }
    return fullMatch;
  });
}
