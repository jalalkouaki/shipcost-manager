import React, { useState } from 'react';
import { useScenario } from '../context/ScenarioContext';
import { Landmark, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { formatCurrency } from '../utils/format';
import { appendAuditEntry } from '../utils/scenarioRecords';
import { isSafeHttpUrl, MAX_QUOTE_HISTORY } from '../utils/scenarioValidation';
import { latestValidQuote } from '../utils/quoteHistory';

export const IncotermsComparison: React.FC = () => {
  const { activeScenario, results, isAnalysisFresh, settings, updateActiveScenario } = useScenario();
  const [cifSupplierQuote, setCifSupplierQuote] = useState<number>(0);
  const [ddpSupplierQuote, setDdpSupplierQuote] = useState<number>(0);
  const [quoteTerm, setQuoteTerm] = useState<'FOB' | 'CIF' | 'DDP'>('CIF');
  const [supplier, setSupplier] = useState('');
  const [deliveryPoint, setDeliveryPoint] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [includesDuty, setIncludesDuty] = useState(false);
  const [validUntil, setValidUntil] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteFeedback, setQuoteFeedback] = useState('');

  if (!activeScenario || !isAnalysisFresh || Object.keys(results).length === 0) return null;

  const currency = settings.currency || 'MAD';
  const history = activeScenario.quoteHistory || [];
  const today = new Date().toISOString().slice(0, 10);
  const latestQuote = (term: 'CIF' | 'DDP') => latestValidQuote(history, term, currency, today);
  const bestProfile = activeScenario.profiles.reduce((best: any, p: any) => {
    const res = results[p.id];
    if (!res) return best;
    if (!best || res.minTotalCost < results[best.id]?.minTotalCost) return p;
    return best;
  }, null);

  const bestRes = bestProfile ? results[bestProfile.id] : null;
  const scenarioProduct = activeScenario.product;
  const fobLandedUnitCost = bestRes?.effectiveLandedCost || 0;
  const annualDemand = activeScenario.product.annualDemand;

  // Initialize defaults if unset
  const freightPerUnit = annualDemand > 0 ? (bestRes?.shippingCost || 0) / annualDemand : 0;
  const effectiveCif = cifSupplierQuote > 0 ? cifSupplierQuote : latestQuote('CIF')?.unitPrice ?? Math.round((fobLandedUnitCost + freightPerUnit) * 1.08 * 100) / 100;
  const effectiveDdp = ddpSupplierQuote > 0 ? ddpSupplierQuote : latestQuote('DDP')?.unitPrice ?? Math.round((fobLandedUnitCost + freightPerUnit) * 1.15 * 100) / 100;

  const cifAnnualTotal = quoteAnnualCost(effectiveCif, latestQuote('CIF')?.includesDuty ?? false);
  const ddpAnnualTotal = quoteAnnualCost(effectiveDdp, latestQuote('DDP')?.includesDuty ?? true);
  const fobAnnualTotal = bestRes?.minTotalCost || fobLandedUnitCost * annualDemand;

  function quoteAnnualCost(unitPrice: number, dutyIncluded: boolean) {
    const effectivePrice = unitPrice * (dutyIncluded ? 1 : 1 + (scenarioProduct.dutyRate || 0) / 100);
    const q = bestRes?.optimalQ || 0;
    return effectivePrice * annualDemand + (q / 2 + scenarioProduct.safetyStock) * effectivePrice * scenarioProduct.holdingRate / 100;
  }

  const saveQuote = () => {
    if (history.length >= MAX_QUOTE_HISTORY) {
      setQuoteFeedback(`This scenario already has the maximum of ${MAX_QUOTE_HISTORY} quotes.`);
      return;
    }
    const price = quoteTerm === 'CIF' ? effectiveCif : quoteTerm === 'DDP' ? effectiveDdp : fobLandedUnitCost;
    if (!Number.isFinite(price) || price <= 0) {
      setQuoteFeedback('Enter a positive quote before saving.');
      return;
    }
    if (sourceUrl.trim() && !isSafeHttpUrl(sourceUrl.trim())) {
      setQuoteFeedback('Quote source must be a safe HTTP or HTTPS URL.');
      return;
    }
    const item = {
      id: crypto.randomUUID(), supplier: supplier.trim() || 'Unnamed supplier', term: quoteTerm,
      unitPrice: price, currency, deliveryPoint: deliveryPoint.trim(), includesDuty,
      validUntil, capturedAt: new Date().toISOString(), sourceUrl: sourceUrl.trim(), notes: quoteNotes.trim(),
    };
    updateActiveScenario({
      ...activeScenario,
      quoteHistory: [...history, item].slice(-500),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(), at: item.capturedAt, action: 'Supplier quote captured',
        detail: `${item.supplier} ${item.term} quote: ${item.unitPrice} ${item.currency}/unit`,
      }),
    });
    setSupplier(''); setSourceUrl(''); setQuoteNotes('');
    setQuoteFeedback('');
  };

  const removeQuote = (quoteId: string) => {
    const quote = history.find(item => item.id === quoteId);
    if (!quote) return;
    updateActiveScenario({
      ...activeScenario,
      quoteHistory: history.filter(item => item.id !== quoteId),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(), at: new Date().toISOString(), action: 'Quote removed',
        detail: `${quote.supplier} ${quote.term}`,
      }),
    });
  };

  const cifSavings = cifAnnualTotal - fobAnnualTotal;
  const ddpSavings = ddpAnnualTotal - fobAnnualTotal;

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm transition-colors mt-8">
      <div className="flex items-center gap-2 mb-2">
        <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
          <Landmark size={18} />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Incoterms Strategic Decision Matrix (FOB vs. CIF vs. DDP)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compare buyer-managed forwarder contracts against supplier all-inclusive freight quotes
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
        {/* FOB (Buyer Controlled - Optimal Mode) */}
        <div className="p-5 rounded-2xl border border-brand-500/80 dark:border-brand-500/60 bg-brand-50/20 dark:bg-brand-950/20 ring-1 ring-brand-500/30 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-brand-600 text-white uppercase tracking-wider">
                FOB &bull; BUYER CONTROLLED
              </span>
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                Self-Managed
              </span>
            </div>
            <h4 className="font-extrabold text-base text-slate-900 dark:text-slate-100 mb-1">
              FOB via {bestProfile?.name}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Buyer arranges freight with forwarder. Full schedule and demurrage visibility.
            </p>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Effective Landed Cost:</span>
                <span className="font-extrabold text-base text-brand-600 dark:text-brand-400 tabular-nums">
                  {formatCurrency(fobLandedUnitCost, currency)} / unit
                </span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-brand-100 dark:border-brand-900/40">
                <span className="text-slate-500 font-medium">Total Landed Spend:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(fobAnnualTotal, currency)} / yr
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-brand-100 dark:border-brand-900/40 flex items-center gap-1.5 text-xs text-brand-700 dark:text-brand-300 font-bold">
            <CheckCircle2 size={14} className="text-brand-500" />
            Optimal logistics control & lowest cost
          </div>
        </div>

        {/* CIF (Supplier Arranged Ocean Freight) */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                CIF &bull; PORT OF ENTRY
              </span>
            </div>
            <h4 className="font-extrabold text-base text-slate-900 dark:text-slate-100 mb-1">
              Supplier CIF Quote
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Supplier arranges ocean voyage and insurance to your destination port.
            </p>

            <div className="mb-3">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Supplier CIF Quote / Unit ({currency}):
              </label>
              <input
                type="number"
                step="0.05"
                value={cifSupplierQuote || effectiveCif}
                onChange={(e) => setCifSupplierQuote(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Total Landed Spend:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(cifAnnualTotal, currency)} / yr
                </span>
              </div>
              <div className="flex justify-between items-center text-red-500 font-semibold">
                <span>Supplier Markup vs FOB:</span>
                <span className="tabular-nums">
                  +{formatCurrency(Math.max(0, cifSavings), currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/80 text-[11px] text-slate-500">
            {cifSavings > 0
              ? `Switching to FOB saves ${formatCurrency(cifSavings, currency)}/year`
              : 'CIF quote is competitive with FOB'}
          </div>
        </div>

        {/* DDP (Delivered Duty Paid - Full Supplier Turnkey) */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                DDP &bull; DOOR-TO-DOOR
              </span>
            </div>
            <h4 className="font-extrabold text-base text-slate-900 dark:text-slate-100 mb-1">
              Supplier DDP Quote
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Turnkey supplier delivery: all tariffs, customs, and domestic drayage paid.
            </p>

            <div className="mb-3">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Supplier DDP Quote / Unit ({currency}):
              </label>
              <input
                type="number"
                step="0.05"
                value={ddpSupplierQuote || effectiveDdp}
                onChange={(e) => setDdpSupplierQuote(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold tabular-nums"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Total Landed Spend:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(ddpAnnualTotal, currency)} / yr
                </span>
              </div>
              <div className="flex justify-between items-center text-red-500 font-semibold">
                <span>Supplier Convenience Markup:</span>
                <span className="tabular-nums">
                  +{formatCurrency(Math.max(0, ddpSavings), currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/80 text-[11px] text-slate-500">
            {ddpSavings > 0
              ? `Managing your own freight saves ${formatCurrency(ddpSavings, currency)}/year`
              : 'DDP quote is cost-effective'}
          </div>
        </div>
      </div>

      <details className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4">
        <summary className="cursor-pointer text-xs font-bold">Quote history and evidence ({history.length})</summary>
        <p className="mt-2 text-xs text-slate-500">Save each supplier quote with its delivery point, duty basis, expiry, and source for an auditable comparison.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-3">
          <select value={quoteTerm} onChange={e => setQuoteTerm(e.target.value as typeof quoteTerm)} className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700"><option value="FOB">FOB</option><option value="CIF">CIF</option><option value="DDP">DDP</option></select>
          <input aria-label="Supplier" value={supplier} onChange={e => setSupplier(e.target.value)} placeholder="Supplier" className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
          <input aria-label="Delivery point" value={deliveryPoint} onChange={e => setDeliveryPoint(e.target.value)} placeholder="Named delivery point" className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
          <input aria-label="Quote source URL" type="url" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} placeholder="Source URL" className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
          <input aria-label="Quote expiry" type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={includesDuty} onChange={e => setIncludesDuty(e.target.checked)} /> Quote includes import duty</label>
          <input aria-label="Quote notes" value={quoteNotes} onChange={e => setQuoteNotes(e.target.value)} placeholder="Notes" className="rounded-lg border px-2 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
          <button onClick={saveQuote} className="flex items-center justify-center gap-1 rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white"><Plus size={14} /> Save current quote</button>
        </div>
        {quoteFeedback && <p className="mt-2 text-xs text-red-600" role="alert">{quoteFeedback}</p>}
        <ul className="mt-3 space-y-2">{history.map(quote => <li key={quote.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950 p-3 text-xs"><div><strong>{quote.supplier} · {quote.term}</strong><div className="text-slate-500">{formatCurrency(quote.unitPrice, quote.currency)} / unit · {quote.deliveryPoint || 'No delivery point'} · Duty {quote.includesDuty ? 'included' : 'excluded'} · Captured {new Date(quote.capturedAt).toLocaleDateString()}{quote.validUntil ? ` · Valid until ${quote.validUntil}` : ''}</div>{quote.sourceUrl && <a className="text-brand-600 underline" target="_blank" rel="noreferrer" href={quote.sourceUrl}>Source</a>}{quote.notes && <div className="text-slate-500">{quote.notes}</div>}</div><button aria-label={`Delete quote from ${quote.supplier}`} onClick={() => removeQuote(quote.id)} className="text-red-500"><Trash2 size={14} /></button></li>)}</ul>
      </details>
    </div>
  );
};
