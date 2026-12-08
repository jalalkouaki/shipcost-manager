import React, { useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { useScenario } from '../context/ScenarioContext';
import { ASSUMPTION_FIELDS, type AssumptionField } from '../types';
import { appendAuditEntry } from '../utils/scenarioRecords';
import { isSafeHttpUrl, MAX_ASSUMPTION_SOURCES } from '../utils/scenarioValidation';

const MAX_TITLE_LENGTH = 120;
const MAX_NOTES_LENGTH = 1_000;
const MAX_URL_LENGTH = 2_048;

export const ScenarioSourcesPanel: React.FC = () => {
  const { activeScenario, updateActiveScenario } = useScenario();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [assumption, setAssumption] = useState<AssumptionField>('General');
  const [feedback, setFeedback] = useState('');

  if (!activeScenario) return null;
  const sources = activeScenario.sources || [];
  const canAdd = Boolean(title.trim() && url.trim()) && sources.length < MAX_ASSUMPTION_SOURCES;

  const addSource = () => {
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    const cleanNotes = notes.trim();
    if (!cleanTitle || !cleanUrl) return;
    if (sources.length >= MAX_ASSUMPTION_SOURCES) {
      setFeedback(`This scenario already has the maximum of ${MAX_ASSUMPTION_SOURCES} sources.`);
      return;
    }
    if (cleanTitle.length > MAX_TITLE_LENGTH || cleanUrl.length > MAX_URL_LENGTH || cleanNotes.length > MAX_NOTES_LENGTH) {
      setFeedback('Keep the title under 120 characters, the URL under 2,048, and the notes under 1,000.');
      return;
    }
    if (!isSafeHttpUrl(cleanUrl)) {
      setFeedback('Enter an HTTP or HTTPS URL without embedded login details.');
      return;
    }

    const addedAt = new Date().toISOString();
    const source = { id: crypto.randomUUID(), title: cleanTitle, url: cleanUrl, notes: cleanNotes, addedAt, assumption };
    const auditLog = appendAuditEntry(activeScenario.auditLog, {
      id: crypto.randomUUID(),
      at: addedAt,
      action: 'Source added',
      detail: `${source.assumption}: ${source.title}`,
    });
    updateActiveScenario({ ...activeScenario, sources: [...sources, source], auditLog });
    setTitle('');
    setUrl('');
    setNotes('');
    setAssumption('General');
    setFeedback('');
  };

  const removeSource = (sourceId: string) => {
    const source = sources.find(item => item.id === sourceId);
    if (!source) return;
    const auditLog = appendAuditEntry(activeScenario.auditLog, {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      action: 'Source removed',
      detail: `${source.assumption}: ${source.title}`,
    });
    updateActiveScenario({ ...activeScenario, sources: sources.filter(item => item.id !== sourceId), auditLog });
  };

  return (
    <details className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
      <summary className="cursor-pointer flex items-center gap-2 font-bold text-sm">
        <BookOpen size={16} /> Assumptions & sources ({sources.length})
      </summary>
      <p className="text-xs text-slate-500 mt-2">
        Link evidence to the assumption it supports. Sources and notes are included in scenario exports and share links.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        <label className="text-xs text-slate-600 dark:text-slate-300">
          Related assumption
          <select
            aria-label="Related assumption"
            value={assumption}
            onChange={event => setAssumption(event.target.value as AssumptionField)}
            className="mt-1 w-full rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700"
          >
            {ASSUMPTION_FIELDS.map(field => <option key={field} value={field}>{field}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600 dark:text-slate-300">
          Source title
          <input aria-label="Source title" maxLength={MAX_TITLE_LENGTH} value={title} onChange={event => setTitle(event.target.value)} placeholder="Supplier quote, tariff schedule…" className="mt-1 w-full rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
        </label>
        <label className="text-xs text-slate-600 dark:text-slate-300">
          Source URL
          <input aria-label="Source URL" type="url" maxLength={MAX_URL_LENGTH} value={url} onChange={event => setUrl(event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
        </label>
        <label className="text-xs text-slate-600 dark:text-slate-300">
          Notes
          <input aria-label="Source notes" maxLength={MAX_NOTES_LENGTH} value={notes} onChange={event => setNotes(event.target.value)} placeholder="What does this source support?" className="mt-1 w-full rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
        </label>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-[11px] text-slate-500" role="status" aria-live="polite">{feedback || `${sources.length} of ${MAX_ASSUMPTION_SOURCES} sources`}</p>
        <button onClick={addSource} disabled={!canAdd} className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40" aria-label="Add source">
          <Plus size={14} /> Add source
        </button>
      </div>

      <ul className="mt-3 space-y-2">
        {sources.map(source => (
          <li key={source.id} className="flex justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950 p-3 text-xs">
            <div className="min-w-0">
              <span className="mr-2 inline-block rounded bg-brand-50 dark:bg-brand-950 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 dark:text-brand-300">{source.assumption || 'General'}</span>
              <a className="font-bold text-brand-600 underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
              <p className="text-slate-500 mt-1 break-words">{source.notes || source.url} · {source.addedAt && Number.isFinite(Date.parse(source.addedAt)) ? `Added ${new Date(source.addedAt).toLocaleDateString()}` : 'Date not recorded'}</p>
            </div>
            <button aria-label={`Remove ${source.title}`} onClick={() => removeSource(source.id)} className="shrink-0 text-red-500">
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
      {(activeScenario.auditLog || []).length > 0 && (
        <div className="mt-4 border-t pt-3 dark:border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Source and quote activity</p>
          <ul className="mt-2 space-y-1">
            {[...(activeScenario.auditLog || [])].reverse().slice(0, 10).map(entry => (
              <li key={entry.id} className="text-[11px] text-slate-500">
                {new Date(entry.at).toLocaleString()} · <strong>{entry.action}</strong>: {entry.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
};
