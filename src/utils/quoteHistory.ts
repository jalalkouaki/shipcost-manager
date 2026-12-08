import type { QuoteRecord } from '../types/index.ts';

export function latestValidQuote(
  history: QuoteRecord[],
  term: 'CIF' | 'DDP',
  _currency: string,
  today: string,
): QuoteRecord | undefined {
  // Display-only currency: keep saved quotes visible when the display currency label changes.
  return history
    .filter(quote => quote.term === term && (!quote.validUntil || quote.validUntil >= today))
    .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))[0];
}
