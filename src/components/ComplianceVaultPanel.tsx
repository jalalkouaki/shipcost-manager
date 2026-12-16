import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  ListPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { useScenario } from '../context/useScenario';
import type { ComplianceDocument, TransportMode } from '../types';
import { appendAuditEntry } from '../utils/scenarioRecords';
import { isSafeHttpUrl, MAX_COMPLIANCE_DOCUMENTS } from '../utils/scenarioValidation';
import { evaluateComplianceReadiness, seedChecklistForMode } from '../utils/complianceChecklist';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100';

export const ComplianceVaultPanel: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, updateActiveScenario, transportMode } = useScenario();

  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState<ComplianceDocument['category']>('compliance' as never);
  const [docMode, setDocMode] = useState<TransportMode | 'all'>(transportMode);
  const [docRequired, setDocRequired] = useState(true);
  const [docRef, setDocRef] = useState('');
  const [docIssuer, setDocIssuer] = useState('');
  const [docExpiresAt, setDocExpiresAt] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [docChecksum, setDocChecksum] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | ComplianceDocument['status']>('all');
  const [feedback, setFeedback] = useState('');

  // Ensure default category matches ComplianceDocument['category']
  const safeCategory: ComplianceDocument['category'] = (
    ['transport', 'customs', 'origin', 'safety', 'commercial'].includes(docCategory) ? docCategory : 'customs'
  );

  const docs = useMemo(() => activeScenario?.complianceDocuments || [], [activeScenario]);
  const today = new Date().toISOString().slice(0, 10);

  const readiness = useMemo(
    () => evaluateComplianceReadiness(docs, transportMode, today),
    [docs, transportMode, today],
  );

  const visibleDocs = useMemo(() => {
    const modeFiltered = docs.filter(d => d.transportMode === 'all' || d.transportMode === transportMode);
    if (filterStatus === 'all') return modeFiltered;
    return modeFiltered.filter(d => {
      const effective = d.expiresAt && d.expiresAt < today && d.status !== 'missing' ? 'expired' : d.status;
      return effective === filterStatus;
    });
  }, [docs, transportMode, filterStatus, today]);

  if (!activeScenario) return null;

  const loadModeChecklist = () => {
    const seeded = seedChecklistForMode(transportMode, docs).slice(0, MAX_COMPLIANCE_DOCUMENTS);
    const addedCount = seeded.length - docs.length;
    if (addedCount === 0) {
      setFeedback(t('complianceVault.alreadySeeded'));
      return;
    }
    updateActiveScenario({
      ...activeScenario,
      complianceDocuments: seeded,
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'Compliance checklist seeded',
        detail: `Added ${addedCount} ${transportMode.toUpperCase()} compliance documents`,
      }),
    });
    setFeedback('');
  };

  const addDocument = () => {
    if (docs.length >= MAX_COMPLIANCE_DOCUMENTS) {
      setFeedback(t('complianceVault.maxDocs', { max: MAX_COMPLIANCE_DOCUMENTS }));
      return;
    }
    if (!docName.trim()) {
      setFeedback(t('complianceVault.nameRequired'));
      return;
    }
    if (docUrl.trim() && !isSafeHttpUrl(docUrl.trim())) {
      setFeedback(t('complianceVault.invalidUrl'));
      return;
    }
    const item: ComplianceDocument = {
      id: crypto.randomUUID(),
      name: docName.trim(),
      category: safeCategory,
      transportMode: docMode,
      required: docRequired,
      status: docRef.trim() || docUrl.trim() ? 'pending_review' : 'missing',
      referenceNumber: docRef.trim(),
      issuer: docIssuer.trim(),
      expiresAt: docExpiresAt || undefined,
      evidenceUrl: docUrl.trim() || undefined,
      fileChecksum: docChecksum.trim() || undefined,
      notes: docNotes.trim(),
    };
    updateActiveScenario({
      ...activeScenario,
      complianceDocuments: [item, ...docs].slice(0, MAX_COMPLIANCE_DOCUMENTS),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'Compliance document added',
        detail: `${item.name} (${item.transportMode.toUpperCase()})`,
      }),
    });
    setDocName('');
    setDocRef('');
    setDocIssuer('');
    setDocExpiresAt('');
    setDocUrl('');
    setDocChecksum('');
    setDocNotes('');
    setFeedback('');
  };

  const updateDoc = (docId: string, patch: Partial<ComplianceDocument>) => {
    if (patch.evidenceUrl && !isSafeHttpUrl(patch.evidenceUrl)) {
      setFeedback(t('complianceVault.invalidUrl'));
      return;
    }
    updateActiveScenario({
      ...activeScenario,
      complianceDocuments: docs.map(d => (d.id === docId ? { ...d, ...patch } : d)),
    });
    setFeedback('');
  };

  const removeDoc = (docId: string) => {
    const target = docs.find(d => d.id === docId);
    if (!target) return;
    updateActiveScenario({
      ...activeScenario,
      complianceDocuments: docs.filter(d => d.id !== docId),
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'Compliance document removed',
        detail: target.name,
      }),
    });
  };

  return (
    <section
      aria-label={t('complianceVault.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <ClipboardCheck size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('complianceVault.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('complianceVault.subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadModeChecklist}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <ListPlus size={14} /> {t('complianceVault.loadChecklist', { mode: transportMode.toUpperCase() })}
          </button>
        </div>
      </div>

      {/* Readiness Bar */}
      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            {readiness.readinessPct === 100 && readiness.requiredTotal > 0 ? (
              <CheckCircle2 size={15} className="text-emerald-500" />
            ) : (
              <AlertTriangle size={15} className="text-amber-500" />
            )}
            {t('complianceVault.readinessLabel', {
              pct: readiness.readinessPct,
              verified: readiness.requiredVerified,
              total: readiness.requiredTotal,
            })}
          </span>
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            {readiness.missingRequired > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                {t('complianceVault.missingRequiredCount', { count: readiness.missingRequired })}
              </span>
            )}
            {readiness.expiredCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300">
                {t('complianceVault.expiredCount', { count: readiness.expiredCount })}
              </span>
            )}
          </div>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              readiness.readinessPct === 100 ? 'bg-emerald-500' : readiness.readinessPct >= 50 ? 'bg-amber-500' : 'bg-red-500'
            }`}
            style={{ width: `${readiness.readinessPct}%` }}
          />
        </div>
      </div>

      {/* Add Custom Document */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50/50 dark:bg-slate-950/30 p-4 rounded-xl border border-slate-200/70 dark:border-slate-800">
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.docName')}
          <input className={inputClass} value={docName} onChange={e => setDocName(e.target.value)} placeholder="e.g. Phytosanitary Certificate" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.category')}
          <select className={inputClass} value={safeCategory} onChange={e => setDocCategory(e.target.value as ComplianceDocument['category'])}>
            <option value="transport">Transport</option>
            <option value="customs">Customs</option>
            <option value="origin">Origin / FTA</option>
            <option value="safety">Safety / DG / VGM</option>
            <option value="commercial">Commercial</option>
          </select>
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.modeScope')}
          <select className={inputClass} value={docMode} onChange={e => setDocMode(e.target.value as TransportMode | 'all')}>
            <option value="all">All Modes</option>
            <option value="water">Water (Sea)</option>
            <option value="air">Air Freight</option>
            <option value="land">Land (Road/Rail)</option>
          </select>
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.referenceNumber')}
          <input className={inputClass} value={docRef} onChange={e => setDocRef(e.target.value)} placeholder="Doc / Certificate #" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.issuer')}
          <input className={inputClass} value={docIssuer} onChange={e => setDocIssuer(e.target.value)} placeholder="Carrier / Chamber / Broker" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.expiresAt')}
          <input className={inputClass} type="date" value={docExpiresAt} onChange={e => setDocExpiresAt(e.target.value)} />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.evidenceUrl')}
          <input className={inputClass} type="url" value={docUrl} onChange={e => setDocUrl(e.target.value)} placeholder="https://..." />
        </label>
        <label className="text-[10px] font-semibold text-slate-500">
          {t('complianceVault.checksumOrFile')}
          <input className={inputClass} value={docChecksum} onChange={e => setDocChecksum(e.target.value)} placeholder="SHA-256 or filename" />
        </label>
        <label className="text-[10px] font-semibold text-slate-500 sm:col-span-2 lg:col-span-3">
          {t('complianceVault.notes')}
          <input className={inputClass} value={docNotes} onChange={e => setDocNotes(e.target.value)} placeholder={t('complianceVault.notesPlaceholder')} />
        </label>
        <div className="flex flex-col justify-end gap-1.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={docRequired} onChange={e => setDocRequired(e.target.checked)} />
            {t('complianceVault.mandatoryDoc')}
          </label>
          <button
            type="button"
            onClick={addDocument}
            className="flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus size={14} /> {t('complianceVault.addDocument')}
          </button>
        </div>
      </div>

      {feedback && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-semibold">
          {feedback}
        </p>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(['all', 'missing', 'pending_review', 'verified', 'expired'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                filterStatus === st
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t(`complianceVault.status_${st}`)}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">
          {t('complianceVault.showingDocs', { count: visibleDocs.length })}
        </span>
      </div>

      {/* Checklist Items */}
      {visibleDocs.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {t('complianceVault.empty')}
        </p>
      ) : (
        <ul className="space-y-2">
          {visibleDocs.map(doc => {
            const isExpired = Boolean(doc.expiresAt && doc.expiresAt < today && doc.status !== 'missing');
            const displayStatus = isExpired ? 'expired' : doc.status;

            return (
              <li
                key={doc.id}
                className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileCheck2 size={14} className={displayStatus === 'verified' ? 'text-emerald-500' : 'text-slate-400'} />
                    <span className="font-bold text-slate-900 dark:text-white">{doc.name}</span>
                    {doc.required && (
                      <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-[10px] font-bold">
                        {t('complianceVault.requiredBadge')}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-semibold uppercase">
                      {doc.category} · {doc.transportMode}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <input
                      aria-label={`Reference for ${doc.name}`}
                      className={inputClass}
                      value={doc.referenceNumber}
                      onChange={e => updateDoc(doc.id, { referenceNumber: e.target.value })}
                      placeholder={t('complianceVault.referenceNumber')}
                    />
                    <input
                      aria-label={`Evidence URL for ${doc.name}`}
                      className={inputClass}
                      type="url"
                      value={doc.evidenceUrl || ''}
                      onChange={e => updateDoc(doc.id, { evidenceUrl: e.target.value || undefined })}
                      placeholder="https://... (evidence link)"
                    />
                    <input
                      aria-label={`Expiry date for ${doc.name}`}
                      className={inputClass}
                      type="date"
                      value={doc.expiresAt || ''}
                      onChange={e => updateDoc(doc.id, { expiresAt: e.target.value || undefined })}
                    />
                  </div>
                  {doc.notes && <p className="text-[11px] text-slate-500">{doc.notes}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${doc.name}`}
                    value={doc.status}
                    onChange={e => updateDoc(doc.id, { status: e.target.value as ComplianceDocument['status'] })}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                      displayStatus === 'verified'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                        : displayStatus === 'expired'
                        ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/50 dark:border-red-800 dark:text-red-300'
                        : displayStatus === 'pending_review'
                        ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-300'
                        : 'bg-white border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <option value="missing">{t('complianceVault.status_missing')}</option>
                    <option value="pending_review">{t('complianceVault.status_pending_review')}</option>
                    <option value="verified">{t('complianceVault.status_verified')}</option>
                    <option value="expired">{t('complianceVault.status_expired')}</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${doc.name}`}
                    onClick={() => removeDoc(doc.id)}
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
