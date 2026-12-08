export const MAX_SCOPE_MATCHES = 12;
export const MAX_SCOPE_PHRASES = 8;
export const MAX_LINE_QUANTITY = 1_000_000;

export interface QuoteScopeCatalogItem {
  serviceId: string;
  unit: string;
}

export interface QuoteScopeService {
  serviceId: string;
  /** Null when the scope did not state a quantity in this service's unit. */
  quantity: number | null;
}

/**
 * Keeps only catalog services the model was allowed to choose.
 * Unknown ids, duplicates, and services already on the quote are dropped.
 */
export function acceptQuoteScope(input: {
  matches: readonly { serviceId: string; quantity: number }[];
  unmatched: readonly string[];
  catalog: readonly QuoteScopeCatalogItem[];
  excludeServiceIds: readonly string[];
}): { services: QuoteScopeService[]; unmatched: string[] } {
  const catalog = new Map(input.catalog.map((item) => [item.serviceId, item]));
  const excluded = new Set(input.excludeServiceIds);
  const seen = new Set<string>();
  const services: QuoteScopeService[] = [];

  for (const match of input.matches) {
    if (services.length >= MAX_SCOPE_MATCHES) break;
    const item = catalog.get(match.serviceId);
    if (!item || excluded.has(match.serviceId) || seen.has(match.serviceId)) continue;
    seen.add(match.serviceId);
    services.push({
      serviceId: match.serviceId,
      quantity: lineQuantity(item.unit, match.quantity),
    });
  }

  const phrases: string[] = [];
  const phraseKeys = new Set<string>();
  for (const raw of input.unmatched) {
    if (phrases.length >= MAX_SCOPE_PHRASES) break;
    const phrase = raw.trim().replace(/\s+/g, ' ').slice(0, 160);
    if (!phrase) continue;
    const key = phrase.toLowerCase();
    if (phraseKeys.has(key)) continue;
    phraseKeys.add(key);
    phrases.push(phrase);
  }

  return { services, unmatched: phrases };
}

function lineQuantity(unit: string, quantity: number): number | null {
  const value = unit.trim().toUpperCase();
  if (value === 'LS' || value === 'JOB') return null;
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_LINE_QUANTITY) return null;
  return Number(quantity.toFixed(4));
}
