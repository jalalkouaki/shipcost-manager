import type { ProductBase, ShipmentEvent, ShippingProfile, TariffRule } from '../types/index.ts';

export function findApplicableTariff(product: ProductBase, rules: TariffRule[], date = product.importDate || new Date().toISOString().slice(0, 10)): TariffRule | undefined {
  const hs = (product.hsCode || '').replace(/\D/g, '');
  if (!hs) return undefined;
  return rules
    .filter(rule => {
      const ruleHs = rule.hsCode.replace(/\D/g, '');
      return hs.startsWith(ruleHs) && rule.originCountry.toUpperCase() === (product.countryOfOrigin || '').toUpperCase() &&
        rule.importCountry.toUpperCase() === (product.importCountry || '').toUpperCase() &&
        rule.validFrom <= date && (!rule.validTo || rule.validTo >= date);
    })
    .sort((a, b) => b.hsCode.replace(/\D/g, '').length - a.hsCode.replace(/\D/g, '').length || b.validFrom.localeCompare(a.validFrom))[0];
}

export function parseShipmentEvents(json: string): ShipmentEvent[] {
  const data: unknown = JSON.parse(json);
  const records = Array.isArray(data) ? data : (data && typeof data === 'object' && Array.isArray((data as { events?: unknown }).events) ? (data as { events: unknown[] }).events : [data]);
  if (records.length > 500) throw new Error('Import no more than 500 shipment events at a time.');
  return records.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error(`Event ${index + 1} is not an object.`);
    const row = raw as Record<string, unknown>;
    const eventTime = String(row.eventTime ?? row.eventDateTime ?? row.eventDate ?? '');
    const eventType = String(row.transportEventTypeCode ?? row.description ?? row.eventType ?? '');
    if (!eventType || !Number.isFinite(Date.parse(eventTime))) throw new Error(`Event ${index + 1} needs a recognized event type and valid event time.`);
    const rawLocation = row.eventLocation ?? row.location ?? (row.transportCall && typeof row.transportCall === 'object' ? (row.transportCall as Record<string, unknown>).location : undefined);
    const location = rawLocation && typeof rawLocation === 'object' ? String((rawLocation as Record<string, unknown>).locationName ?? (rawLocation as Record<string, unknown>).name ?? '') : String(rawLocation ?? '');
    const rawReference = row.shipmentId ?? row.transportDocumentReference ?? row.equipmentReference ?? row.bookingReference ?? '';
    return {
      id: String(row.id ?? row.eventID ?? `${Date.parse(eventTime)}-${index}`),
      shipmentId: typeof rawReference === 'string' ? rawReference : '',
      eventType,
      eventTime: new Date(eventTime).toISOString(),
      location,
      vessel: String(row.vessel ?? (row.transportCall && typeof row.transportCall === 'object' ? (row.transportCall as Record<string, unknown>).vesselName ?? '' : '')),
      voyage: String(row.voyage ?? ''),
      carrier: String(row.carrier ?? ''),
      source: 'DCSA event import',
    };
  }).sort((a, b) => Date.parse(a.eventTime) - Date.parse(b.eventTime));
}

export function cartonVolumeCbm(product: ProductBase): number {
  if (product.cartonLengthCm && product.cartonWidthCm && product.cartonHeightCm) {
    return product.cartonLengthCm * product.cartonWidthCm * product.cartonHeightCm / 1_000_000;
  }
  return product.cbm ?? 0.04;
}

export function chargeableWm(product: ProductBase): number {
  return Math.max(cartonVolumeCbm(product), (product.weightKg ?? 2) / 1_000);
}

export function maxGridFitUnits(product: ProductBase, profile: ShippingProfile): number | undefined {
  if (!profile.containerLengthCm || !profile.containerWidthCm || !profile.containerHeightCm || !product.cartonLengthCm || !product.cartonWidthCm || !product.cartonHeightCm) return undefined;
  const box = [product.cartonLengthCm, product.cartonWidthCm, product.cartonHeightCm];
  const container = [profile.containerLengthCm, profile.containerWidthCm, profile.containerHeightCm];
  const orientations = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ];
  return Math.max(...orientations.map(orientation => orientation.reduce((count, dimension, index) => count * Math.floor(container[index] / box[dimension]), 1)));
}
