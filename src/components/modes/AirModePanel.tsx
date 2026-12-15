import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Ban,
  Box,
  CheckCircle2,
  DollarSign,
  Info,
  Plane,
  Radar,
  ShieldAlert,
} from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import { calculateAirAnalysis } from '../../utils/modeCalculations';
import { formatCurrency } from '../../utils/format';

export const AirModePanel: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, airInputs, settings } = useScenario();

  const analysis = useMemo(() => {
    if (!activeScenario) return null;
    return calculateAirAnalysis(airInputs, activeScenario.product);
  }, [airInputs, activeScenario]);

  if (!activeScenario || !analysis) return null;

  const currency = settings.currency || 'MAD';
  const fmt = (v: number) => formatCurrency(v, currency);

  return (
    <section
      aria-label={t('airMode.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
            <Plane size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('airMode.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('airMode.subtitle')}</p>
          </div>
        </div>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
            analysis.compliance.isBlocked
              ? 'bg-red-600 text-white'
              : analysis.uld.willMissCutoff || analysis.flightRisk.bellyConstraintViolated
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {analysis.compliance.isBlocked
            ? t('airMode.statusBlocked')
            : analysis.uld.willMissCutoff
            ? t('airMode.statusMissCutoff')
            : t('airMode.statusGo')}
        </span>
      </div>

      {/* Compliance Gate Result */}
      {analysis.compliance.isBlocked ? (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 text-xs space-y-1.5"
        >
          <div className="font-extrabold flex items-center gap-2 text-sm">
            <Ban size={16} className="shrink-0" />
            {t('airMode.complianceBlockedBanner')}
          </div>
          <ul className="list-disc ps-5 space-y-0.5">
            {analysis.compliance.violations.map((v) => (
              <li key={v}>{t(`airMode.violations.${v}`)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-semibold">
          <ShieldAlert size={15} className="shrink-0" />
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{t('airMode.compliancePassed')}</span>
        </div>
      )}

      {/* Results Cards */}
      <div className={analysis.compliance.isBlocked ? 'opacity-45 pointer-events-none select-none space-y-4' : 'space-y-4'}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 1. Chargeable Weight & Density Break-Even */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Box size={14} className="text-sky-500" />
              {t('airMode.chargeableTitle')}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.actualVsVol')}</div>
                <div className="font-bold tabular-nums">
                  {analysis.chargeable.actualWeightKg.toFixed(1)} / {analysis.chargeable.volumetricWeightKg.toFixed(1)} kg
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.chargeableKg')}</div>
                <div className="font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {analysis.chargeable.chargeableWeightKg.toFixed(1)} kg (÷{analysis.chargeable.divisor})
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.volPenalty')}</div>
                <div className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  +{analysis.chargeable.volumetricPenaltyKg.toFixed(1)} kg ({fmt(analysis.chargeable.volumetricPenaltyCost)})
                </div>
              </div>
            </div>
            {analysis.chargeable.densityAlert && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2 font-bold">
                <AlertTriangle size={14} className="shrink-0" />
                <span>
                  {t('airMode.densityAlert', {
                    density: analysis.chargeable.densityKgPerCbm.toFixed(0),
                    seaCost: fmt(analysis.chargeable.seaComparisonCost),
                  })}
                </span>
              </div>
            )}
          </div>

          {/* 2. ULD & Cutoff Schedule */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Box size={14} className="text-sky-500" />
              {t('airMode.uldTitle')} ({analysis.uld.uldLabel})
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.uldsRequired')}</div>
                <div className="font-bold tabular-nums">
                  {analysis.uld.uldsRequired}× ({analysis.uld.volumeUtilPct.toFixed(0)}% vol)
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.doorToDoor')}</div>
                <div className="font-bold tabular-nums">{analysis.uld.doorToDoorHours} h</div>
              </div>
              <div
                className={`p-2.5 rounded-lg border font-bold flex items-center justify-center text-center ${
                  analysis.uld.willMissCutoff
                    ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {analysis.uld.willMissCutoff
                  ? t('airMode.willMissCutoff', { hours: Math.abs(analysis.uld.slackHours) })
                  : t('airMode.cutoffMet', { hours: analysis.uld.slackHours })}
              </div>
            </div>
          </div>

          {/* 3. AWB + Flight-Frequency Risk */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Radar size={14} className="text-sky-500" />
              {t('airMode.flightRiskTitle')}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.missConnectionRisk')}</div>
                <div className="font-bold tabular-nums">{analysis.flightRisk.missedConnectionProbPct}%</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.expectedDelay')}</div>
                <div className="font-bold tabular-nums">+{analysis.flightRisk.expectedDelayDays} d</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.projectedLeadTime')}</div>
                <div className="font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {analysis.flightRisk.projectedLeadTimeDays} d
                </div>
              </div>
            </div>
            {analysis.flightRisk.bellyConstraintViolated && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                {t('airMode.bellyConstraintWarn')}
              </div>
            )}
          </div>

          {/* 4. Fuel + Security Surcharges & All-In Per-Kg Landed Cost */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <DollarSign size={14} className="text-sky-500" />
              {t('airMode.surchargeTitle')}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.totalAirFreight')}</div>
                <div className="font-bold tabular-nums">{fmt(analysis.surcharges.totalAirShipping)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('airMode.freightPerChgKg')}</div>
                <div className="font-bold tabular-nums">{fmt(analysis.surcharges.freightPerChargeableKg)}/kg</div>
              </div>
              <div className="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800">
                <div className="text-[10px] text-sky-700 dark:text-sky-300 font-semibold">
                  {t('airMode.allInPerKgLanded')}
                </div>
                <div className="font-extrabold tabular-nums text-sky-700 dark:text-sky-300">
                  {fmt(analysis.surcharges.allInPerKgLandedCost)}/kg
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Assumptions & Limits */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <Info size={14} className="shrink-0 mt-0.5 text-slate-400" />
        <div>
          <strong className="text-slate-700 dark:text-slate-300">{t('modeCommon.assumptionsTitle')}:</strong>{' '}
          {t('airMode.assumptionsText')}
        </div>
      </div>
    </section>
  );
};
