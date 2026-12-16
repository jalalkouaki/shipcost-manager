import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Globe2,
  Percent,
  Receipt,
  ShieldAlert,
} from 'lucide-react';
import { useScenario } from '../context/useScenario';
import type { CustomsConfig } from '../types';
import { formatCurrency } from '../utils/format';
import { appendAuditEntry } from '../utils/scenarioRecords';
import {
  calculateCustomsBreakdown,
  FTA_PRESETS,
  getDefaultCustomsConfig,
} from '../utils/customsCalculator';
import { calculateAirAnalysis, calculateLandAnalysis, calculateWaterAnalysis } from '../utils/modeCalculations';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100';

interface CustomsCalculatorPanelProps {
  section?: 'all' | 'inputs' | 'results';
}

export const CustomsCalculatorPanel: React.FC<CustomsCalculatorPanelProps> = ({ section = 'all' }) => {
  const { t } = useTranslation();
  const {
    activeScenario,
    updateActiveScenario,
    transportMode,
    waterInputs,
    airInputs,
    landInputs,
    settings,
  } = useScenario();
  const [appliedNotice, setAppliedNotice] = useState(false);

  const currency = settings.currency || 'MAD';
  const config: CustomsConfig = useMemo(
    () => ({ ...getDefaultCustomsConfig(), ...(activeScenario?.customsConfig || {}) }),
    [activeScenario?.customsConfig],
  );

  // Derive mode-appropriate shipment units & international freight for customs valuation
  const modeFreightContext = useMemo(() => {
    if (!activeScenario) return { shipmentUnits: 1000, freightPerShipment: 0 };
    if (transportMode === 'air') {
      const air = calculateAirAnalysis(airInputs, activeScenario.product);
      return {
        shipmentUnits: airInputs.shipmentUnits || 500,
        freightPerShipment: air.surcharges.totalAirShipping,
      };
    }
    if (transportMode === 'land') {
      const land = calculateLandAnalysis(landInputs, activeScenario.product);
      return {
        shipmentUnits: landInputs.shipmentUnits || 1000,
        freightPerShipment:
          land.fulfillment.recommended === 'Direct'
            ? land.fulfillment.directTotal
            : land.fulfillment.crossDockTotal,
      };
    }
    const water = calculateWaterAnalysis(waterInputs, activeScenario.product);
    return {
      shipmentUnits: waterInputs.shipmentUnits || 1000,
      freightPerShipment:
        water.breakEven.winner === 'FCL' ? water.breakEven.currentFclCost : water.breakEven.currentLclCost,
    };
  }, [activeScenario, transportMode, waterInputs, airInputs, landInputs]);

  const breakdown = useMemo(() => {
    if (!activeScenario) return null;
    return calculateCustomsBreakdown({
      product: activeScenario.product,
      tariffRules: activeScenario.tariffRules,
      config,
      shipmentUnits: modeFreightContext.shipmentUnits,
      freightPerShipment: modeFreightContext.freightPerShipment,
      transportMode,
    });
  }, [activeScenario, config, modeFreightContext, transportMode]);

  if (!activeScenario || !breakdown) return null;

  const fmt = (v: number) => formatCurrency(v, currency);

  const patchConfig = (patch: Partial<CustomsConfig>) => {
    updateActiveScenario({
      ...activeScenario,
      customsConfig: { ...config, ...patch },
    });
  };

  const handleFtaChange = (program: CustomsConfig['ftaProgram']) => {
    const preset = FTA_PRESETS.find(p => p.id === program);
    patchConfig({
      ftaProgram: program,
      rvcThresholdPct: preset?.defaultRvcThresholdPct ?? 40,
      preferentialDutyRate: preset?.defaultPreferentialRatePct ?? 0,
    });
  };

  const applyEffectiveDutyToScenario = () => {
    updateActiveScenario({
      ...activeScenario,
      product: {
        ...activeScenario.product,
        dutyRate: breakdown.effectiveDutyRatePct,
      },
      auditLog: appendAuditEntry(activeScenario.auditLog, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        action: 'Customs duty rate applied',
        detail: `Effective duty ${breakdown.effectiveDutyRatePct}% (${breakdown.originQualified ? `FTA: ${config.ftaProgram}` : 'MFN'})`,
      }),
    });
    setAppliedNotice(true);
    setTimeout(() => setAppliedNotice(false), 3000);
  };

  const showInputs = section === 'all' || section === 'inputs';
  const showResults = section === 'all' || section === 'results';

  return (
    <section
      aria-label={t('customsCalc.title')}
      className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400">
            <Receipt size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('customsCalc.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('customsCalc.subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {activeScenario.product.hsCode ? `HS ${activeScenario.product.hsCode}` : 'HS —'} ·{' '}
            {activeScenario.product.countryOfOrigin || '??'} → {activeScenario.product.importCountry || '??'}
          </span>
          {showInputs && (
            <button
              type="button"
              onClick={applyEffectiveDutyToScenario}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Percent size={13} />
              {appliedNotice
                ? t('customsCalc.applied')
                : t('customsCalc.applyDuty', { rate: breakdown.effectiveDutyRatePct })}
            </button>
          )}
        </div>
      </div>

      {/* Configuration Grid */}
      {showInputs && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Origin & FTA Rules */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Globe2 size={14} className="text-violet-500" />
            {t('customsCalc.originSection')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.ftaProgram')}
              <select
                className={inputClass}
                value={config.ftaProgram}
                onChange={e => handleFtaChange(e.target.value as CustomsConfig['ftaProgram'])}
              >
                {FTA_PRESETS.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.valuationBasis')}
              <select
                className={inputClass}
                value={config.valuationIncoterm}
                onChange={e => patchConfig({ valuationIncoterm: e.target.value as CustomsConfig['valuationIncoterm'] })}
              >
                <option value="EXW">EXW (+ Freight & Insurance)</option>
                <option value="FOB">FOB (+ Freight & Insurance)</option>
                <option value="CIF">CIF (Customs Base = Price)</option>
                <option value="DDP">DDP (Customs Base = Price)</option>
              </select>
            </label>

            {config.ftaProgram !== 'none' && (
              <>
                <label className="text-[10px] font-semibold text-slate-500">
                  {t('customsCalc.preferentialRate')}
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="500"
                    step="0.1"
                    value={config.preferentialDutyRate}
                    onChange={e => patchConfig({ preferentialDutyRate: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </label>
                <label className="text-[10px] font-semibold text-slate-500">
                  {t('customsCalc.rvcActual')}
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={config.rvcActualPct}
                    onChange={e => patchConfig({ rvcActualPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                  />
                </label>
                <label className="text-[10px] font-semibold text-slate-500">
                  {t('customsCalc.rvcThreshold')}
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={config.rvcThresholdPct}
                    onChange={e => patchConfig({ rvcThresholdPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-3">
                  <input
                    type="checkbox"
                    checked={config.hasOriginProof}
                    onChange={e => patchConfig({ hasOriginProof: e.target.checked })}
                  />
                  {t('customsCalc.hasOriginProof')}
                </label>
              </>
            )}
          </div>

          {config.ftaProgram !== 'none' && (
            <div
              className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                breakdown.originQualified
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
              }`}
            >
              {breakdown.originQualified ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
              <span>
                {breakdown.originQualified
                  ? t('customsCalc.originQualified', {
                      rate: breakdown.effectiveDutyRatePct,
                      savings: fmt(breakdown.annualDutySavings),
                    })
                  : t('customsCalc.originDisqualified', {
                      mfn: breakdown.mfnDutyRatePct,
                    })}
              </span>
            </div>
          )}
        </div>

        {/* Tax Stack Parameters */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {t('customsCalc.taxStackSection')}
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.insurancePct')}
              <input
                className={inputClass}
                type="number"
                min="0"
                max="20"
                step="0.1"
                value={config.insurancePct}
                onChange={e => patchConfig({ insurancePct: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.parafiscalPct')}
              <input
                className={inputClass}
                type="number"
                min="0"
                max="20"
                step="0.05"
                value={config.parafiscalRatePct}
                onChange={e => patchConfig({ parafiscalRatePct: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.customsFlatFee', { currency })}
              <input
                className={inputClass}
                type="number"
                min="0"
                step="10"
                value={config.customsFlatFee}
                onChange={e => patchConfig({ customsFlatFee: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.excisePct')}
              <input
                className={inputClass}
                type="number"
                min="0"
                max="200"
                step="0.5"
                value={config.exciseRatePct}
                onChange={e => patchConfig({ exciseRatePct: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="text-[10px] font-semibold text-slate-500">
              {t('customsCalc.vatPct')}
              <input
                className={inputClass}
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={config.vatRatePct}
                onChange={e => patchConfig({ vatRatePct: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-3">
              <input
                type="checkbox"
                checked={config.vatRecoverable}
                onChange={e => patchConfig({ vatRecoverable: e.target.checked })}
              />
              {t('customsCalc.vatRecoverable')}
            </label>
          </div>
        </div>
      </div>
      )}

      {/* Calculation Output Cards */}
      {showResults && (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
          <div className="text-[10px] text-slate-500">{t('customsCalc.customsValueUnit')}</div>
          <div className="font-extrabold text-sm tabular-nums">{fmt(breakdown.customsValuePerUnit)}</div>
          <div className="text-[10px] text-slate-400">{config.valuationIncoterm}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
          <div className="text-[10px] text-slate-500">{t('customsCalc.dutyUnit')}</div>
          <div className="font-extrabold text-sm tabular-nums text-brand-600 dark:text-brand-400">
            {fmt(breakdown.dutyPerUnit)}
          </div>
          <div className="text-[10px] text-slate-400">{breakdown.effectiveDutyRatePct}% eff.</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
          <div className="text-[10px] text-slate-500">{t('customsCalc.parafiscalExciseUnit')}</div>
          <div className="font-extrabold text-sm tabular-nums">
            {fmt(breakdown.parafiscalPerUnit + breakdown.excisePerUnit)}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
          <div className="text-[10px] text-slate-500">{t('customsCalc.vatUnit')}</div>
          <div className="font-extrabold text-sm tabular-nums">{fmt(breakdown.vatPerUnit)}</div>
          <div className="text-[10px] text-slate-400">
            {config.vatRecoverable ? t('customsCalc.creditable') : t('customsCalc.nonCreditable')}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
          <div className="text-[10px] text-slate-500">{t('customsCalc.shipmentCashOutlay')}</div>
          <div className="font-extrabold text-sm tabular-nums">{fmt(breakdown.totalTaxShipment)}</div>
          <div className="text-[10px] text-slate-400">{breakdown.shipmentUnits.toLocaleString()} u</div>
        </div>
        <div className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/80 dark:border-violet-900">
          <div className="text-[10px] text-violet-700 dark:text-violet-300 font-semibold">
            {t('customsCalc.annualNonRecoverable')}
          </div>
          <div className="font-extrabold text-sm tabular-nums text-violet-800 dark:text-violet-200">
            {fmt(breakdown.totalNonRecoverableAnnual)}
          </div>
          {breakdown.annualDutySavings > 0 && (
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
              -{fmt(breakdown.annualDutySavings)} FTA
            </div>
          )}
        </div>
      </div>
      )}
    </section>
  );
};
