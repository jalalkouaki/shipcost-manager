import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, DollarSign, Plane, Radar, ShieldAlert } from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import { ULD_SPECS } from '../../utils/modeCalculations';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-none';
const labelClass = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1';

export const AirModeControls: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, airInputs, updateAirInputs, settings } = useScenario();
  if (!activeScenario) return null;

  const currency = settings.currency || 'MAD';

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
          <Plane size={18} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {t('airMode.controlsTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('airMode.subtitle')}</p>
        </div>
      </div>

      {/* 1. Compliance Flags */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <ShieldAlert size={13} className="text-sky-500" /> {t('airMode.complianceTitle')}
        </span>
        <div className="space-y-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={airInputs.securityScreened}
              onChange={(e) => updateAirInputs({ securityScreened: e.target.checked })}
            />
            <span className="font-medium">{t('airMode.securityScreened')}</span>
          </label>
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={airInputs.iataDgRequired}
                onChange={(e) => updateAirInputs({ iataDgRequired: e.target.checked })}
              />
              <span className="font-medium">{t('airMode.iataDgRequired')}</span>
            </label>
            {airInputs.iataDgRequired && (
              <label className="flex items-center gap-2 ps-5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={airInputs.iataDgCertified}
                  onChange={(e) => updateAirInputs({ iataDgCertified: e.target.checked })}
                />
                <span>{t('airMode.iataDgCertified')}</span>
              </label>
            )}
          </div>
          <div>
            <label className={labelClass}>{t('airMode.lithiumBattery')}</label>
            <select
              className={inputClass}
              value={airInputs.lithiumBatteryType}
              onChange={(e) =>
                updateAirInputs({
                  lithiumBatteryType: e.target.value as
                    | 'none'
                    | 'pi965_bulk'
                    | 'pi966_packed'
                    | 'pi967_contained',
                })
              }
            >
              <option value="none">{t('airMode.liNone')}</option>
              <option value="pi965_bulk">{t('airMode.liPi965')}</option>
              <option value="pi966_packed">{t('airMode.liPi966')}</option>
              <option value="pi967_contained">{t('airMode.liPi967')}</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={airInputs.perishableRequired}
                onChange={(e) => updateAirInputs({ perishableRequired: e.target.checked })}
              />
              <span className="font-medium">{t('airMode.perishableRequired')}</span>
            </label>
            {airInputs.perishableRequired && (
              <label className="flex items-center gap-2 ps-5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={airInputs.coldChainValidated}
                  onChange={(e) => updateAirInputs({ coldChainValidated: e.target.checked })}
                />
                <span>{t('airMode.coldChainValidated')}</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* 2. Chargeable Weight & Dimensions */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Box size={13} className="text-sky-500" /> {t('airMode.chargeableTitle')}
          </span>
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer">
            <input
              type="checkbox"
              checked={airInputs.isExpress}
              onChange={(e) => updateAirInputs({ isExpress: e.target.checked })}
            />
            {t('airMode.expressToggle')}
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={labelClass}>{t('airMode.lengthCm')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.cartonLengthCm}
              onChange={(e) => updateAirInputs({ cartonLengthCm: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.widthCm')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.cartonWidthCm}
              onChange={(e) => updateAirInputs({ cartonWidthCm: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.heightCm')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.cartonHeightCm}
              onChange={(e) => updateAirInputs({ cartonHeightCm: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.unitsPerCarton')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.unitsPerCarton}
              onChange={(e) =>
                updateAirInputs({ unitsPerCarton: Math.max(1, Math.round(Number(e.target.value) || 1)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.shipmentUnits')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.shipmentUnits}
              onChange={(e) =>
                updateAirInputs({ shipmentUnits: Math.max(1, Math.round(Number(e.target.value) || 1)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.seaBenchmark', { currency })}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.seaBenchmarkPerWm}
              onChange={(e) =>
                updateAirInputs({ seaBenchmarkPerWm: Math.max(1, Number(e.target.value) || 1) })
              }
            />
          </div>
        </div>
      </div>

      {/* 3. ULD & Cutoff Schedule */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Box size={13} className="text-sky-500" /> {t('airMode.uldTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className={labelClass}>ULD / Pallet Type</label>
            <select
              className={inputClass}
              value={airInputs.uldType}
              onChange={(e) => updateAirInputs({ uldType: e.target.value as 'LD3' | 'PMC' | 'PAG' })}
            >
              {Object.entries(ULD_SPECS).map(([k, spec]) => (
                <option key={k} value={k}>
                  {spec.label} ({spec.maxCbm} m³ / {spec.maxKg} kg)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>{t('airMode.cargoReadyH')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={airInputs.cargoReadyHoursFromNow}
              onChange={(e) =>
                updateAirInputs({ cargoReadyHoursFromNow: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.handlingH')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={airInputs.handlingBufferHours}
              onChange={(e) =>
                updateAirInputs({ handlingBufferHours: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.cutoffH')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={airInputs.cutoffHoursFromNow}
              onChange={(e) =>
                updateAirInputs({ cutoffHoursFromNow: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.transitH')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={airInputs.transitHours}
              onChange={(e) => updateAirInputs({ transitHours: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
        </div>
      </div>

      {/* 4. AWB & Flight-Frequency Risk */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Radar size={13} className="text-sky-500" /> {t('airMode.flightRiskTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('airMode.serviceType')}</label>
            <select
              className={inputClass}
              value={airInputs.serviceType}
              onChange={(e) => updateAirInputs({ serviceType: e.target.value as 'belly' | 'freighter' })}
            >
              <option value="belly">{t('airMode.belly')}</option>
              <option value="freighter">{t('airMode.freighter')}</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>{t('airMode.flightsPerWeek')}</label>
            <input
              type="number"
              min={1}
              max={28}
              className={inputClass}
              value={airInputs.flightsPerWeek}
              onChange={(e) => updateAirInputs({ flightsPerWeek: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.hubConnections')}</label>
            <input
              type="number"
              min={0}
              max={4}
              className={inputClass}
              value={airInputs.hubConnections}
              onChange={(e) => updateAirInputs({ hubConnections: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.missProbPct')}</label>
            <input
              type="number"
              min={0}
              max={100}
              className={inputClass}
              value={airInputs.connectionMissProbPct}
              onChange={(e) =>
                updateAirInputs({
                  connectionMissProbPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                })
              }
            />
          </div>
        </div>
      </div>

      {/* 5. Fuel + Security Surcharges */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <DollarSign size={13} className="text-sky-500" /> {t('airMode.surchargeTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('airMode.baseRateKg', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.1}
              className={inputClass}
              value={airInputs.airRatePerKg}
              onChange={(e) => updateAirInputs({ airRatePerKg: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.fscKg', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.05}
              className={inputClass}
              value={airInputs.fuelSurchargePerKg}
              onChange={(e) =>
                updateAirInputs({ fuelSurchargePerKg: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.sscKg', { currency })}</label>
            <input
              type="number"
              min={0}
              step={0.05}
              className={inputClass}
              value={airInputs.securitySurchargePerKg}
              onChange={(e) =>
                updateAirInputs({ securitySurchargePerKg: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('airMode.awbFee', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={airInputs.awbFlatFee}
              onChange={(e) => updateAirInputs({ awbFlatFee: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
