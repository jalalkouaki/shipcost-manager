import type { QuoteRecord } from '../types/index.ts';

export function latestValidQuote(
  history: QuoteRecord[],
  term: 'CIF' | 'DDP',
  currency: string,
  today: string,
): QuoteRecord | undefined {
  return history
    .filter(quote => quote.term === term && quote.currency === currency && (!quote.validUntil || quote.validUntil >= today))
    .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))[0];
}
