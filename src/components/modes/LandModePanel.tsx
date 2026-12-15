import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  GitCompare,
  Info,
  Route,
  Scale,
  ShieldAlert,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import { calculateLandAnalysis } from '../../utils/modeCalculations';
import { formatCurrency } from '../../utils/format';

export const LandModePanel: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, landInputs, settings } = useScenario();

  const analysis = useMemo(() => {
    if (!activeScenario) return null;
    return calculateLandAnalysis(landInputs, activeScenario.product);
  }, [landInputs, activeScenario]);

  if (!activeScenario || !analysis) return null;

  const currency = settings.currency || 'MAD';
  const fmt = (v: number) => formatCurrency(v, currency);

  return (
    <section
      aria-label={t('landMode.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <Truck size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('landMode.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('landMode.subtitle')}</p>
          </div>
        </div>
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
            analysis.compliance.isBlocked
              ? 'bg-red-600 text-white'
              : analysis.loadValidator.isOverweight || analysis.routeFeasibility.eldViolated
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {analysis.compliance.isBlocked
            ? t('landMode.statusBlocked')
            : analysis.loadValidator.isOverweight
            ? t('landMode.statusOverweight')
            : analysis.routeFeasibility.eldViolated
            ? t('landMode.statusEldRisk')
            : t('landMode.statusGo')}
        </span>
      </div>

      {/* Compliance Gate */}
      {analysis.compliance.isBlocked ? (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 text-xs space-y-1.5"
        >
          <div className="font-extrabold flex items-center gap-2 text-sm">
            <Ban size={16} className="shrink-0" />
            {t('landMode.complianceBlockedBanner')}
          </div>
          <ul className="list-disc ps-5 space-y-0.5">
            {analysis.compliance.violations.map((v) => (
              <li key={v}>{t(`landMode.violations.${v}`)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-semibold">
          <ShieldAlert size={15} className="shrink-0" />
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{t('landMode.compliancePassed')}</span>
        </div>
      )}

      {/* Results Grid */}
      <div className={analysis.compliance.isBlocked ? 'opacity-45 pointer-events-none select-none space-y-4' : 'space-y-4'}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 1. Pallet / LDM / Axle-Load Validator */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Scale size={14} className="text-amber-500" />
              {t('landMode.loadValidatorTitle')} ({analysis.loadValidator.truckLabel})
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.ldmUsed')}</div>
                <div className="font-bold tabular-nums">
                  {analysis.loadValidator.requiredLdm} / {analysis.loadValidator.maxLdm} m (
                  {analysis.loadValidator.ldmUtilPct.toFixed(0)}%)
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.payload')}</div>
                <div className="font-bold tabular-nums">
                  {analysis.loadValidator.cargoWeightKg.toLocaleString()} /{' '}
                  {analysis.loadValidator.maxPayloadKg.toLocaleString()} kg
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.estAxleLoad')}</div>
                <div className="font-bold tabular-nums">
                  {analysis.loadValidator.estimatedPeakAxleKg.toLocaleString()} /{' '}
                  {analysis.loadValidator.maxAxleKg.toLocaleString()} kg
                </div>
              </div>
            </div>
            {(analysis.loadValidator.isOverweight || analysis.loadValidator.exceedsLdm) && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>
                  {analysis.loadValidator.isOverweight
                    ? t('landMode.overweightWarning')
                    : t('landMode.exceedsLdmWarning')}
                </span>
              </div>
            )}
          </div>

          {/* 2. Multi-Stop Route Feasibility (ELD & Border Dwell) */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Route size={14} className="text-amber-500" />
              {t('landMode.routeTitle')}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.drivingHours')}</div>
                <div className="font-bold tabular-nums">{analysis.routeFeasibility.drivingHours} h</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.dwellHours')}</div>
                <div className="font-bold tabular-nums">
                  {(
                    analysis.routeFeasibility.stopDwellHours +
                    analysis.routeFeasibility.borderDwellHoursTotal
                  ).toFixed(1)}{' '}
                  h
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.totalTransitH')}</div>
                <div className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {analysis.routeFeasibility.totalTransitHours} h ({analysis.routeFeasibility.restCyclesRequired}{' '}
                  rest)
                </div>
              </div>
            </div>
            {analysis.routeFeasibility.eldViolated ? (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                {t('landMode.eldViolationWarning', {
                  rests: analysis.routeFeasibility.restCyclesRequired,
                })}
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 size={14} />
                {t('landMode.eldOk')}
              </div>
            )}
          </div>

          {/* 3. Cross-Dock vs Direct + Pallet-Exchange */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Warehouse size={14} className="text-amber-500" />
              {t('landMode.crossDockTitle')}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.directTotal')}</div>
                <div className="font-bold tabular-nums">{fmt(analysis.fulfillment.directTotal)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">{t('landMode.crossDockTotal')}</div>
                <div className="font-bold tabular-nums">{fmt(analysis.fulfillment.crossDockTotal)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                  {t('landMode.palletExchangeRec')}
                </div>
                <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                  {analysis.fulfillment.recommended} ({t('waterMode.saves')} {fmt(analysis.fulfillment.savings)})
                </div>
              </div>
            </div>
          </div>

          {/* 4. Rail vs Road vs Intermodal Comparison */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <GitCompare size={14} className="text-amber-500" />
              {t('landMode.intermodalTitle')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-500">
                    <th className="py-1.5 text-start">{t('landMode.colOption')}</th>
                    <th className="py-1.5 text-end">{t('landMode.colCost')}</th>
                    <th className="py-1.5 text-end">{t('landMode.colTransit')}</th>
                    <th className="py-1.5 text-end">{t('landMode.colCo2')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  <tr>
                    <td className="py-1.5 font-semibold">Road</td>
                    <td className="py-1.5 text-end tabular-nums">{fmt(analysis.intermodal.roadCost)}</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.roadHours} h</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.roadCo2Kg} kg</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold">Rail</td>
                    <td className="py-1.5 text-end tabular-nums">{fmt(analysis.intermodal.railCost)}</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.railHours} h</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.railCo2Kg} kg</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold">Intermodal</td>
                    <td className="py-1.5 text-end tabular-nums">{fmt(analysis.intermodal.intermodalCost)}</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.intermodalHours} h</td>
                    <td className="py-1.5 text-end tabular-nums">{analysis.intermodal.intermodalCo2Kg} kg</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap justify-between gap-2 pt-1">
              <span>
                {t('landMode.cheapestLabel')}:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {analysis.intermodal.cheapestOption}
                </strong>
              </span>
              <span>
                {t('landMode.lowestCo2Label')}:{' '}
                <strong className="text-brand-600 dark:text-brand-400">
                  {analysis.intermodal.lowestCo2Option}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Assumptions & Limits */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <Info size={14} className="shrink-0 mt-0.5 text-slate-400" />
        <div>
          <strong className="text-slate-700 dark:text-slate-300">{t('modeCommon.assumptionsTitle')}:</strong>{' '}
          {t('landMode.assumptionsText')}
        </div>
      </div>
    </section>
  );
};
