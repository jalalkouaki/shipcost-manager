import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Anchor,
  CheckCircle2,
  Clock,
  Container,
  DollarSign,
  Info,
  Scale,
  Ship,
} from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import {
  CONTAINER_SPECS,
  SOLAS_VGM_LIMIT_KG,
  WATER_PORT_PAIRS,
  calculateWaterAnalysis,
} from '../../utils/modeCalculations';
import { formatCurrency } from '../../utils/format';

export const WaterModePanel: React.FC = () => {
  const { t } = useTranslation();
  const {
    activeScenario,
    updateActiveScenario,
    waterInputs,
    settings,
  } = useScenario();
  const [appliedBufferNotice, setAppliedBufferNotice] = useState(false);

  const analysis = useMemo(() => {
    if (!activeScenario) return null;
    return calculateWaterAnalysis(waterInputs, activeScenario.product);
  }, [waterInputs, activeScenario]);

  if (!activeScenario || !analysis) return null;

  const currency = settings.currency || 'MAD';
  const fmt = (v: number) => formatCurrency(v, currency);

  const applyDisruptionToProfiles = () => {
    const preset = WATER_PORT_PAIRS.find((p) => p.id === waterInputs.portPairId) || WATER_PORT_PAIRS[0];
    const updatedProfiles = activeScenario.profiles.map((prof) => {
      if (prof.mode && prof.mode !== 'sea') return prof;
      return {
        ...prof,
        mode: 'sea' as const,
        distanceKm: preset.id === 'custom' ? prof.distanceKm || preset.distanceKm : preset.distanceKm,
        leadTimeDays: analysis.portDisruption.baseTransitDays,
        portDelayDays: waterInputs.congestionBufferDays,
        disruptionBufferDays:
          analysis.portDisruption.blankSailingDelayDays + analysis.surcharges.cfsLeadTimePenaltyDays,
      };
    });
    updateActiveScenario({ ...activeScenario, profiles: updatedProfiles });
    setAppliedBufferNotice(true);
    setTimeout(() => setAppliedBufferNotice(false), 3500);
  };

  const spec = CONTAINER_SPECS[waterInputs.containerType];

  return (
    <section
      aria-label={t('waterMode.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5 mt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400">
            <Ship size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('waterMode.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('waterMode.subtitle')}</p>
          </div>
        </div>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
            analysis.vgm.isOverweight || analysis.surcharges.cfsStatus === 'missed'
              ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900'
              : analysis.demurrage.status === 'exceeded' || analysis.demurrage.status === 'expiring'
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {analysis.vgm.isOverweight
            ? t('waterMode.statusOverweight')
            : analysis.surcharges.cfsStatus === 'missed'
            ? t('waterMode.statusCutoffMissed')
            : t('waterMode.statusGo')}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Demurrage & Detention Clock */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Clock size={14} className="text-brand-500" />
            {t('waterMode.ddTitle')}
          </h3>
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              analysis.demurrage.status === 'exceeded'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                : analysis.demurrage.status === 'expiring'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div>
              <span className="font-bold">
                {analysis.demurrage.status === 'exceeded'
                  ? t('waterMode.ddExceeded', { days: analysis.demurrage.billableDays })
                  : analysis.demurrage.status === 'expiring'
                  ? t('waterMode.ddExpiring', { days: analysis.demurrage.remainingFreeDays })
                  : t('waterMode.ddOk', { days: analysis.demurrage.remainingFreeDays })}
              </span>
              <div className="text-[11px] opacity-85 mt-0.5">
                {t('waterMode.ddElapsed', { elapsed: analysis.demurrage.elapsedDays })}
              </div>
            </div>
            <div className="text-end shrink-0">
              <div className="text-[10px] uppercase opacity-75">{t('waterMode.projectedDd')}</div>
              <div className="font-extrabold text-sm tabular-nums">
                {fmt(analysis.demurrage.projectedCharge)}
              </div>
            </div>
          </div>
        </div>

        {/* 2. LCL vs FCL Break-Even */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Scale size={14} className="text-brand-500" />
            {t('waterMode.breakEvenTitle')}
          </h3>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">{t('waterMode.currentWm')}</div>
              <div className="font-bold tabular-nums">{analysis.breakEven.currentWmTons.toFixed(2)} W/M</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">{t('waterMode.crossoverQty')}</div>
              <div className="font-bold tabular-nums text-brand-600 dark:text-brand-400">
                {analysis.breakEven.crossoverUnits.toLocaleString()} {t('results.units')}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">{t('waterMode.recommendedMode')}</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400">
                {analysis.breakEven.winner} ({t('waterMode.saves')} {fmt(analysis.breakEven.savings)})
              </div>
            </div>
          </div>
        </div>

        {/* 3. Container Utilization + SOLAS VGM */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Container size={14} className="text-brand-500" />
            {t('waterMode.vgmTitle')} ({spec.label})
          </h3>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">{t('waterMode.volUtil')}</div>
              <div className="font-bold tabular-nums">{analysis.vgm.volumeUtilPct.toFixed(1)}%</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">{t('waterMode.payloadUtil')}</div>
              <div className="font-bold tabular-nums">{analysis.vgm.weightUtilPct.toFixed(1)}%</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500">SOLAS VGM</div>
              <div className="font-bold tabular-nums">{analysis.vgm.vgmKg.toLocaleString()} / {SOLAS_VGM_LIMIT_KG.toLocaleString()} kg</div>
            </div>
          </div>
          {analysis.vgm.isOverweight ? (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2 font-bold">
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                {t('waterMode.vgmOverweight', { excess: Math.round(analysis.vgm.excessKg).toLocaleString() })}
              </span>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{t('waterMode.vgmCompliant', { factor: analysis.vgm.limitingFactor })}</span>
            </div>
          )}
        </div>

        {/* 4. Port-Pair Disruption Buffer */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Anchor size={14} className="text-brand-500" />
              {t('waterMode.portPairTitle')}
            </h3>
            <button
              type="button"
              onClick={applyDisruptionToProfiles}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white transition-colors cursor-pointer"
            >
              {appliedBufferNotice ? t('waterMode.bufferApplied') : t('waterMode.applyBufferBtn')}
            </button>
          </div>
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs flex items-center justify-between">
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {analysis.portDisruption.portPairLabel}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {t('waterMode.effectiveTransit', {
                  base: analysis.portDisruption.baseTransitDays,
                  buffer: analysis.portDisruption.totalDisruptionBufferDays,
                })}
              </div>
            </div>
            <span className="font-extrabold text-base text-brand-600 dark:text-brand-400 tabular-nums">
              {analysis.portDisruption.effectiveTransitDays} d
            </span>
          </div>
        </div>
      </div>

      {/* 5. Surcharge Stacking & CFS Cut-Off */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
          <DollarSign size={14} className="text-brand-500" />
          <span>
            {t('waterMode.stackedSurcharges')}:{' '}
            <strong>{fmt(analysis.surcharges.totalSurcharges)}</strong> · {t('waterMode.allInOcean')}:{' '}
            <strong className="text-brand-600 dark:text-brand-400">{fmt(analysis.surcharges.allInOceanCost)}</strong>
          </span>
        </div>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
            analysis.surcharges.cfsStatus === 'missed'
              ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-900'
              : analysis.surcharges.cfsStatus === 'urgent'
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {analysis.surcharges.cfsStatus === 'missed'
            ? t('waterMode.cfsMissedFlag')
            : analysis.surcharges.cfsStatus === 'urgent'
            ? t('waterMode.cfsUrgentFlag', { hours: waterInputs.cfsCutoffHoursRemaining })
            : t('waterMode.cfsOkFlag', { hours: waterInputs.cfsCutoffHoursRemaining })}
        </span>
      </div>

      {/* Assumptions & Limits */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <Info size={14} className="shrink-0 mt-0.5 text-slate-400" />
        <div>
          <strong className="text-slate-700 dark:text-slate-300">{t('modeCommon.assumptionsTitle')}:</strong>{' '}
          {t('waterMode.assumptionsText')}
        </div>
      </div>
    </section>
  );
};
