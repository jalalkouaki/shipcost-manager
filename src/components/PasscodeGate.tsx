import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, AlertCircle, ArrowRight } from 'lucide-react';

export const PasscodeGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'checking' | 'locked' | 'unlocked'>('checking');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const checkPasscode = async () => {
      try {
        const res = await fetch('/__passcode/status', { cache: 'no-store' });
        if (!res.ok) {
          if (active) setStatus('unlocked');
          return;
        }
        const data = await res.json();
        if (active) {
          setStatus(data?.required ? 'locked' : 'unlocked');
        }
      } catch {
        if (active) setStatus('unlocked');
      }
    };
    checkPasscode();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    try {
      const res = await fetch('/__passcode/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (res.ok && data?.valid) {
        setStatus('unlocked');
        setPasscode('');
      } else {
        setError(t('passcode.invalid'));
      }
    } catch {
      setError(t('passcode.error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950" aria-busy="true" />
    );
  }

  if (status === 'unlocked') {
    return <>{children}</>;
  }

  const appTitle =
    typeof document !== 'undefined' &&
    document.title &&
    !document.title.includes('%VITE_APP_TITLE%')
      ? document.title
      : import.meta.env.VITE_APP_TITLE || 'ShipCost Optimizer';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400">
            <Lock size={22} />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {appTitle}
            </p>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('passcode.title')}
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
          {t('passcode.subtitle')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              if (error) setError('');
            }}
            placeholder={t('passcode.placeholder')}
            autoFocus
            autoComplete="current-password"
            className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700/80 rounded-xl bg-slate-50/60 dark:bg-slate-950/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all text-sm font-semibold"
          />

          {error && (
            <div role="alert" className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
              <AlertCircle size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!passcode.trim() || isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white text-sm font-bold rounded-xl transition-all shadow-sm shadow-brand-500/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{isSubmitting ? t('passcode.verifying') : t('passcode.unlock')}</span>
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};
