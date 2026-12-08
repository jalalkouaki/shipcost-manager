import React, { useMemo, useState } from 'react';
import { Activity, Plus, Trash2, Upload, Wrench } from 'lucide-react';
import { useScenario } from '../context/ScenarioContext';
import type { AdditionalCharge, ShipmentEvent, TariffRule } from '../types';
import { findApplicableTariff, parseShipmentEvents } from '../utils/technicalLogistics';

const inputClass = 'w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs bg-white dark:bg-slate-950';

export const TechnicalLogisticsPanel: React.FC = () => {
  const { activeScenario, updateActiveScenario } = useScenario();
  const [profileId, setProfileId] = useState('');
  const [chargeName, setChargeName] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeBasis, setChargeBasis] = useState<AdditionalCharge['basis']>('per_shipment');
  const [rule, setRule] = useState({ hsCode: '', originCountry: '', importCountry: '', dutyRate: '', validFrom: new Date().toISOString().slice(0, 10), validTo: '', version: 'HS 2022 / national schedule', source: '' });
  const [eventError, setEventError] = useState('');
  const [formFeedback, setFormFeedback] = useState('');

  const profile = activeScenario?.profiles.find(item => item.id === profileId) || activeScenario?.profiles[0];
  const selectedTariff = useMemo(() => activeScenario ? findApplicableTariff(activeScenario.product, activeScenario.tariffRules || []) : undefined, [activeScenario]);
  if (!activeScenario) return null;

  const patchProduct = (patch: Record<string, string | number>) => updateActiveScenario({ ...activeScenario, product: { ...activeScenario.product, ...patch } });
  const patchProfile = (id: string, patch: Record<string, unknown>) => updateActiveScenario({ ...activeScenario, profiles: activeScenario.profiles.map(item => item.id === id ? { ...item, ...patch } : item) });
  const addCharge = () => {
    if (!profile || !chargeName.trim() || !Number.isFinite(Number(chargeAmount)) || Number(chargeAmount) < 0) return;
    if ((profile.accessorialCharges || []).length >= 100) { setFormFeedback('Each profile is limited to 100 accessorial charges.'); return; }
    const charge: AdditionalCharge = { id: crypto.randomUUID(), name: chargeName.trim().slice(0, 100), amount: Number(chargeAmount), basis: chargeBasis };
    patchProfile(profile.id, { accessorialCharges: [...(profile.accessorialCharges || []), charge] });
    setChargeName(''); setChargeAmount('');
  };
  const addTariff = () => {
    const dutyRate = Number(rule.dutyRate);
    if ((activeScenario.tariffRules || []).length >= 500) { setFormFeedback('A scenario is limited to 500 tariff rules.'); return; }
    if (!rule.hsCode.trim() || !rule.originCountry.trim() || !rule.importCountry.trim() || !rule.source.trim() || !rule.validFrom || !Number.isFinite(dutyRate) || dutyRate < 0 || dutyRate > 500) return;
    if (rule.validTo && rule.validTo < rule.validFrom) { setFormFeedback('Tariff end date must be on or after its effective date.'); return; }
    const item: TariffRule = { ...rule, id: crypto.randomUUID(), dutyRate, hsCode: rule.hsCode.replace(/\D/g, '').slice(0, 10), originCountry: rule.originCountry.trim().toUpperCase(), importCountry: rule.importCountry.trim().toUpperCase(), version: rule.version.trim(), source: rule.source.trim(), ...(rule.validTo ? {} : { validTo: undefined }) };
    updateActiveScenario({ ...activeScenario, tariffRules: [...(activeScenario.tariffRules || []), item] });
    setRule(previous => ({ ...previous, hsCode: '', dutyRate: '', source: '' }));
    setFormFeedback('Tariff rule added. Apply it only after verifying the official classification and rate.');
  };
  const applyTariff = () => {
    if (!selectedTariff) return;
    patchProduct({ dutyRate: selectedTariff.dutyRate, tariffVersion: selectedTariff.version, tariffSource: selectedTariff.source, importDate: activeScenario.product.importDate || new Date().toISOString().slice(0, 10) });
  };
  const importEvents = (file?: File) => {
    if (!file) return;
    if (file.size > 5_000_000) { setEventError('Shipment event files must be 5 MB or smaller.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const incoming = parseShipmentEvents(String(reader.result || ''));
        const merged = new Map((activeScenario.shipmentEvents || []).map(event => [event.id, event]));
        incoming.forEach(event => merged.set(event.id, event));
        updateActiveScenario({ ...activeScenario, shipmentEvents: [...merged.values()].sort((a, b) => Date.parse(a.eventTime) - Date.parse(b.eventTime)).slice(-500) });
        setEventError('');
      } catch (error) { setEventError(error instanceof Error ? error.message : 'Could not read shipment events.'); }
    };
    reader.onerror = () => setEventError('Could not read that file.');
    reader.readAsText(file);
  };
  const setEvents = (events: ShipmentEvent[]) => updateActiveScenario({ ...activeScenario, shipmentEvents: events });
  const events = activeScenario.shipmentEvents || [];
  const eventGroups = [...new Set(events.map(event => event.shipmentId || 'Unassigned reference'))].map(shipmentId => {
    const group = events.filter(event => (event.shipmentId || 'Unassigned reference') === shipmentId);
    const departure = group.find(event => /departure|departed|loaded on vessel|^DEPA$/i.test(event.eventType));
    const arrival = [...group].reverse().find(event => /arrival|arrived|discharged|^ARRI$/i.test(event.eventType));
    const elapsedDays = departure && arrival ? Math.max(0, (Date.parse(arrival.eventTime) - Date.parse(departure.eventTime)) / 86_400_000) : null;
    return { shipmentId, group, elapsedDays };
  });

  return (
    <details className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm mt-6">
      <summary className="cursor-pointer flex items-center gap-2 font-bold text-sm"><Wrench size={16} /> Technical logistics data</summary>
      <p className="text-xs text-slate-500 mt-2">Local inputs for route risk, costs, customs, packing, tracking events, and emissions factors. No live carrier or customs feed is connected.</p>
      {formFeedback && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-300">{formFeedback}</p>}

      <section className="mt-4 border-t pt-4 dark:border-slate-800">
        <h3 className="text-xs font-bold uppercase tracking-wide">Route delays, charge stack, and emissions</h3>
        {activeScenario.profiles.map(item => <div key={item.id} className="mt-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <button className="text-xs font-bold text-brand-600" onClick={() => setProfileId(item.id)}>{item.name}{profile?.id === item.id ? ' · selected' : ''}</button>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
            <label className="text-[10px]">Mode<select className={inputClass} value={item.mode || 'sea'} onChange={e => patchProfile(item.id, { mode: e.target.value })}><option value="sea">Sea</option><option value="road">Road</option><option value="rail">Rail</option><option value="air">Air</option></select></label>
            <label className="text-[10px]">Port delay days<input className={inputClass} type="number" min="0" value={item.portDelayDays ?? 0} onChange={e => patchProfile(item.id, { portDelayDays: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label className="text-[10px]">Port delay SD days<input className={inputClass} type="number" min="0" value={item.portDelayVarianceDays ?? 0} onChange={e => patchProfile(item.id, { portDelayVarianceDays: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label className="text-[10px]">Disruption buffer days<input className={inputClass} type="number" min="0" value={item.disruptionBufferDays ?? 0} onChange={e => patchProfile(item.id, { disruptionBufferDays: Math.max(0, Number(e.target.value) || 0) })} /></label>
            {item.type === 'fcl' && <>
              <label className="text-[10px]">Usable container volume, m³<input className={inputClass} type="number" min="0" value={item.volumeCapacityCbm ?? ''} onChange={e => patchProfile(item.id, { volumeCapacityCbm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
              <label className="text-[10px]">Payload limit, kg<input className={inputClass} type="number" min="0" value={item.maxPayloadKg ?? ''} onChange={e => patchProfile(item.id, { maxPayloadKg: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
              <label className="text-[10px]">Container inside length, cm<input className={inputClass} type="number" min="0" value={item.containerLengthCm ?? ''} onChange={e => patchProfile(item.id, { containerLengthCm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
              <label className="text-[10px]">Inside width, cm<input className={inputClass} type="number" min="0" value={item.containerWidthCm ?? ''} onChange={e => patchProfile(item.id, { containerWidthCm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
              <label className="text-[10px]">Inside height, cm<input className={inputClass} type="number" min="0" value={item.containerHeightCm ?? ''} onChange={e => patchProfile(item.id, { containerHeightCm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
            </>}
            {item.type === 'lcl' && <label className="text-[10px]">LCL rate per chargeable W/M<input className={inputClass} type="number" min="0" value={item.wmRatePerUnit ?? ''} onChange={e => patchProfile(item.id, { wmRatePerUnit: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>}
            <label className="text-[10px]">Emission factor, kg CO₂e/tonne-km<input className={inputClass} type="number" min="0" step="0.001" value={item.emissionsFactorKgPerTonneKm ?? ''} onChange={e => patchProfile(item.id, { emissionsFactorKgPerTonneKm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} /></label>
            <label className="text-[10px]">Factor source<input className={inputClass} value={item.emissionsFactorSource || ''} onChange={e => patchProfile(item.id, { emissionsFactorSource: e.target.value.slice(0, 200) })} placeholder="Carrier / GLEC dataset" /></label>
            <label className="text-[10px]">Method version<input className={inputClass} value={item.emissionsMethodVersion || ''} onChange={e => patchProfile(item.id, { emissionsMethodVersion: e.target.value.slice(0, 80) })} placeholder="e.g. GLEC v3.3" /></label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <input aria-label="Charge name" className={`${inputClass} max-w-48`} value={profile?.id === item.id ? chargeName : ''} onFocus={() => setProfileId(item.id)} onChange={e => setChargeName(e.target.value)} placeholder="Charge name" />
            <input aria-label="Charge amount" className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs bg-white dark:bg-slate-950" type="number" min="0" value={profile?.id === item.id ? chargeAmount : ''} onFocus={() => setProfileId(item.id)} onChange={e => setChargeAmount(e.target.value)} placeholder="Amount" />
            <select aria-label="Charge basis" className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs bg-white dark:bg-slate-950" value={chargeBasis} onChange={e => setChargeBasis(e.target.value as AdditionalCharge['basis'])}><option value="per_shipment">Per shipment</option><option value="per_unit">Per unit</option><option value="annual">Annual</option></select>
            <button className="rounded-lg bg-brand-600 text-white px-3 py-2 text-xs" onClick={addCharge}><Plus size={12} className="inline" /> Add charge</button>
          </div>
          <ul className="mt-2 space-y-1">{(item.accessorialCharges || []).map(charge => <li key={charge.id} className="flex justify-between text-xs"><span>{charge.name}: {charge.amount} ({charge.basis.replace('_', ' ')})</span><button aria-label={`Remove ${charge.name}`} onClick={() => patchProfile(item.id, { accessorialCharges: (item.accessorialCharges || []).filter(row => row.id !== charge.id) })}><Trash2 size={12} className="text-red-500" /></button></li>)}</ul>
        </div>)}
        <p className="text-[10px] text-slate-500 mt-2">FCL limits respect unit capacity, usable CBM, payload, and—when all carton/container dimensions are entered—best-fit axis-aligned carton orientation. It assumes identical rectangular cartons in a grid; it does not optimize mixed-SKU or irregular stacking. LCL chargeable W/M uses max(unit CBM, unit tonnes).</p>
      </section>

      <section className="mt-4 border-t pt-4 dark:border-slate-800">
        <h3 className="text-xs font-bold uppercase tracking-wide">Effective-dated tariff schedule</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
          <label className="text-[10px]">HS code<input className={inputClass} value={activeScenario.product.hsCode || ''} onChange={e => patchProduct({ hsCode: e.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="e.g. 610910" /></label>
          <label className="text-[10px]">Origin country code<input className={inputClass} value={activeScenario.product.countryOfOrigin || ''} onChange={e => patchProduct({ countryOfOrigin: e.target.value.toUpperCase().slice(0, 2) })} placeholder="CN" /></label>
          <label className="text-[10px]">Import country code<input className={inputClass} value={activeScenario.product.importCountry || ''} onChange={e => patchProduct({ importCountry: e.target.value.toUpperCase().slice(0, 2) })} placeholder="MA" /></label>
          <label className="text-[10px]">Import date<input className={inputClass} type="date" value={activeScenario.product.importDate || new Date().toISOString().slice(0, 10)} onChange={e => patchProduct({ importDate: e.target.value })} /></label>
          <label className="text-[10px]">Carton length, cm<input className={inputClass} type="number" min="0" value={activeScenario.product.cartonLengthCm ?? ''} onChange={e => patchProduct({ cartonLengthCm: e.target.value ? Math.max(0, Number(e.target.value)) : 0 })} /></label>
          <label className="text-[10px]">Carton width, cm<input className={inputClass} type="number" min="0" value={activeScenario.product.cartonWidthCm ?? ''} onChange={e => patchProduct({ cartonWidthCm: e.target.value ? Math.max(0, Number(e.target.value)) : 0 })} /></label>
          <label className="text-[10px]">Carton height, cm<input className={inputClass} type="number" min="0" value={activeScenario.product.cartonHeightCm ?? ''} onChange={e => patchProduct({ cartonHeightCm: e.target.value ? Math.max(0, Number(e.target.value)) : 0 })} /></label>
        </div>
        <p className="text-[10px] text-slate-500 mt-2">Estimated transit P50/P90 from configured lane and port-delay distributions: {activeScenario.profiles.map(item => { const mean = (item.leadTimeDays ?? (item.type === 'fcl' ? 35 : 42)) + (item.portDelayDays || 0) + (item.disruptionBufferDays || 0); const sd = Math.sqrt(Math.pow(item.leadTimeVarianceDays ?? (item.type === 'fcl' ? 6 : 8), 2) + Math.pow(item.portDelayVarianceDays || 0, 2)); return `${item.name}: ${mean.toFixed(0)}/${(mean + 1.282 * sd).toFixed(0)} days`; }).join(' · ') || 'add a freight profile'}. Estimates are normal-distribution planning outputs, not live ETAs.</p>
        {selectedTariff ? <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span>Matched rule: {selectedTariff.dutyRate}% · {selectedTariff.version} · {selectedTariff.source}</span><button onClick={applyTariff} className="rounded-lg bg-brand-600 px-3 py-1.5 text-white">Apply matched rate</button></div> : <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">No matching rule. Current manual duty rate remains in effect.</p>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
          <input aria-label="Tariff HS code" className={inputClass} value={rule.hsCode} onChange={e => setRule({ ...rule, hsCode: e.target.value })} placeholder="Rule HS code" />
          <input aria-label="Tariff origin" className={inputClass} value={rule.originCountry} onChange={e => setRule({ ...rule, originCountry: e.target.value })} placeholder="Origin ISO code" />
          <input aria-label="Tariff destination" className={inputClass} value={rule.importCountry} onChange={e => setRule({ ...rule, importCountry: e.target.value })} placeholder="Import ISO code" />
          <input aria-label="Tariff rate" className={inputClass} type="number" min="0" max="500" value={rule.dutyRate} onChange={e => setRule({ ...rule, dutyRate: e.target.value })} placeholder="Duty %" />
          <input aria-label="Tariff effective from" className={inputClass} type="date" value={rule.validFrom} onChange={e => setRule({ ...rule, validFrom: e.target.value })} />
          <input aria-label="Tariff effective to" className={inputClass} type="date" value={rule.validTo} onChange={e => setRule({ ...rule, validTo: e.target.value })} />
          <input aria-label="Tariff version" className={inputClass} value={rule.version} onChange={e => setRule({ ...rule, version: e.target.value })} placeholder="Schedule version" />
          <input aria-label="Tariff source" className={inputClass} value={rule.source} onChange={e => setRule({ ...rule, source: e.target.value })} placeholder="Official source URL / reference" />
        </div>
        <button onClick={addTariff} className="mt-2 rounded-lg bg-brand-600 px-3 py-2 text-xs text-white"><Plus size={12} className="inline" /> Add tariff rule</button>
        <ul className="mt-2 space-y-1">{(activeScenario.tariffRules || []).map(item => <li key={item.id} className="flex justify-between gap-2 text-[11px]"><span>{item.hsCode} · {item.originCountry} → {item.importCountry} · {item.dutyRate}% · {item.validFrom}–{item.validTo || 'open'} · {item.version}</span><button aria-label={`Remove tariff ${item.hsCode}`} onClick={() => updateActiveScenario({ ...activeScenario, tariffRules: (activeScenario.tariffRules || []).filter(row => row.id !== item.id) })}><Trash2 size={12} className="text-red-500" /></button></li>)}</ul>
        <p className="text-[10px] text-slate-500 mt-2">Rules are user-maintained; they are not connected to customs data. A matching national rule is applied only when you press the button. Verify classification, preference eligibility, and customs valuation with the destination authority.</p>
      </section>

      <section className="mt-4 border-t pt-4 dark:border-slate-800">
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="text-xs font-bold uppercase tracking-wide">Shipment events</h3><p className="text-[10px] text-slate-500 mt-1">Import normalized DCSA event JSON; records are deduplicated by event ID. Live carrier API access is not configured.</p></div><label className="cursor-pointer rounded-lg border px-3 py-2 text-xs"><Upload size={12} className="inline" /> Import JSON<input className="hidden" type="file" accept="application/json,.json" onChange={e => importEvents(e.target.files?.[0])} /></label></div>
        {eventError && <p role="alert" className="text-xs text-red-600 mt-2">{eventError}</p>}
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><Activity size={13} /> {events.length} events</div>
        <ul className="mt-2 max-h-48 overflow-auto space-y-2">{eventGroups.map(group => <li key={group.shipmentId} className="border-b border-slate-100 dark:border-slate-800 py-1"><p className="text-[10px] font-bold">Reference: {group.shipmentId}{group.elapsedDays !== null && ` · Observed transit ${group.elapsedDays.toFixed(1)} days`}</p>{[...group.group].reverse().map(event => <div key={event.id} className="flex justify-between gap-2 text-[11px] py-1"><span>{new Date(event.eventTime).toLocaleString()} · {event.eventType} · {event.location || 'Location unavailable'} {event.carrier && `· ${event.carrier}`}</span><button aria-label={`Remove event ${event.id}`} onClick={() => setEvents(events.filter(item => item.id !== event.id))}><Trash2 size={12} className="text-red-500" /></button></div>)}</li>)}</ul>
      </section>
    </details>
  );
};
