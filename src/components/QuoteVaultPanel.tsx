import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  History,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useScenario } from '../context/useScenario';
import type { QuoteRecord, TransportMode } from '../types';
import { formatCurrency } from '../utils/format';
import { appendAuditEntry } from '../utils/scenarioRecords';
import { isSafeHttpUrl, MAX_QUOTE_HISTORY } from '../utils/scenarioValidation';
import {
  daysUntilQuoteExpiry,
  effectiveQuoteBasePrice,
  getQuoteExpiryStatus,
  nextQuoteVersion,
} from '../utils/quoteHistory';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100';

export const QuoteVaultPanel: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, updateActiveScenario, settings, transportMode } = useScenario();

  const baseCurrency = settings.currency || 'MAD';
  const [supplier, setSupplier] = useState('');
  const [term, setTerm] = useState<'FOB' | 'CIF' | 'DDP'>('FOB');
  const [quoteMode, setQuoteMode] = useState<TransportMode>(transportMode);
  const [unitPrice, setUnitPrice] = useState('');
  const [quoteCurrency, setQuoteCurrency] = useState(baseCurrency);
  const [fxRateToBase, setFxRateToBase] = useState('1');
  const [fxSource, setFxSource] = useState('Manual spot');
  const [deliveryPoint, setDeliveryPoint] = useState('');
  const [includesDuty, setIncludesDuty] = useState(false);
  const [validUntil, setValidUntil] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [revisionSource, setRevisionSource] = useState<QuoteRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expiring_soon' | 'expired' | 'superseded'>('all');
  const [feedback, setFeedback] = useState('');

  const history = useMemo(() => activeScenario?.quoteHistory || [], [activeScenario]);
  const today = new Date().toISOString().slice(0, 10);

  const counts = useMemo(() => {
    const summary = { active: 0, expiring_soon: 0, expired: 0, superseded: 0, no_expiry: 0 };
    history.forEach(q => {
      summary[getQuoteExpiryStatus(q, today)] += 1;
    });
    return summary;
  }, [history, today]);

  const filteredQuotes = useMemo(() => {
    const list = [...history].sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
    if (statusFilter === 'all') return list;
    return list.filter(q => getQuoteExpiryStatus(q, today) === statusFilter);
  }, [history, statusFilter, today]);

  if (!activeScenario) return null;

  const startRevision = (quote: QuoteRecord) => {
    setRevisionSource(quote);
    setSupplier(quote.supplier);
    setTerm(quote.term);
    setQuoteMode(quote.transportMode || transportMode);
    setUnitPrice(String(quote.unitPrice));
    setQuoteCurrency(quote.currency || baseCurrency);
    setFxRateToBase(String(quote.fxRateToBase ?? 1));
    setFxSource(quote.fxSource || 'Manual spot');
    setDeliveryPoint(quote.deliveryPoint || '');
    setIncludesDuty(quote.includesDuty);
    setValidUntil(quote.validUntil || '');
    setSourceUrl(quote.sourceUrl || '');
    setNotes(quote.notes || '');
    setFeedback('');
  };

  const cancelRevision = () => {
    setRevisionSource(null);
    setSupplier('');
    setUnitPrice('');
    setDeliveryPoint('');
    setValidUntil('');
    setSourceUrl('');
    setNotes('');
  };

  const saveQuote = () => {
    if (history.length >= MAX_QUOTE_HISTORY) {
      setFeedback(t('quoteVault.maxQuotes', { max: MAX_QUOTE_HISTORY }));
      return;
    }
    const parsedPrice = Number(unitPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFeedback(t('quoteVault.invalidPrice'));
      return;
    }
    const parsedFx = Number(fxRateToBase);
    if (!Number.isFinite(parsedFx) || parsedFx <= 0) {
      setFeedback(t('quoteVault.invalidFx'));
      return;
    }
    if (sourceUrl.trim() && !isSafeHttpUrl(sourceUrl.trim())) {
      setFeedback(t('quoteVault.invalidUrl'));
      return;
    }

    const now = new Date().toISOString();
    const qCurrency = (quoteCurrency.trim() || baseCurrency).toUpperCase().slice(0, 8);
    const effectiveFx = qCurrency === baseCurrency ? 1 : parsedFx;
    const convertedPrice = Math.round(parsedPrice * effectiveFx * 10000) / 10000;
    const groupId = revisionSource?.quoteGroupId || revisionSource?.id || crypto.randomUUID();
    const version = revisionSource ? nextQuoteVersion(history, groupId) : 1;

    const newQuote: QuoteRecord = {
      id: crypto.randomUUID(),
      supplier: supplier.trim() || t('incoterms.unnamedSupplier'),
      term,
      unitPrice: parsedPrice,
      currency: qCurrency,
      deliveryPoint: deliveryPoint.trim(),
      includesDuty,
      validUntil,
      capturedAt: now,
      sourceUrl: sourceUrl.trim(),
      notes: notes.trim(),
      version,
      quoteGroupId: groupId,
      parentQuoteId: revisionSource?.id,
      status: 'active',
      transportMode: quoteMode,
      fxRateToBase: effectiveFx,
      fxBaseCurrency: baseCurrency,
      fxSnapshotAt: now,
      fxSource: fxSource.trim() || 'Manual spot',
      convertedUnitPrice: convertedPrice,
    };

    const updatedHistory = revisionSource
      ? history.map(q =>
          q.id === revisionSource.id || (q.quoteGroupId && q.quoteGroupId === groupId && q.status !== 'superseded')
            ? { ...q, status: 'superseded' as const }
            : q,
        )
      : history;

    updateActiveScenario({
      ...activeScenario,
      quoteHistory: [...updatedHistory, newQuote].slice(-MAX_QUOTE_HISTORY),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: now,
        action: revisionSource ? `Quote v${version} revision saved` : 'Quote captured with FX snapshot',
        detail: `${newQuote.supplier} (${newQuote.term}, ${quoteMode.toUpperCase()}): ${newQuote.unitPrice} ${newQuote.currency} @ ${effectiveFx} = ${convertedPrice} ${baseCurrency}`,
      }),
    });

    cancelRevision();
    setFeedback('');
  };

  const removeQuote = (quoteId: string) => {
    const target = history.find(q => q.id === quoteId);
    if (!target) return;
    updateActiveScenario({
      ...activeScenario,
      quoteHistory: history.filter(q => q.id !== quoteId),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'Quote removed',
        detail: `${target.supplier} v${target.version ?? 1}`,
      }),
    });
  };

  return (
    <section
      aria-label={t('quoteVault.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <History size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('quoteVault.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('quoteVault.subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            {t('quoteVault.activeCount', { count: counts.active + counts.no_expiry })}
          </span>
          {counts.expiring_soon > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              {t('quoteVault.expiringCount', { count: counts.expiring_soon })}
            </span>
          )}
          {counts.expired > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {t('quoteVault.expiredCount', { count: counts.expired })}
            </span>
          )}
        </div>
      </div>

      {revisionSource && (
        <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-2 text-xs text-indigo-800 dark:text-indigo-200">
          <span className="flex items-center gap-1.5 font-semibold">
            <GitBranch size={14} />
            {t('quoteVault.revisingNotice', {
              supplier: revisionSource.supplier,
              version: revisionSource.version ?? 1,
            })}
          </span>
          <button
            type="button"
            onClick={cancelRevision}
            className="text-xs font-bold underline cursor-pointer"
          >
            {t('quoteVault.cancelRevision')}
          </button>
        </div>
      )}

      {/* New Quote / Revision Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50/70 dark:bg-slate-950/40 p-4 rounded-xl border border-slate-200/70 dark:border-slate-800">
        <label className="text-[10px] font-semibold text-slate-500">
          {t('incoterms.supplier')}
          <input className={inputClass} value={supplier} onChange={e => setSupplier(e.target.value)} placeholder="e.g. Ningbo Export Co." />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.incoterm')}
          <select className={inputClass} value={term} onChange={e => setTerm(e.target.value as 'FOB' | 'CIF' | 'DDP')}>
            <option value="FOB">FOB</option>
            <option value="CIF">CIF</option>
            <option value="DDP">DDP</option>
          </select>
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.mode')}
          <select className={inputClass} value={quoteMode} onChange={e => setQuoteMode(e.target.value as TransportMode)}>
            <option value="water">Water (Sea)</option>
            <option value="air">Air Freight</option>
            <option value="land">Land (Road/Rail)</option>
          </select>
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.unitPrice')}
          <input className={inputClass} type="number" min="0" step="0.01" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="0.00" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.quoteCurrency')}
          <input className={inputClass} value={quoteCurrency} onChange={e => setQuoteCurrency(e.target.value.toUpperCase().slice(0, 8))} placeholder="USD" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.fxRate', { base: baseCurrency })}
          <input className={inputClass} type="number" min="0" step="0.0001" value={fxRateToBase} onChange={e => setFxRateToBase(e.target.value)} placeholder="1.0000" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.fxSource')}
          <input className={inputClass} value={fxSource} onChange={e => setFxSource(e.target.value)} placeholder="ECB / Bank Al-Maghrib" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('quoteVault.validUntil')}
          <input className={inputClass} type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('incoterms.deliveryPoint')}
          <input className={inputClass} value={deliveryPoint} onChange={e => setDeliveryPoint(e.target.value)} placeholder="Port / Airport / Terminal" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('incoterms.sourceUrl')}
          <input className={inputClass} type="url" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} placeholder="https://..." />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('incoterms.notes')}
          <input className={inputClass} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('incoterms.notes')} />
        </label>
        <div className="flex flex-col justify-end gap-1.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={includesDuty} onChange={e => setIncludesDuty(e.target.checked)} />
            {t('incoterms.includesDuty')}
          </label>
          <button
            type="button"
            onClick={saveQuote}
            className="flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 px-3 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
          >
            <Plus size={14} />
            {revisionSource ? t('quoteVault.saveRevision') : t('quoteVault.captureQuote')}
          </button>
        </div>
      </div>

      {feedback && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-semibold">
          {feedback}
        </p>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(['all', 'active', 'expiring_soon', 'expired', 'superseded'] as const).map(filterKey => (
            <button
              key={filterKey}
              type="button"
              onClick={() => setStatusFilter(filterKey)}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                statusFilter === filterKey
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t(`quoteVault.filter_${filterKey}`)}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">
          {t('quoteVault.showingCount', { count: filteredQuotes.length, total: history.length })}
        </span>
      </div>

      {/* Quote List */}
      {filteredQuotes.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {t('quoteVault.empty')}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {filteredQuotes.map(quote => {
            const status = getQuoteExpiryStatus(quote, today);
            const daysLeft = daysUntilQuoteExpiry(quote.validUntil, today);
            const basePrice = effectiveQuoteBasePrice(quote, baseCurrency);
            const parent = quote.parentQuoteId ? history.find(q => q.id === quote.parentQuoteId) : undefined;
            const parentBase = parent ? effectiveQuoteBasePrice(parent, baseCurrency) : null;
            const deltaPct = parentBase && parentBase > 0 ? ((basePrice - parentBase) / parentBase) * 100 : null;

            return (
              <li
                key={quote.id}
                className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  status === 'superseded'
                    ? 'bg-slate-50/50 dark:bg-slate-950/30 border-slate-200/60 dark:border-slate-800/60 opacity-75'
                    : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {quote.supplier}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold text-[10px]">
                      v{quote.version ?? 1}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-bold text-[10px]">
                      {quote.term}
                    </span>
                    {quote.transportMode && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[10px] uppercase">
                        {quote.transportMode}
                      </span>
                    )}
                    {status === 'expired' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-bold text-[10px]">
                        <AlertTriangle size={11} /> {t('quoteVault.statusExpired')}
                      </span>
                    )}
                    {status === 'expiring_soon' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                        <Clock size={11} /> {t('quoteVault.statusExpiringSoon', { days: daysLeft ?? 0 })}
                      </span>
                    )}
                    {status === 'active' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                        <CheckCircle2 size={11} /> {t('quoteVault.statusActive')}
                      </span>
                    )}
                    {status === 'superseded' && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-500 font-bold text-[10px]">
                        {t('quoteVault.statusSuperseded')}
                      </span>
                    )}
                  </div>

                  <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-bold tabular-nums">
                      {formatCurrency(quote.unitPrice, quote.currency)}/u
                    </span>
                    {quote.fxRateToBase && quote.currency !== baseCurrency && (
                      <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold tabular-nums">
                        → {formatCurrency(basePrice, baseCurrency)}/u (@ {quote.fxRateToBase} {quote.currency}/{baseCurrency}
                        {quote.fxSource ? ` · ${quote.fxSource}` : ''})
                      </span>
                    )}
                    {deltaPct !== null && (
                      <span className={`text-[11px] font-bold tabular-nums ${deltaPct > 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                        ({deltaPct > 0 ? '+' : ''}{deltaPct.toFixed(1)}% vs v{parent?.version ?? 1})
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500">
                    {quote.deliveryPoint || t('incoterms.noDeliveryPoint')} ·{' '}
                    {quote.includesDuty ? t('incoterms.dutyIncluded') : t('incoterms.dutyExcluded')} ·{' '}
                    {t('incoterms.captured', { date: new Date(quote.capturedAt).toLocaleDateString() })}
                    {quote.validUntil ? ` · ${t('incoterms.validUntil', { date: quote.validUntil })}` : ''}
                    {quote.fxSnapshotAt ? ` · FX ${new Date(quote.fxSnapshotAt).toLocaleDateString()}` : ''}
                  </div>

                  {quote.notes && <div className="text-[11px] text-slate-500">{quote.notes}</div>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {status !== 'superseded' && (
                    <button
                      type="button"
                      onClick={() => startRevision(quote)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-[11px] cursor-pointer"
                    >
                      <RefreshCw size={12} /> {t('quoteVault.newRevision')}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Delete quote from ${quote.supplier}`}
                    onClick={() => removeQuote(quote.id)}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
