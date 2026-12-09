import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useScenario } from '../context/useScenario';
import { ShieldAlert, Play, CheckCircle2, Clock, Activity } from 'lucide-react';
import { simulateReplenishment } from '../utils/stockoutSimulation';

export const LeadTimeStockoutSimulator: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, results, isAnalysisFresh, demandMultiplier } = useScenario();
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationProfileId, setSimulationProfileId] = useState('');
  const [simulationResult, setSimulationResult] = useState<{
    cyclesRun: number;
    stockoutEvents: number;
    simulatedFillRate: number;
    avgLeadTimeObserved: number;
  } | null>(null);

  if (!activeScenario || !isAnalysisFresh || Object.keys(results).length === 0) return null;

  const runMonteCarlo = () => {
    setIsSimulating(true);

    setTimeout(() => {
      const profile = activeScenario.profiles.find(p => p.id === simulationProfileId) || activeScenario.profiles[0];
      const res = profile ? results[profile.id] : undefined;
      const result = profile && res ? simulateReplenishment(
        Math.round(activeScenario.product.annualDemand * demandMultiplier),
        res.optimalQ,
        activeScenario.product.safetyStock,
        profile,
        1000,
        42,
        activeScenario.product.demandCvPct ?? 20,
      ) : null;
      setSimulationResult(result ? {
        cyclesRun: result.cyclesRun,
        stockoutEvents: result.stockoutEvents,
        simulatedFillRate: result.fillRatePct,
        avgLeadTimeObserved: result.avgLeadTimeDays,
      } : null);
      setIsSimulating(false);
    }, 400);
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm transition-colors mt-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {t('stockout.title')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('stockout.subtitle', { cv: activeScenario.product.demandCvPct ?? 20 })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
        <select value={simulationProfileId || activeScenario.profiles[0]?.id || ''} onChange={e => setSimulationProfileId(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs">
          {activeScenario.profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button
          onClick={runMonteCarlo}
          disabled={isSimulating}
          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white text-xs font-bold rounded-xl transition-all shadow-sm shadow-amber-600/20 cursor-pointer disabled:opacity-70"
        >
          {isSimulating ? <Activity size={14} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
          <span>{isSimulating ? t('stockout.simulatingBtn') : t('stockout.simulateBtn')}</span>
        </button>
        </div>
      </div>

      {/* Grid of Profiles with Risk Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-5">
        {activeScenario.profiles.map(p => {
          const res = results[p.id];
          if (!res || !res.stockout) return null;
          const s = res.stockout;

          const isSafe = s.stockoutProbabilityPct < 5.0;

          return (
            <div
              key={p.id}
              className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-3"
            >
              <div className="flex justify-between items-start">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{p.name}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    isSafe
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isSafe ? t('stockout.lowRisk') : t('stockout.moderateVolatility')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] font-medium uppercase tracking-wider mb-0.5">
                    {t('stockout.rop')}
                  </div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                    {s.reorderPoint.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">{t('stockout.units')}</span>
                  </div>
                </div>

                <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] font-medium uppercase tracking-wider mb-0.5">
                    {t('stockout.recSafetyStock')}
                  </div>
                  <div className="font-extrabold text-sm text-brand-600 dark:text-brand-400 tabular-nums">
                    {s.recommendedSafetyStock.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">{t('stockout.units')}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock size={12} /> {t('stockout.stockoutProb')}
                  </span>
                  <span className={`font-bold tabular-nums ${isSafe ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {s.stockoutProbabilityPct}%
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400">{t('stockout.projectedFillRate')}</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {s.simulatedFillRatePct}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Simulation Result Card */}
      {simulationResult && (
        <div className="mt-4 p-4 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 animate-in fade-in duration-200">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider">
              {t('stockout.mcOutput', { cycles: simulationResult.cyclesRun.toLocaleString() })}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block text-[11px]">{t('stockout.observedAvgTransit')}</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {t('stockout.days', { value: simulationResult.avgLeadTimeObserved })}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">{t('stockout.stockoutIncidents')}</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {simulationResult.stockoutEvents} / {simulationResult.cyclesRun}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">{t('stockout.simulatedFillRate')}</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums text-sm">
                {simulationResult.simulatedFillRate}%
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">{t('stockout.riskMitigation')}</span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {simulationResult.stockoutEvents === 0 ? t('stockout.noStockouts') : t('stockout.addBuffer')}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
