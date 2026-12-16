import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Clock,
  Download,
  FileText,
  FolderPlus,
  Import,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useScenario } from '../context/useScenario';
import type { DemurrageEvidenceItem, DemurrageEvidencePack } from '../types';
import { formatCurrency } from '../utils/format';
import { appendAuditEntry } from '../utils/scenarioRecords';
import { isSafeHttpUrl, MAX_DEMURRAGE_CASES } from '../utils/scenarioValidation';
import {
  computeDemurrageSummary,
  formatEvidencePackMarkdown,
  milestonesFromShipmentEvents,
} from '../utils/demurrageEvidence';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100';

export const DemurrageEvidencePanel: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, updateActiveScenario, transportMode, waterInputs, settings } = useScenario();

  const currency = settings.currency || 'MAD';
  const today = new Date().toISOString().slice(0, 10);

  const [shipmentRef, setShipmentRef] = useState('');
  const [equipmentRef, setEquipmentRef] = useState('');
  const [carrierOrTerminal, setCarrierOrTerminal] = useState('');
  const [disputeReason, setDisputeReason] = useState<DemurrageEvidencePack['disputeReason']>('port_congestion');
  const [freeDays, setFreeDays] = useState(() => (transportMode === 'water' ? String(waterInputs.freeDays) : transportMode === 'air' ? '2' : '1'));
  const [dailyRate, setDailyRate] = useState(() => (transportMode === 'water' ? String(waterInputs.dailyDemurrageRate) : transportMode === 'air' ? '85' : '120'));
  const [arrivalDate, setArrivalDate] = useState(() => (transportMode === 'water' ? waterInputs.arrivalDate : today));
  const [gateOutDate, setGateOutDate] = useState(() => (transportMode === 'water' ? waterInputs.gateOutDate : today));
  const [disputedAmount, setDisputedAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState('');

  // Per-case evidence item draft
  const [activeCaseId, setActiveCaseId] = useState<string>('');
  const [evDocType, setEvDocType] = useState<DemurrageEvidenceItem['docType']>('eir_gate_out');
  const [evRef, setEvRef] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [evNotes, setEvNotes] = useState('');

  const cases = useMemo(() => activeScenario?.demurrageCases || [], [activeScenario]);

  if (!activeScenario) return null;

  const createPack = () => {
    if (cases.length >= MAX_DEMURRAGE_CASES) {
      setFeedback(t('demurragePack.maxCases', { max: MAX_DEMURRAGE_CASES }));
      return;
    }
    if (!shipmentRef.trim()) {
      setFeedback(t('demurragePack.refRequired'));
      return;
    }
    const parsedFreeDays = Math.max(0, Math.round(Number(freeDays) || 0));
    const parsedDailyRate = Math.max(0, Number(dailyRate) || 0);
    const draftSummary = computeDemurrageSummary({
      arrivalDate,
      gateOutDate,
      freeDays: parsedFreeDays,
      dailyRate: parsedDailyRate,
      claimedAmount: 0,
      disputedAmount: Number(disputedAmount) || 0,
    });
    const now = new Date().toISOString();
    const milestones = milestonesFromShipmentEvents(activeScenario.shipmentEvents || [], shipmentRef.trim());

    const pack: DemurrageEvidencePack = {
      id: crypto.randomUUID(),
      transportMode,
      shipmentRef: shipmentRef.trim(),
      equipmentOrWaybillRef: equipmentRef.trim(),
      carrierOrTerminal: carrierOrTerminal.trim(),
      disputeReason,
      freeDays: parsedFreeDays,
      dailyRate: parsedDailyRate,
      arrivalDate,
      gateOutDate,
      claimedAmount: draftSummary.projectedCharge,
      disputedAmount: Math.max(0, Number(disputedAmount) || 0),
      status: 'draft',
      milestones,
      evidenceItems: [],
      notes: notes.trim(),
      createdAt: now,
      updatedAt: now,
    };

    updateActiveScenario({
      ...activeScenario,
      demurrageCases: [pack, ...cases].slice(0, MAX_DEMURRAGE_CASES),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: now,
        action: 'D&D evidence pack created',
        detail: `${pack.shipmentRef} (${transportMode.toUpperCase()}) · ${draftSummary.billableDays} billable days`,
      }),
    });

    setShipmentRef('');
    setEquipmentRef('');
    setCarrierOrTerminal('');
    setNotes('');
    setFeedback('');
    setActiveCaseId(pack.id);
  };

  const updateCase = (caseId: string, patch: Partial<DemurrageEvidencePack>) => {
    updateActiveScenario({
      ...activeScenario,
      demurrageCases: cases.map(c =>
        c.id === caseId ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c,
      ),
    });
  };

  const removeCase = (caseId: string) => {
    const target = cases.find(c => c.id === caseId);
    if (!target) return;
    updateActiveScenario({
      ...activeScenario,
      demurrageCases: cases.filter(c => c.id !== caseId),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'D&D evidence pack removed',
        detail: target.shipmentRef,
      }),
    });
  };

  const addEvidenceItem = (pack: DemurrageEvidencePack) => {
    if (!evRef.trim() && !evNotes.trim()) {
      setFeedback(t('demurragePack.evidenceRequired'));
      return;
    }
    if (evUrl.trim() && !isSafeHttpUrl(evUrl.trim())) {
      setFeedback(t('demurragePack.invalidUrl'));
      return;
    }
    const item: DemurrageEvidenceItem = {
      id: crypto.randomUUID(),
      docType: evDocType,
      reference: evRef.trim(),
      url: evUrl.trim() || undefined,
      notes: evNotes.trim(),
      addedAt: new Date().toISOString(),
    };
    updateCase(pack.id, { evidenceItems: [...pack.evidenceItems, item] });
    setEvRef('');
    setEvUrl('');
    setEvNotes('');
    setFeedback('');
  };

  const syncEventsToCase = (pack: DemurrageEvidencePack) => {
    const imported = milestonesFromShipmentEvents(activeScenario.shipmentEvents || [], pack.shipmentRef);
    const existingIds = new Set(pack.milestones.map(m => m.id));
    const merged = [...pack.milestones, ...imported.filter(m => !existingIds.has(m.id))];
    updateCase(pack.id, { milestones: merged });
  };

  const downloadPackMarkdown = (pack: DemurrageEvidencePack) => {
    const md = formatEvidencePackMarkdown(pack, activeScenario.name, currency);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dd-evidence-${(pack.shipmentRef || pack.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalClaimed = cases.reduce((acc, c) => {
    const s = computeDemurrageSummary(c);
    return acc + (c.claimedAmount > 0 ? c.claimedAmount : s.projectedCharge);
  }, 0);
  const totalDisputed = cases.reduce((acc, c) => acc + (c.disputedAmount || 0), 0);

  return (
    <section
      aria-label={t('demurragePack.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('demurragePack.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('demurragePack.subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold tabular-nums">
            {t('demurragePack.casesCount', { count: cases.length })}
          </span>
          {totalClaimed > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold tabular-nums">
              {t('demurragePack.claimedTotal', { amount: formatCurrency(totalClaimed, currency) })}
            </span>
          )}
          {totalDisputed > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
              {t('demurragePack.disputedTotal', { amount: formatCurrency(totalDisputed, currency) })}
            </span>
          )}
        </div>
      </div>

      {/* Create Evidence Pack Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50/70 dark:bg-slate-950/40 p-4 rounded-xl border border-slate-200/70 dark:border-slate-800">
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.shipmentRef')}
          <input className={inputClass} value={shipmentRef} onChange={e => setShipmentRef(e.target.value)} placeholder="e.g. B/L, AWB, or CMR #" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.equipmentRef')}
          <input className={inputClass} value={equipmentRef} onChange={e => setEquipmentRef(e.target.value)} placeholder="e.g. MSKU1234567 / Trailer" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.carrierTerminal')}
          <input className={inputClass} value={carrierOrTerminal} onChange={e => setCarrierOrTerminal(e.target.value)} placeholder="e.g. TangerMed / Terminal 2" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.disputeReason')}
          <select className={inputClass} value={disputeReason} onChange={e => setDisputeReason(e.target.value as DemurrageEvidencePack['disputeReason'])}>
            <option value="port_congestion">{t('demurragePack.reasons.port_congestion')}</option>
            <option value="customs_hold">{t('demurragePack.reasons.customs_hold')}</option>
            <option value="carrier_delay">{t('demurragePack.reasons.carrier_delay')}</option>
            <option value="gate_closure">{t('demurragePack.reasons.gate_closure')}</option>
            <option value="blank_sailing">{t('demurragePack.reasons.blank_sailing')}</option>
            <option value="force_majeure">{t('demurragePack.reasons.force_majeure')}</option>
            <option value="other">{t('demurragePack.reasons.other')}</option>
          </select>
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.arrivalDate')}
          <input className={inputClass} type="date" value={arrivalDate} onChange={e => setArrivalDate(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.gateOutDate')}
          <input className={inputClass} type="date" value={gateOutDate} onChange={e => setGateOutDate(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.freeDays')}
          <input className={inputClass} type="number" min="0" value={freeDays} onChange={e => setFreeDays(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.dailyRate', { currency })}
          <input className={inputClass} type="number" min="0" step="1" value={dailyRate} onChange={e => setDailyRate(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('demurragePack.disputedAmount', { currency })}
          <input className={inputClass} type="number" min="0" step="1" value={disputedAmount} onChange={e => setDisputedAmount(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500 sm:col-span-2">
          {t('demurragePack.notes')}
          <input className={inputClass} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('demurragePack.notesPlaceholder')} />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={createPack}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
          >
            <FolderPlus size={14} /> {t('demurragePack.createPack')}
          </button>
        </div>
      </div>

      {feedback && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-semibold">
          {feedback}
        </p>
      )}

      {/* Existing Evidence Packs */}
      {cases.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {t('demurragePack.empty')}
        </p>
      ) : (
        <div className="space-y-3">
          {cases.map(pack => {
            const summary = computeDemurrageSummary(pack);
            const isExpanded = activeCaseId === pack.id;

            return (
              <div
                key={pack.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {pack.shipmentRef}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold uppercase">
                        {pack.transportMode}
                      </span>
                      {pack.equipmentOrWaybillRef && (
                        <span className="text-xs text-slate-500 font-mono">{pack.equipmentOrWaybillRef}</span>
                      )}
                      <select
                        aria-label={`Status for ${pack.shipmentRef}`}
                        value={pack.status}
                        onChange={e => updateCase(pack.id, { status: e.target.value as DemurrageEvidencePack['status'] })}
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] font-bold"
                      >
                        <option value="draft">{t('demurragePack.status_draft')}</option>
                        <option value="submitted">{t('demurragePack.status_submitted')}</option>
                        <option value="recovered">{t('demurragePack.status_recovered')}</option>
                        <option value="closed">{t('demurragePack.status_closed')}</option>
                      </select>
                    </div>
                    <div className="text-xs text-slate-500">
                      {pack.carrierOrTerminal || t('demurragePack.noCarrier')} ·{' '}
                      {t(`demurragePack.reasons.${pack.disputeReason}`)} ·{' '}
                      <Clock size={11} className="inline" /> LFD: {summary.lastFreeDay || '—'} ·{' '}
                      {t('demurragePack.billableDaysSummary', {
                        billable: summary.billableDays,
                        elapsed: summary.elapsedDays,
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-end text-xs me-2">
                      <div className="text-[10px] text-slate-500">{t('demurragePack.netPayable')}</div>
                      <div className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(summary.netPayableAfterDispute, currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadPackMarkdown(pack)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Download size={12} /> {t('demurragePack.exportPack')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCaseId(isExpanded ? '' : pack.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
                    >
                      {isExpanded ? t('demurragePack.hideDetails') : t('demurragePack.manageEvidence')}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete pack ${pack.shipmentRef}`}
                      onClick={() => removeCase(pack.id)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    {/* Milestones */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          {t('demurragePack.milestonesTitle', { count: pack.milestones.length })}
                        </h4>
                        <button
                          type="button"
                          onClick={() => syncEventsToCase(pack)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                        >
                          <Import size={12} /> {t('demurragePack.syncDcsaEvents')}
                        </button>
                      </div>
                      {pack.milestones.length === 0 ? (
                        <p className="text-[11px] text-slate-500">{t('demurragePack.noMilestones')}</p>
                      ) : (
                        <ul className="space-y-1 max-h-36 overflow-auto text-[11px]">
                          {pack.milestones.map(m => (
                            <li key={m.id} className="flex justify-between gap-2 py-0.5 border-b border-slate-100 dark:border-slate-800/70">
                              <span>
                                <strong>{new Date(m.timestamp).toLocaleString()}</strong> · {m.label}
                                {m.location ? ` (${m.location})` : ''}
                              </span>
                              <span className="text-slate-400">{m.source}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Supporting Evidence Items */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <FileText size={13} />
                        {t('demurragePack.evidenceItemsTitle', { count: pack.evidenceItems.length })}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          aria-label="Evidence document type"
                          className={inputClass}
                          value={evDocType}
                          onChange={e => setEvDocType(e.target.value as DemurrageEvidenceItem['docType'])}
                        >
                          <option value="bl_awb_cmr">B/L / AWB / CMR</option>
                          <option value="eir_gate_out">Gate-Out EIR</option>
                          <option value="customs_release">Customs Release</option>
                          <option value="terminal_notice">Terminal Notice</option>
                          <option value="carrier_correspondence">Carrier Email / Notice</option>
                          <option value="other">Other</option>
                        </select>
                        <input
                          className={inputClass}
                          value={evRef}
                          onChange={e => setEvRef(e.target.value)}
                          placeholder={t('demurragePack.evidenceRefPlaceholder')}
                        />
                        <input
                          className={inputClass}
                          type="url"
                          value={evUrl}
                          onChange={e => setEvUrl(e.target.value)}
                          placeholder="https://... (optional)"
                        />
                        <div className="flex gap-1.5">
                          <input
                            className={inputClass}
                            value={evNotes}
                            onChange={e => setEvNotes(e.target.value)}
                            placeholder={t('demurragePack.evidenceNotePlaceholder')}
                          />
                          <button
                            type="button"
                            onClick={() => addEvidenceItem(pack)}
                            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold cursor-pointer"
                            title={t('demurragePack.addEvidence')}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                      {pack.evidenceItems.length > 0 && (
                        <ul className="space-y-1 text-xs">
                          {pack.evidenceItems.map(item => (
                            <li key={item.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                              <div>
                                <span className="font-bold uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 me-2">
                                  {item.docType.replace(/_/g, ' ')}
                                </span>
                                <span className="font-semibold">{item.reference || '—'}</span>
                                {item.notes && <span className="text-slate-500 ms-2">{item.notes}</span>}
                                {item.url && (
                                  <a href={item.url} target="_blank" rel="noreferrer" className="text-brand-600 underline ms-2">
                                    Link
                                  </a>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCase(pack.id, {
                                    evidenceItems: pack.evidenceItems.filter(ev => ev.id !== item.id),
                                  })
                                }
                                className="text-red-500 p-1 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
