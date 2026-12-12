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
