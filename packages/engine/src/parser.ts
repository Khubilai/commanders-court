import { classifyCard } from './classifier.js';
import type {
  CardLookupDescriptor,
  ClassifiedCard,
  EnrichOptions,
  EnrichResult,
  ScryfallCardData,
} from './types.js';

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

function cleanSetCode(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^[([ ]+|[)\]]+$/g, '').toLowerCase();
  return /^[a-z0-9]{2,6}$/.test(cleaned) ? cleaned : null;
}

function cleanCollectorNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '');
  return cleaned && /^[A-Za-z0-9★†-]+$/.test(cleaned) ? cleaned : null;
}

function cleanScryfallId(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[0-9a-f-]{32,40}$/.test(cleaned) ? cleaned : null;
}

export function parseDeckCSV(lines: string[]): ClassifiedCard[] {
  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase().trim());
  const nameIdx = headers.findIndex((h) => h === 'name' || h === 'card name' || h === 'card');
  const typeIdx = headers.findIndex((h) => h.includes('type'));
  const secIdx = headers.findIndex(
    (h) => h.includes('section') || h.includes('category') || h.includes('board'),
  );
  const setIdx = headers.findIndex(
    (h) =>
      h === 'set' ||
      h === 'edition' ||
      h === 'set code' ||
      h === 'edition code' ||
      h === 'set_code',
  );
  const collectorIdx = headers.findIndex(
    (h) =>
      h === 'collector number' ||
      h === 'collector_number' ||
      h === 'card number' ||
      h === 'number' ||
      h === 'cn',
  );
  const scryfallIdIdx = headers.findIndex(
    (h) => h === 'scryfall id' || h === 'scryfall_id' || h === 'scryfallid',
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
    const set = setIdx !== -1 ? cleanSetCode(cols[setIdx]) : null;
    const collectorNumber = collectorIdx !== -1 ? cleanCollectorNumber(cols[collectorIdx]) : null;
    const scryfallId = scryfallIdIdx !== -1 ? cleanScryfallId(cols[scryfallIdIdx]) : null;
    if (set) c.set = set;
    if (collectorNumber) c.collectorNumber = collectorNumber;
    if (scryfallId) c.scryfallId = scryfallId;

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

    // Strip foil/tag markers first, then extract optional (SET) and collector number before stripping
    const withoutTags = line
      .replace(/\s*\*[^*]+\*/g, '')
      .replace(/\s*\[[^\]]+\]/g, '')
      .replace(/\s+#.*$/, '')
      .trim();

    let parsedSet: string | null = null;
    let parsedCollector: string | null = null;
    const printMatch = withoutTags.match(/\s*\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★†-]+))?.*$/);
    if (printMatch) {
      parsedSet = cleanSetCode(printMatch[1]);
      parsedCollector = cleanCollectorNumber(printMatch[2]);
    }

    line = withoutTags
      .replace(/\s*\([A-Za-z0-9]{2,6}\)\s*[A-Za-z0-9★†-]*.*$/, '')
      .trim();

    if (line.includes(' // ')) line = line.split(' // ')[0].trim();
    if (!line || line.length < 2) continue;

    const lower = line.toLowerCase();
    if (BASIC_LANDS.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);

    const classified = classifyCard(line, currentSection);
    if (parsedSet) classified.set = parsedSet;
    if (parsedCollector) classified.collectorNumber = parsedCollector;
    if (isCmdrTag) {
      classified.cat = 'creature';
      classified.cmdr = true;
      classified.explicitCmdr = true;
    }
    cards.push(classified);
  }

  return cards;
}

function indexScryfallCards(list: ScryfallCardData[]): {
  byId: Map<string, ScryfallCardData>;
  byPrinting: Map<string, ScryfallCardData>;
  byNameSet: Map<string, ScryfallCardData>;
  byName: Map<string, ScryfallCardData>;
} {
  const byId = new Map<string, ScryfallCardData>();
  const byPrinting = new Map<string, ScryfallCardData>();
  const byNameSet = new Map<string, ScryfallCardData>();
  const byName = new Map<string, ScryfallCardData>();

  for (const sc of list) {
    if (!sc?.name) continue;
    const lowerName = sc.name.toLowerCase();
    const frontName = sc.name.includes(' // ') ? sc.name.split(' // ')[0].toLowerCase() : null;
    const set = sc.set?.toLowerCase() ?? null;
    const cn = sc.collector_number?.toLowerCase() ?? null;

    if (sc.id) byId.set(sc.id.toLowerCase(), sc);
    if (set && cn) byPrinting.set(`${set}:${cn}`, sc);
    if (set) {
      byNameSet.set(`${lowerName}|${set}`, sc);
      if (frontName) byNameSet.set(`${frontName}|${set}`, sc);
    }
    if (!byName.has(lowerName)) byName.set(lowerName, sc);
    if (frontName && !byName.has(frontName)) byName.set(frontName, sc);
  }
  return { byId, byPrinting, byNameSet, byName };
}

function applyScryfallIndex(
  cards: ClassifiedCard[],
  idx: ReturnType<typeof indexScryfallCards>,
): ClassifiedCard[] {
  return cards.map((c) => {
    const lower = c.name.toLowerCase();
    const set = c.set?.toLowerCase() ?? null;
    const cn = c.collectorNumber?.toLowerCase() ?? null;
    const sc =
      (c.scryfallId ? idx.byId.get(c.scryfallId.toLowerCase()) : undefined) ??
      (set && cn ? idx.byPrinting.get(`${set}:${cn}`) : undefined) ??
      (set ? idx.byNameSet.get(`${lower}|${set}`) : undefined) ??
      idx.byName.get(lower);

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

function toScryfallIdentifier(c: CardLookupDescriptor): Record<string, string> {
  if (c.scryfallId) return { id: c.scryfallId };
  if (c.set && c.collectorNumber) {
    return { set: c.set.toLowerCase(), collector_number: c.collectorNumber };
  }
  if (c.set) return { name: c.name, set: c.set.toLowerCase() };
  return { name: c.name };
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
  const descriptors: CardLookupDescriptor[] = cards.map((c) => ({
    name: c.name,
    set: c.set ?? null,
    collectorNumber: c.collectorNumber ?? null,
    scryfallId: c.scryfallId ?? null,
  }));

  // 1. Prefer server-cached API endpoint when provided (faster + shared SQLite cache!)
  if (options.apiEndpoint) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetchFn(options.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          names: cards.map((c) => c.name),
          cards: descriptors,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as { cards?: ScryfallCardData[] };
        const idx = indexScryfallCards(json.cards ?? []);
        const enrichedCount = idx.byName.size;
        if (enrichedCount > 0) {
          return {
            enrichedCount,
            source: 'api',
            cards: applyScryfallIndex(cards, idx),
          };
        }
      }
    } catch {
      clearTimeout(timer);
      // Fall through to direct Scryfall lookup
    }
  }

  // 2. Fallback to direct Scryfall /cards/collection batched lookup (printing-aware with name fallback!)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const batches: CardLookupDescriptor[][] = [];
    for (let i = 0; i < descriptors.length; i += 70) {
      batches.push(descriptors.slice(i, i + 70));
    }
    const allFound: ScryfallCardData[] = [];
    for (const batch of batches) {
      const resp = await fetchFn('https://api.scryfall.com/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: batch.map(toScryfallIdentifier) }),
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`Scryfall status ${resp.status}`);
      const json = (await resp.json()) as { data?: ScryfallCardData[] };
      if (json.data) allFound.push(...json.data);
    }

    // Graceful fallback: any card whose exact set/collectorNumber wasn't found gets retried by { name }
    const initialIdx = indexScryfallCards(allFound);
    const missingByName = descriptors.filter(
      (d) =>
        (d.set || d.collectorNumber || d.scryfallId) &&
        !initialIdx.byName.has(d.name.toLowerCase()),
    );
    if (missingByName.length > 0) {
      for (let i = 0; i < missingByName.length; i += 70) {
        const slice = missingByName.slice(i, i + 70);
        const resp = await fetchFn('https://api.scryfall.com/cards/collection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifiers: slice.map((d) => ({ name: d.name })) }),
          signal: controller.signal,
        });
        if (resp.ok) {
          const json = (await resp.json()) as { data?: ScryfallCardData[] };
          if (json.data) allFound.push(...json.data);
        }
      }
    }

    clearTimeout(timer);
    const idx = indexScryfallCards(allFound);
    const enrichedCount = idx.byName.size;
    return {
      enrichedCount,
      source: enrichedCount > 0 ? 'scryfall' : 'fallback',
      cards: applyScryfallIndex(cards, idx),
    };
  } catch {
    clearTimeout(timer);
    return { enrichedCount: 0, source: 'fallback', cards };
  }
}
