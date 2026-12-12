import type { ScryfallCardData } from '@commanders-court/engine';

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
          'User-Agent': 'CommandersCourt/0.2 (+https://github.com/Khubilai/commanders-court)',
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
          'User-Agent': 'CommandersCourt/0.2 (+https://github.com/Khubilai/commanders-court)',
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

