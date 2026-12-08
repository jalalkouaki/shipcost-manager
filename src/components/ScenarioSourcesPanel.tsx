import React, { useState } from 'react';
import { useScenario } from '../context/ScenarioContext';
import { BookOpen, Plus, Trash2 } from 'lucide-react';

export const ScenarioSourcesPanel: React.FC = () => {
  const { activeScenario, updateActiveScenario } = useScenario();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  if (!activeScenario) return null;
  const sources = activeScenario.sources || [];

  const addSource = () => {
    let parsedUrl: URL;
    try { parsedUrl = new URL(url.trim()); } catch { return; }
    if (!title.trim() || !['http:', 'https:'].includes(parsedUrl.protocol)) return;
    const addedAt = new Date().toISOString();
    const next = { id: crypto.randomUUID(), title: title.trim(), url: url.trim(), notes: notes.trim(), addedAt };
    const auditLog = [...(activeScenario.auditLog || []), { id: crypto.randomUUID(), at: addedAt, action: 'Source added', detail: `${next.title} — ${next.url}` }];
    updateActiveScenario({ ...activeScenario, sources: [...sources, next], auditLog });
    setTitle(''); setUrl(''); setNotes('');
  };

  return <details className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
    <summary className="cursor-pointer flex items-center gap-2 font-bold text-sm"><BookOpen size={16} /> Assumptions & sources ({sources.length})</summary>
    <p className="text-xs text-slate-500 mt-2">Record where key scenario assumptions came from. Sources are included in scenario exports and share links.</p>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
      <input aria-label="Source title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Source or assumption" className="rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
      <input aria-label="Source URL" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" className="rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" />
      <div className="flex gap-2"><input aria-label="Source notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notes / what it supports" className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs dark:bg-slate-950 dark:border-slate-700" /><button onClick={addSource} disabled={!title.trim() || !/^https?:\/\//i.test(url.trim())} className="rounded-lg bg-brand-600 px-2 text-white disabled:opacity-40" aria-label="Add source"><Plus size={16} /></button></div>
    </div>
    <ul className="mt-3 space-y-2">{sources.map(source => <li key={source.id} className="flex justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950 p-3 text-xs"><div><a className="font-bold text-brand-600 underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a><p className="text-slate-500 mt-0.5">{source.notes || source.url} · Added {new Date(source.addedAt).toLocaleDateString()}</p></div><button aria-label={`Remove ${source.title}`} onClick={() => updateActiveScenario({ ...activeScenario, sources: sources.filter(item => item.id !== source.id), auditLog: [...(activeScenario.auditLog || []), { id: crypto.randomUUID(), at: new Date().toISOString(), action: 'Source removed', detail: source.title }] })} className="text-red-500"><Trash2 size={14} /></button></li>)}</ul>
    {(activeScenario.auditLog || []).length > 0 && <div className="mt-4 border-t pt-3 dark:border-slate-800"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Scenario change log</p><ul className="mt-2 space-y-1">{[...(activeScenario.auditLog || [])].reverse().slice(0, 10).map(entry => <li key={entry.id} className="text-[11px] text-slate-500">{new Date(entry.at).toLocaleString()} · <strong>{entry.action}</strong>: {entry.detail}</li>)}</ul></div>}
  </details>;
};
