import type { QuoteRecord } from '../types/index.ts';

export type QuoteExpiryStatus = 'active' | 'expiring_soon' | 'expired' | 'superseded' | 'no_expiry';

export function getQuoteExpiryStatus(
  quote: QuoteRecord,
  today = new Date().toISOString().slice(0, 10),
): QuoteExpiryStatus {
  if (quote.status === 'superseded') return 'superseded';
  if (!quote.validUntil) return 'no_expiry';
  if (quote.validUntil < today) return 'expired';
  const todayMs = Date.parse(today);
  const expiryMs = Date.parse(quote.validUntil);
  if (Number.isFinite(todayMs) && Number.isFinite(expiryMs)) {
    const daysLeft = Math.ceil((expiryMs - todayMs) / 86_400_000);
    if (daysLeft <= 7) return 'expiring_soon';
  }
  return 'active';
}

export function daysUntilQuoteExpiry(
  validUntil: string,
  today = new Date().toISOString().slice(0, 10),
): number | null {
  if (!validUntil) return null;
  const todayMs = Date.parse(today);
  const expiryMs = Date.parse(validUntil);
  if (!Number.isFinite(todayMs) || !Number.isFinite(expiryMs)) return null;
  return Math.ceil((expiryMs - todayMs) / 86_400_000);
}

export function effectiveQuoteBasePrice(quote: QuoteRecord, targetCurrency?: string): number {
  if (
    quote.convertedUnitPrice !== undefined &&
    Number.isFinite(quote.convertedUnitPrice) &&
    quote.convertedUnitPrice > 0 &&
    (!targetCurrency || !quote.fxBaseCurrency || quote.fxBaseCurrency === targetCurrency)
  ) {
    return quote.convertedUnitPrice;
  }
  if (
    quote.fxRateToBase !== undefined &&
    Number.isFinite(quote.fxRateToBase) &&
    quote.fxRateToBase > 0 &&
    (!targetCurrency || !quote.fxBaseCurrency || quote.fxBaseCurrency === targetCurrency)
  ) {
    return Math.round(quote.unitPrice * quote.fxRateToBase * 10000) / 10000;
  }
  return quote.unitPrice;
}

export function nextQuoteVersion(history: QuoteRecord[], quoteGroupId?: string): number {
  if (!quoteGroupId) return 1;
  const versions = history
    .filter(q => q.quoteGroupId === quoteGroupId)
    .map(q => q.version ?? 1);
  return versions.length > 0 ? Math.max(...versions) + 1 : 1;
}

export function latestValidQuote(
  history: QuoteRecord[],
  term: 'FOB' | 'CIF' | 'DDP',
  _currency: string,
  today: string,
): QuoteRecord | undefined {
  // Display-only currency: keep saved quotes visible when the display currency label changes,
  // excluding superseded revisions and expired quotes.
  return history
    .filter(
      quote =>
        quote.term === term &&
        quote.status !== 'superseded' &&
        (!quote.validUntil || quote.validUntil >= today),
    )
    .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))[0];
}
