import React from 'react';
import { useTranslation } from 'react-i18next';
import { GitCompare, Route, Scale, ShieldAlert, Truck, Warehouse } from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import { TRUCK_SPECS } from '../../utils/modeCalculations';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none';
const labelClass = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1';

export const LandModeControls: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, landInputs, updateLandInputs, settings } = useScenario();
  if (!activeScenario) return null;

  const currency = settings.currency || 'MAD';

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
          <Truck size={18} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {t('landMode.controlsTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('landMode.subtitle')}</p>
        </div>
      </div>

      {/* 1. Compliance Flags */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <ShieldAlert size={13} className="text-amber-500" /> {t('landMode.complianceTitle')}
        </span>
        <div className="space-y-2 text-xs">
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={landInputs.adrRequired}
                onChange={(e) => updateLandInputs({ adrRequired: e.target.checked })}
              />
              <span className="font-medium">{t('landMode.adrRequired')}</span>
            </label>
            {landInputs.adrRequired && (
              <label className="flex items-center gap-2 ps-5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={landInputs.adrCertified}
                  onChange={(e) => updateLandInputs({ adrCertified: e.target.checked })}
                />
                <span>{t('landMode.adrCertified')}</span>
              </label>
            )}
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={landInputs.cabotageViolation}
              onChange={(e) => updateLandInputs({ cabotageViolation: e.target.checked })}
            />
            <span className="font-medium">{t('landMode.cabotageViolation')}</span>
          </label>
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={landInputs.tempControlledRequired}
                onChange={(e) => updateLandInputs({ tempControlledRequired: e.target.checked })}
              />
              <span className="font-medium">{t('landMode.tempControlled')}</span>
            </label>
            {landInputs.tempControlledRequired && (
              <label className="flex items-center gap-2 ps-5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={landInputs.atpValidated}
                  onChange={(e) => updateLandInputs({ atpValidated: e.target.checked })}
                />
                <span>{t('landMode.atpValidated')}</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* 2. Pallet / LDM / Axle Validator */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Scale size={13} className="text-amber-500" /> {t('landMode.loadValidatorTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className={labelClass}>Truck / Axle Configuration</label>
            <select
              className={inputClass}
              value={landInputs.truckConfig}
              onChange={(e) =>
                updateLandInputs({
                  truckConfig: e.target.value as
                    | '2axle_18t'
                    | '3axle_26t'
                    | '5axle_40t'
                    | '6axle_44t',
                })
              }
            >
              {Object.entries(TRUCK_SPECS).map(([k, spec]) => (
                <option key={k} value={k}>
                  {spec.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>{t('landMode.shipmentUnits')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={landInputs.shipmentUnits}
              onChange={(e) =>
                updateLandInputs({ shipmentUnits: Math.max(1, Math.round(Number(e.target.value) || 1)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.palletCount')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={landInputs.palletCount}
              onChange={(e) =>
                updateLandInputs({ palletCount: Math.max(1, Math.round(Number(e.target.value) || 1)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.palletType')}</label>
            <select
              className={inputClass}
              value={landInputs.palletType}
              onChange={(e) => updateLandInputs({ palletType: e.target.value as 'eur' | 'iso' })}
            >
              <option value="eur">EUR (120×80)</option>
              <option value="iso">ISO (120×100)</option>
            </select>
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={landInputs.stackable}
                onChange={(e) => updateLandInputs({ stackable: e.target.checked })}
              />
              {t('landMode.stackable')}
            </label>
          </div>
        </div>
      </div>

      {/* 3. Multi-Stop Route Feasibility & ELD */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Route size={13} className="text-amber-500" /> {t('landMode.routeTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('landMode.distanceKm')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={landInputs.routeDistanceKm}
              onChange={(e) =>
                updateLandInputs({ routeDistanceKm: Math.max(1, Number(e.target.value) || 1) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.avgSpeed')}</label>
            <input
              type="number"
              min={10}
              max={110}
              className={inputClass}
              value={landInputs.avgSpeedKmh}
              onChange={(e) => updateLandInputs({ avgSpeedKmh: Math.max(10, Number(e.target.value) || 10) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.eldLimit')}</label>
            <input
              type="number"
              min={4}
              max={14}
              className={inputClass}
              value={landInputs.eldDailyDrivingLimitHours}
              onChange={(e) =>
                updateLandInputs({ eldDailyDrivingLimitHours: Math.max(4, Number(e.target.value) || 9) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.numStops')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.numStops}
              onChange={(e) =>
                updateLandInputs({ numStops: Math.max(0, Math.round(Number(e.target.value) || 0)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.borderCrossings')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.borderCrossings}
              onChange={(e) =>
                updateLandInputs({ borderCrossings: Math.max(0, Math.round(Number(e.target.value) || 0)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.borderDwellH')}</label>
            <input
              type="number"
              min={0}
              step={0.5}
              className={inputClass}
              value={landInputs.borderDwellHours}
              onChange={(e) =>
                updateLandInputs({ borderDwellHours: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
        </div>
      </div>

      {/* 4. Cross-Dock vs Direct & Pallet Exchange */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Warehouse size={13} className="text-amber-500" /> {t('landMode.crossDockTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('landMode.directCost', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.directLinehaulCost}
              onChange={(e) =>
                updateLandInputs({ directLinehaulCost: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.crossDockLinehaul', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.crossDockLinehaulCost}
              onChange={(e) =>
                updateLandInputs({ crossDockLinehaulCost: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.hubFee', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.crossDockHubFee}
              onChange={(e) =>
                updateLandInputs({ crossDockHubFee: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.palletVal', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.palletUnitValue}
              onChange={(e) =>
                updateLandInputs({ palletUnitValue: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div className="col-span-2">
            <label className={labelClass}>{t('landMode.palletLossPct')}</label>
            <input
              type="number"
              min={0}
              max={100}
              className={inputClass}
              value={landInputs.palletLossPct}
              onChange={(e) =>
                updateLandInputs({ palletLossPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
              }
            />
          </div>
        </div>
      </div>

      {/* 5. Rail vs Road vs Intermodal Rates */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <GitCompare size={13} className="text-amber-500" /> {t('landMode.intermodalTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('landMode.roadRate', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.05}
              className={inputClass}
              value={landInputs.roadRatePerKm}
              onChange={(e) => updateLandInputs({ roadRatePerKm: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.railRate', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.05}
              className={inputClass}
              value={landInputs.railRatePerKm}
              onChange={(e) => updateLandInputs({ railRatePerKm: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.intermodalRate', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.05}
              className={inputClass}
              value={landInputs.intermodalRatePerKm}
              onChange={(e) =>
                updateLandInputs({ intermodalRatePerKm: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('landMode.railDwellH')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={landInputs.railTerminalDwellHours}
              onChange={(e) =>
                updateLandInputs({ railTerminalDwellHours: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div className="col-span-2">
            <label className={labelClass}>{t('landMode.emptyRunningPct')}</label>
            <input
              type="number"
              min={0}
              max={100}
              className={inputClass}
              value={landInputs.emptyRunningPct}
              onChange={(e) =>
                updateLandInputs({
                  emptyRunningPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};
