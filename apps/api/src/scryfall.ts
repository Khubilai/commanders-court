import type {
  CardLookupDescriptor,
  CardPrinting,
  ScryfallCardData,
} from '@commanders-court/engine';

const USER_AGENT = 'CommandersCourt/0.3 (+https://github.com/Khubilai/commanders-court)';

function toScryfallIdentifier(d: CardLookupDescriptor): Record<string, string> {
  if (d.scryfallId) return { id: d.scryfallId };
  if (d.set && d.collectorNumber) {
    return { set: d.set.toLowerCase(), collector_number: d.collectorNumber };
  }
  if (d.set) return { name: d.name, set: d.set.toLowerCase() };
  return { name: d.name };
}

export async function fetchScryfallCollectionDescriptors(
  descriptors: CardLookupDescriptor[],
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ScryfallCardData[]> {
  if (descriptors.length === 0) return [];

  const batches: CardLookupDescriptor[][] = [];
  for (let i = 0; i < descriptors.length; i += 70) {
    batches.push(descriptors.slice(i, i + 70));
  }

  const collected: ScryfallCardData[] = [];
  for (const batch of batches) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetchImpl('https://api.scryfall.com/cards/collection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({
          identifiers: batch.map(toScryfallIdentifier),
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const json = (await resp.json()) as { data?: ScryfallCardData[] };
      if (json.data) collected.push(...json.data);
    } catch {
      clearTimeout(timer);
      // Gracefully degrade when Scryfall is offline or slow
    }
  }

  // Fallback by name if a specific set/collectorNumber/id was not found
  const foundNames = new Set<string>();
  for (const c of collected) {
    if (!c?.name) continue;
    foundNames.add(c.name.toLowerCase());
    if (c.name.includes(' // ')) {
      foundNames.add(c.name.split(' // ')[0].trim().toLowerCase());
    }
  }
  const missingPrintings = descriptors.filter(
    (d) => (d.set || d.collectorNumber || d.scryfallId) && !foundNames.has(d.name.toLowerCase()),
  );
  if (missingPrintings.length > 0) {
    const fallbackCards = await fetchScryfallCollection(
      missingPrintings.map((d) => d.name),
      fetchImpl,
    );
    collected.push(...fallbackCards);
  }

  return collected;
}

export async function fetchScryfallCollection(
  names: string[],
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ScryfallCardData[]> {
  if (names.length === 0) return [];

  const uniqueNames = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  const batches: string[][] = [];
  for (let i = 0; i < uniqueNames.length; i += 70) {
    batches.push(uniqueNames.slice(i, i + 70));
  }

  const collected: ScryfallCardData[] = [];
  for (const batch of batches) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetchImpl('https://api.scryfall.com/cards/collection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({
          identifiers: batch.map((name) => ({ name })),
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const json = (await resp.json()) as { data?: ScryfallCardData[] };
      if (json.data) collected.push(...json.data);
    } catch {
      clearTimeout(timer);
      // Gracefully degrade when Scryfall is offline or slow
    }
  }
  return collected;
}

export async function fetchScryfallCardPrintings(
  cardName: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<CardPrinting[]> {
  const cleanName = cardName.trim();
  if (!cleanName) return [];

  const query = `!"${cleanName.replace(/"/g, '')}"`;
  const url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&unique=prints&order=released&dir=desc`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const json = (await resp.json()) as { data?: ScryfallCardData[] };
    const rows = json.data ?? [];

    const printings: CardPrinting[] = [];
    for (const sc of rows) {
      const artUrl = resolveScryfallImageUrl(sc, 'art_crop');
      const imageUrl = resolveScryfallImageUrl(sc, 'normal');
      if (!artUrl && !imageUrl) continue;
      printings.push({
        scryfallId: sc.id ?? `${sc.set ?? 'unk'}-${sc.collector_number ?? printings.length}`,
        name: sc.name || cleanName,
        set: (sc.set || '???').toLowerCase(),
        setName: sc.set_name || (sc.set ? sc.set.toUpperCase() : 'Unknown Set'),
        collectorNumber: sc.collector_number || '?',
        releasedAt: sc.released_at ?? null,
        artist: sc.artist ?? null,
        artUrl,
        imageUrl,
      });
      if (printings.length >= 60) break;
    }
    return printings;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export function resolveScryfallImageUrl(
  card: ScryfallCardData | null | undefined,
  version: 'art_crop' | 'normal',
): string | null {
  if (!card) return null;
  if (version === 'art_crop') {
    return card.image_uris?.art_crop || card.card_faces?.[0]?.image_uris?.art_crop || null;
  }
  return card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal || null;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export async function fetchScryfallCardImage(
  name: string,
  version: 'art_crop' | 'normal',
  cachedCard?: ScryfallCardData | null,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<{ contentType: string; data: Uint8Array } | null> {
  const cleanName = name.trim();
  if (!cleanName) return null;

  const directUrl = resolveScryfallImageUrl(cachedCard, version);
  const fallbackUrl = `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cleanName)}&format=image&version=${version}`;
  const urls = directUrl ? [directUrl, fallbackUrl] : [fallbackUrl];

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8',
          'User-Agent': USER_AGENT,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;

      const contentType = (resp.headers?.get?.('content-type') || 'image/jpeg').split(';')[0].trim();
      if (!contentType.startsWith('image/')) continue;

      const buf = new Uint8Array(await resp.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) continue;

      return { contentType, data: buf };
    } catch {
      clearTimeout(timer);
      // Try next candidate URL or degrade gracefully
    }
  }

  return null;
}
