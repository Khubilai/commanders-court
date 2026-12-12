import { classifyCard } from './classifier.js';
import type { ClassifiedCard, EnrichOptions, EnrichResult, ScryfallCardData } from './types.js';

export const BASIC_LANDS = new Set([
  'plains', 'island', 'swamp', 'mountain', 'forest', 'wastes',
  'snow-covered plains', 'snow-covered island', 'snow-covered swamp',
  'snow-covered mountain', 'snow-covered forest',
]);

export function splitCSVLine(line: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) {
      res.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

export function parseDeckCSV(lines: string[]): ClassifiedCard[] {
  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase().trim());
  const nameIdx = headers.findIndex((h) => h === 'name' || h === 'card name' || h === 'card');
  const typeIdx = headers.findIndex((h) => h.includes('type'));
  const secIdx = headers.findIndex(
    (h) => h.includes('section') || h.includes('category') || h.includes('board'),
  );
  if (nameIdx === -1) return [];

  const cards: ClassifiedCard[] = [];
  const seen = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    let name = (cols[nameIdx] || '').trim();
    if (!name) continue;
    if (name.includes(' // ')) name = name.split(' // ')[0].trim();
    const lower = name.toLowerCase();
    if (BASIC_LANDS.has(lower) || seen.has(lower)) continue;
    const sec = secIdx !== -1 ? cols[secIdx] || '' : '';
    if (/sideboard|maybeboard/i.test(sec)) continue;
    seen.add(lower);

    const typeHint = typeIdx !== -1 ? cols[typeIdx] || '' : sec;
    const c = classifyCard(name, typeHint || sec);
    if (/commander/i.test(sec)) {
      c.cat = 'creature';
      c.cmdr = true;
      c.explicitCmdr = true;
    }
    cards.push(c);
  }
  return cards;
}

export function parseDeckText(rawText: string): ClassifiedCard[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  // Check if CSV (e.g. Archidekt / Moxfield / Manabox CSV)
  if (lines[0].includes(',') && /name|card/i.test(lines[0])) {
    return parseDeckCSV(lines);
  }

  let currentSection: string | null = null;
  const cards: ClassifiedCard[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    if (/^#/.test(rawLine)) continue;
    const cleanHeader = rawLine
      .replace(/^\/\/\s*/, '')
      .replace(/\(\d+\)/g, '')
      .replace(/:$/, '')
      .trim();
    if (
      /^(commander|commanders|creatures?|instants?|sorceries|sorcery|artifacts?|enchantments?|planeswalkers?|lands?|spells?|deck|mainboard|sideboard|maybeboard|companions?)$/i.test(
        cleanHeader,
      )
    ) {
      currentSection = cleanHeader.toLowerCase();
      continue;
    }
    if (currentSection === 'sideboard' || currentSection === 'maybeboard') continue;

    let line = rawLine.replace(/^\d+\s*[xX]?\s+/, '');
    const isCmdrTag =
      /\*cmdr\*|\*commander\*|\[commander\]/i.test(line) ||
      currentSection === 'commander' ||
      currentSection === 'commanders';

    if (/^commander:\s*/i.test(line)) {
      line = line.replace(/^commander:\s*/i, '');
    }

    line = line
      .replace(/\s*\*[^*]+\*/g, '')
      .replace(/\s*\[[^\]]+\]/g, '')
      .replace(/\s*\([A-Za-z0-9]{2,6}\)\s*[A-Za-z0-9★-]*.*$/, '')
      .replace(/\s+#.*$/, '')
      .trim();

    if (line.includes(' // ')) line = line.split(' // ')[0].trim();
    if (!line || line.length < 2) continue;

    const lower = line.toLowerCase();
    if (BASIC_LANDS.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);

    const classified = classifyCard(line, currentSection);
    if (isCmdrTag) {
      classified.cat = 'creature';
      classified.cmdr = true;
      classified.explicitCmdr = true;
    }
    cards.push(classified);
  }

  return cards;
}

function applyScryfallMap(
  cards: ClassifiedCard[],
  enrichedMap: Map<string, ScryfallCardData>,
): ClassifiedCard[] {
  return cards.map((c) => {
    const sc = enrichedMap.get(c.name.toLowerCase());
    if (!sc) return c;
    const updated = classifyCard(c.name, null, sc);
    if (c.explicitCmdr) {
      updated.explicitCmdr = true;
      updated.cmdr = true;
      updated.cat = 'creature';
    }
    return updated;
  });
}

function indexScryfallCards(list: ScryfallCardData[]): Map<string, ScryfallCardData> {
  const map = new Map<string, ScryfallCardData>();
  for (const sc of list) {
    if (!sc?.name) continue;
    map.set(sc.name.toLowerCase(), sc);
    if (sc.name.includes(' // ')) {
      map.set(sc.name.split(' // ')[0].toLowerCase(), sc);
    }
  }
  return map;
}

export async function tryEnrichWithScryfall(
  cards: ClassifiedCard[],
  options: EnrichOptions = {},
): Promise<EnrichResult> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (!fetchFn || cards.length === 0) {
    return { enrichedCount: 0, source: 'fallback', cards };
  }

  const timeoutMs = options.timeoutMs ?? 4000;

  // 1. Prefer server-cached API endpoint when provided (faster + shared SQLite cache!)
  if (options.apiEndpoint) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetchFn(options.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ names: cards.map((c) => c.name) }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as { cards?: ScryfallCardData[] };
        const map = indexScryfallCards(json.cards ?? []);
        if (map.size > 0) {
          return {
            enrichedCount: map.size,
            source: 'api',
            cards: applyScryfallMap(cards, map),
          };
        }
      }
    } catch {
      clearTimeout(timer);
      // Fall through to direct Scryfall lookup
    }
  }

  // 2. Fallback to direct Scryfall /cards/collection batched lookup
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const batches: ClassifiedCard[][] = [];
    for (let i = 0; i < cards.length; i += 70) batches.push(cards.slice(i, i + 70));
    const allFound: ScryfallCardData[] = [];
    for (const batch of batches) {
      const resp = await fetchFn('https://api.scryfall.com/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: batch.map((c) => ({ name: c.name })) }),
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`Scryfall status ${resp.status}`);
      const json = (await resp.json()) as { data?: ScryfallCardData[] };
      if (json.data) allFound.push(...json.data);
    }
    clearTimeout(timer);
    const map = indexScryfallCards(allFound);
    return {
      enrichedCount: map.size,
      source: map.size > 0 ? 'scryfall' : 'fallback',
      cards: applyScryfallMap(cards, map),
    };
  } catch {
    clearTimeout(timer);
    return { enrichedCount: 0, source: 'fallback', cards };
  }
}
