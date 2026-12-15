import React from 'react';
import { useTranslation } from 'react-i18next';
import { Anchor, Clock, Container, DollarSign, Scale } from 'lucide-react';
import { useScenario } from '../../context/useScenario';
import { CONTAINER_SPECS, WATER_PORT_PAIRS } from '../../utils/modeCalculations';

const inputClass =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 outline-none';
const labelClass = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1';

export const WaterModeControls: React.FC = () => {
  const { t } = useTranslation();
  const { activeScenario, waterInputs, updateWaterInputs, settings } = useScenario();
  if (!activeScenario) return null;

  const currency = settings.currency || 'MAD';

  const handlePortPairChange = (pairId: string) => {
    const preset = WATER_PORT_PAIRS.find((p) => p.id === pairId);
    if (!preset) return;
    updateWaterInputs({
      portPairId: pairId,
      blankSailingProbPct: preset.defaultBlankSailingProbPct,
      congestionBufferDays: preset.defaultCongestionDays,
    });
  };

  const syncDatesFromEvents = () => {
    const events = activeScenario.shipmentEvents || [];
    const arrival = events.find((e) => /arrival|arrived|discharged|^ARRI$/i.test(e.eventType));
    const departure = [...events]
      .reverse()
      .find((e) => /gate|empty|return|departure|^DEPA$/i.test(e.eventType));
    if (arrival || departure) {
      updateWaterInputs({
        arrivalDate: arrival ? arrival.eventTime.slice(0, 10) : waterInputs.arrivalDate,
        gateOutDate: departure ? departure.eventTime.slice(0, 10) : waterInputs.gateOutDate,
      });
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400">
          <Anchor size={18} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {t('waterMode.controlsTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('waterMode.subtitle')}</p>
        </div>
      </div>

      {/* 1. D&D Clock */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Clock size={13} className="text-brand-500" /> {t('waterMode.ddTitle')}
          </span>
          {(activeScenario.shipmentEvents?.length || 0) > 0 && (
            <button
              type="button"
              onClick={syncDatesFromEvents}
              className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
            >
              {t('waterMode.syncEvents')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('waterMode.freeDays')}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={waterInputs.freeDays}
              onChange={(e) => updateWaterInputs({ freeDays: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.dailyRate', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={waterInputs.dailyDemurrageRate}
              onChange={(e) =>
                updateWaterInputs({ dailyDemurrageRate: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.arrivalDate')}</label>
            <input
              type="date"
              className={inputClass}
              value={waterInputs.arrivalDate}
              onChange={(e) => updateWaterInputs({ arrivalDate: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.gateOutDate')}</label>
            <input
              type="date"
              className={inputClass}
              value={waterInputs.gateOutDate}
              onChange={(e) => updateWaterInputs({ gateOutDate: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* 2 & 3. LCL/FCL Break-even & Container VGM */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Scale size={13} className="text-brand-500" /> {t('waterMode.breakEvenTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('waterMode.shipmentUnits')}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={waterInputs.shipmentUnits}
              onChange={(e) =>
                updateWaterInputs({ shipmentUnits: Math.max(1, Math.round(Number(e.target.value) || 1)) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.lclRateWm', { currency })}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={waterInputs.lclRatePerWm}
              onChange={(e) => updateWaterInputs({ lclRatePerWm: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.lclFixed', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={waterInputs.lclFixedFee}
              onChange={(e) => updateWaterInputs({ lclFixedFee: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.fclCost', { currency })}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={waterInputs.fclContainerCost}
              onChange={(e) =>
                updateWaterInputs({ fclContainerCost: Math.max(1, Number(e.target.value) || 1) })
              }
            />
          </div>
          <div className="col-span-2">
            <label className={labelClass}>
              <Container size={12} className="inline me-1 text-brand-500" />
              {t('waterMode.vgmTitle')}
            </label>
            <select
              className={inputClass}
              value={waterInputs.containerType}
              onChange={(e) =>
                updateWaterInputs({ containerType: e.target.value as '20ft' | '40ft' | '40ft_hc' })
              }
            >
              {Object.entries(CONTAINER_SPECS).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label} ({item.cbm} m³ / {item.maxPayloadKg.toLocaleString()} kg)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4. Port-Pair & Disruption Buffer */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Anchor size={13} className="text-brand-500" /> {t('waterMode.portPairTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className={labelClass}>{t('waterMode.portPairLabel')}</label>
            <select
              className={inputClass}
              value={waterInputs.portPairId}
              onChange={(e) => handlePortPairChange(e.target.value)}
            >
              {WATER_PORT_PAIRS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.baseTransitDays}d)
                </option>
              ))}
            </select>
          </div>
          {waterInputs.portPairId === 'custom' && (
            <div className="col-span-2">
              <label className={labelClass}>{t('waterMode.baseTransitDays')}</label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={waterInputs.customTransitDays}
                onChange={(e) =>
                  updateWaterInputs({ customTransitDays: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </div>
          )}
          <div>
            <label className={labelClass}>{t('waterMode.blankSailingProb')}</label>
            <input
              type="number"
              min={0}
              max={100}
              className={inputClass}
              value={waterInputs.blankSailingProbPct}
              onChange={(e) =>
                updateWaterInputs({
                  blankSailingProbPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.congestionBuffer')}</label>
            <input
              type="number"
              min={0}
              step={0.5}
              className={inputClass}
              value={waterInputs.congestionBufferDays}
              onChange={(e) =>
                updateWaterInputs({ congestionBufferDays: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
        </div>
      </div>

      {/* 5. Surcharges & CFS Cut-Off */}
      <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <DollarSign size={13} className="text-brand-500" /> {t('waterMode.surchargeTitle')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>{t('waterMode.bafCharge', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={waterInputs.bafCharge}
              onChange={(e) => updateWaterInputs({ bafCharge: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.cafPct')}</label>
            <input
              type="number"
              min={0}
              step={0.5}
              className={inputClass}
              value={waterInputs.cafPct}
              onChange={(e) => updateWaterInputs({ cafPct: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.peakSeason', { currency })}</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={waterInputs.peakSeasonSurcharge}
              onChange={(e) =>
                updateWaterInputs({ peakSeasonSurcharge: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelClass}>{t('waterMode.cfsCutoffHours')}</label>
            <input
              type="number"
              className={inputClass}
              value={waterInputs.cfsCutoffHoursRemaining}
              onChange={(e) => updateWaterInputs({ cfsCutoffHoursRemaining: Number(e.target.value) || 0 })}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
