import { ASSUMPTION_FIELDS, type Scenario } from '../types/index.ts';

export const MAX_ASSUMPTION_SOURCES = 250;
export const MAX_AUDIT_ENTRIES = 1_000;
export const MAX_QUOTE_HISTORY = 500;
export const MAX_TARIFF_RULES = 500;
export const MAX_SHIPMENT_EVENTS = 500;
export const MAX_DEMURRAGE_CASES = 100;
export const MAX_COMPLIANCE_DOCUMENTS = 200;
export const CURRENT_SCHEMA_VERSION = 2;
const MAX_SOURCE_TITLE = 120;
const MAX_SOURCE_NOTES = 1_000;
const MAX_SOURCE_URL = 2_048;

export function migrateScenario(input: Scenario): Scenario {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  // Preserve newer payloads byte-for-byte so validation can reject them. Never
  // reinterpret a schema this version of the app does not understand.
  if (input.schemaVersion !== undefined && (!Number.isInteger(input.schemaVersion) || input.schemaVersion < 1 || input.schemaVersion > CURRENT_SCHEMA_VERSION)) return input;
  const rawProduct = input.product && typeof input.product === 'object' && !Array.isArray(input.product)
    ? input.product
    : ({} as Scenario['product']);
  const sources = Array.isArray(input.sources) ? input.sources
    .filter(source => source && typeof source.id === 'string' && typeof source.title === 'string' && typeof source.url === 'string' && isSafeHttpUrl(source.url))
    .slice(-MAX_ASSUMPTION_SOURCES)
    .map(source => ({
      ...source,
      title: source.title.trim().slice(0, MAX_SOURCE_TITLE),
      url: source.url.trim().slice(0, MAX_SOURCE_URL),
      notes: typeof source.notes === 'string' ? source.notes.slice(0, MAX_SOURCE_NOTES) : '',
      addedAt: isDateString(source.addedAt) ? source.addedAt : '',
      assumption: isAssumptionField(source.assumption) ? source.assumption : 'General',
    }))
      .filter(source => source.title.length > 0 && source.url.length <= MAX_SOURCE_URL && isSafeHttpUrl(source.url)) : [];
  const quoteHistory = Array.isArray(input.quoteHistory) ? input.quoteHistory
    .filter(quote => quote && typeof quote.id === 'string' && typeof quote.supplier === 'string' && ['FOB', 'CIF', 'DDP'].includes(quote.term) && Number.isFinite(quote.unitPrice) && quote.unitPrice > 0 && (!quote.sourceUrl || isSafeHttpUrl(quote.sourceUrl)) && isDateString(quote.capturedAt) && (!quote.validUntil || isDateString(quote.validUntil)))
    .slice(-MAX_QUOTE_HISTORY) : [];
  const auditLog = Array.isArray(input.auditLog) ? input.auditLog
    .filter(entry => entry && typeof entry.id === 'string' && typeof entry.action === 'string' && typeof entry.detail === 'string' && isDateString(entry.at))
    .slice(-MAX_AUDIT_ENTRIES) : [];
  const profiles = Array.isArray(input.profiles) ? input.profiles
    .filter(profile => profile && typeof profile === 'object')
    .map(profile => ({
    ...profile,
    accessorialCharges: Array.isArray(profile.accessorialCharges) ? profile.accessorialCharges
      .filter(charge => charge && typeof charge.id === 'string' && typeof charge.name === 'string' && Number.isFinite(charge.amount) && charge.amount >= 0 && ['per_shipment', 'per_unit', 'annual'].includes(charge.basis))
      .slice(0, 100) : [],
  })) : [];
  const tariffRules = Array.isArray(input.tariffRules) ? input.tariffRules
    .filter(rule => rule && typeof rule.id === 'string' && typeof rule.hsCode === 'string' && typeof rule.originCountry === 'string' && typeof rule.importCountry === 'string' && Number.isFinite(rule.dutyRate) && rule.dutyRate >= 0 && rule.dutyRate <= 500 && isDateString(rule.validFrom) && (!rule.validTo || isDateString(rule.validTo)) && typeof rule.version === 'string' && typeof rule.source === 'string')
    .slice(-MAX_TARIFF_RULES) : [];
  const shipmentEvents = Array.isArray(input.shipmentEvents) ? input.shipmentEvents
    .filter(event => event && typeof event.id === 'string' && typeof event.eventType === 'string' && isDateString(event.eventTime) && typeof event.source === 'string')
    .slice(-MAX_SHIPMENT_EVENTS) : [];
  const demurrageCases = Array.isArray(input.demurrageCases) ? input.demurrageCases
    .filter(item => item && typeof item.id === 'string' && typeof item.shipmentRef === 'string')
    .slice(-MAX_DEMURRAGE_CASES) : [];
  const complianceDocuments = Array.isArray(input.complianceDocuments) ? input.complianceDocuments
    .filter(doc => doc && typeof doc.id === 'string' && typeof doc.name === 'string' && (!doc.evidenceUrl || isSafeHttpUrl(doc.evidenceUrl)))
    .slice(-MAX_COMPLIANCE_DOCUMENTS) : [];
  const {
    secondarySkus: _removedSecondarySkus,
    incotermQuotes: _removedIncotermQuotes,
    ...cleanInput
  } = input as Scenario & { secondarySkus?: unknown; incotermQuotes?: unknown };
  return {
    ...cleanInput,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    product: { ...rawProduct, demandCvPct: rawProduct.demandCvPct ?? 20 },
    profiles,
    sources,
    quoteHistory,
    auditLog,
    tariffRules,
    shipmentEvents,
    demurrageCases,
    complianceDocuments,
  };
}

export function validateScenario(scenario: Scenario): string[] {
  const errors: string[] = [];
  if (scenario.schemaVersion !== undefined && (!Number.isInteger(scenario.schemaVersion) || scenario.schemaVersion < 1)) errors.push('This scenario has an invalid schema version.');
  if (scenario.schemaVersion !== undefined && scenario.schemaVersion > CURRENT_SCHEMA_VERSION) errors.push('This scenario was saved by a newer application version. Update the app before importing it.');
  const p = scenario.product;
  const finiteNonNegative = (value: number | undefined) => value === undefined || (Number.isFinite(value) && value >= 0);
  if (!scenario.name.trim()) errors.push('Scenario name is required.');
  if (!Number.isFinite(p.unitCost) || p.unitCost <= 0) errors.push('Unit cost must be greater than zero.');
  if (!Number.isFinite(p.annualDemand) || p.annualDemand <= 0) errors.push('Annual demand must be greater than zero.');
  if (!finiteNonNegative(p.dutyRate) || (p.dutyRate ?? 0) > 500) errors.push('Duty rate must be between 0 and 500%.');
  if (!Number.isFinite(p.holdingRate) || p.holdingRate <= 0 || p.holdingRate > 100) errors.push('Holding rate must be greater than zero and no more than 100%.');
  if (!finiteNonNegative(p.safetyStock)) errors.push('Safety stock cannot be negative.');
  if (!Number.isFinite(p.weightKg ?? 2) || (p.weightKg ?? 2) <= 0) errors.push('Unit weight must be greater than zero.');
  if (!Number.isFinite(p.cbm ?? 0.04) || (p.cbm ?? 0.04) <= 0) errors.push('Unit volume must be greater than zero.');
  if (!finiteNonNegative(p.demandCvPct) || (p.demandCvPct ?? 20) > 300) errors.push('Demand variability must be between 0 and 300%.');
  const dimensions = [p.cartonLengthCm, p.cartonWidthCm, p.cartonHeightCm];
  if (dimensions.some(value => value !== undefined) && dimensions.some(value => !Number.isFinite(value) || (value ?? 0) <= 0)) errors.push('Carton dimensions must all be greater than zero when used.');
  if (scenario.profiles.length === 0) errors.push('Add at least one shipping profile.');
  for (const profile of scenario.profiles) {
    if (!profile.name.trim()) errors.push('Every shipping profile needs a name.');
    if (profile.type === 'lcl') {
      if (!finiteNonNegative(profile.fixedHandling) || !finiteNonNegative(profile.variablePerUnit)) errors.push(`${profile.name}: LCL charges cannot be negative.`);
      const hasConfiguredFreight = (profile.fixedHandling || 0) > 0
        || (profile.variablePerUnit || 0) > 0
        || (profile.wmRatePerUnit || 0) > 0
        || (profile.accessorialCharges || []).some(charge => Number.isFinite(charge?.amount) && charge.amount > 0);
      if (!hasConfiguredFreight) errors.push(`${profile.name}: configure a positive freight rate or landed charge before running optimization.`);
    } else if (!Number.isFinite(profile.containerCost) || profile.containerCost <= 0 || !Number.isFinite(profile.capacity) || profile.capacity <= 0) {
      errors.push(`${profile.name}: FCL container cost and unit capacity must be greater than zero.`);
    }
    if (!finiteNonNegative(profile.distanceKm) || (profile.distanceKm ?? 1) <= 0) errors.push(`${profile.name}: trade lane distance must be greater than zero.`);
    if (!finiteNonNegative(profile.leadTimeDays) || (profile.leadTimeDays ?? 1) <= 0) errors.push(`${profile.name}: lead time must be greater than zero.`);
    if (!finiteNonNegative(profile.leadTimeVarianceDays)) errors.push(`${profile.name}: lead time standard deviation cannot be negative.`);
    for (const [label, value] of [['port delay', profile.portDelayDays], ['port delay standard deviation', profile.portDelayVarianceDays], ['disruption buffer', profile.disruptionBufferDays], ['usable container volume', profile.volumeCapacityCbm], ['payload limit', profile.maxPayloadKg], ['LCL W/M rate', profile.wmRatePerUnit], ['emissions factor', profile.emissionsFactorKgPerTonneKm]] as const) {
      if (!finiteNonNegative(value)) errors.push(`${profile.name}: ${label} cannot be negative.`);
    }
    for (const charge of profile.accessorialCharges || []) {
      if (!charge || !charge.name.trim() || !Number.isFinite(charge.amount) || charge.amount < 0 || !['per_shipment', 'per_unit', 'annual'].includes(charge.basis)) errors.push(`${profile.name}: landed-cost charges need a name, non-negative amount, and valid basis.`);
    }
    if ((profile.accessorialCharges || []).length > 100) errors.push(`${profile.name}: no more than 100 charges are allowed.`);
  }
  if (p.priceBreaks !== undefined && !Array.isArray(p.priceBreaks)) errors.push('Price breaks must be a list.');
  const tiers = [...(Array.isArray(p.priceBreaks) ? p.priceBreaks : [])].sort((a, b) => (a?.minQty ?? 0) - (b?.minQty ?? 0));
  for (let i = 0; i < tiers.length; i++) {
    if (!tiers[i] || !Number.isInteger(tiers[i].minQty) || tiers[i].minQty <= 0 || !Number.isFinite(tiers[i].unitCost) || tiers[i].unitCost <= 0) errors.push('Price breaks need positive integer quantities and positive unit prices.');
    if (i > 0 && tiers[i]?.minQty === tiers[i - 1]?.minQty) errors.push('Price break quantities must be unique.');
  }
  for (const source of scenario.sources || []) {
    if (!source || typeof source.title !== 'string' || !source.title.trim() || source.title.length > MAX_SOURCE_TITLE || typeof source.url !== 'string' || source.url.length > MAX_SOURCE_URL || !isSafeHttpUrl(source.url)) errors.push('Assumption sources need a short title and a safe HTTP or HTTPS URL.');
    if (source && (typeof source.notes !== 'string' || source.notes.length > MAX_SOURCE_NOTES)) errors.push('Assumption source notes must be 1,000 characters or fewer.');
    if (source?.addedAt && !isDateString(source.addedAt)) errors.push('Assumption source dates must be valid.');
    if (source && !isAssumptionField(source.assumption)) errors.push('Choose a valid assumption field for every source.');
  }
  if ((scenario.sources || []).length > MAX_ASSUMPTION_SOURCES) errors.push(`A scenario can include at most ${MAX_ASSUMPTION_SOURCES} assumption sources.`);
  if ((scenario.auditLog || []).length > MAX_AUDIT_ENTRIES) errors.push(`A scenario can include at most ${MAX_AUDIT_ENTRIES} activity entries.`);
  for (const quote of scenario.quoteHistory || []) {
    if (!quote || !Number.isFinite(quote.unitPrice) || quote.unitPrice <= 0) errors.push('Quote history contains an invalid unit price.');
    if (quote?.sourceUrl && !isSafeHttpUrl(quote.sourceUrl)) errors.push('Quote source URLs must use safe HTTP or HTTPS URLs.');
    if (quote && (!quote.capturedAt || !isDateString(quote.capturedAt))) errors.push('Quote capture dates must be valid.');
    if (quote?.validUntil && !isDateString(quote.validUntil)) errors.push('Quote expiry dates must be valid.');
    if (quote && (quote.supplier.length > 120 || quote.deliveryPoint.length > 200 || quote.notes.length > 1_000 || quote.sourceUrl.length > MAX_SOURCE_URL)) errors.push('Quote details exceed the supported field lengths.');
  }
  if ((scenario.quoteHistory || []).length > MAX_QUOTE_HISTORY) errors.push(`A scenario can include at most ${MAX_QUOTE_HISTORY} quotes.`);
  for (const rule of scenario.tariffRules || []) {
    if (!rule || !/^\d{2,10}$/.test(rule.hsCode) || !rule.originCountry.trim() || !rule.importCountry.trim() || !Number.isFinite(rule.dutyRate) || rule.dutyRate < 0 || rule.dutyRate > 500 || !isDateString(rule.validFrom) || (rule.validTo && !isDateString(rule.validTo)) || !rule.version.trim() || !rule.source.trim()) errors.push('Tariff rules need a valid HS code, countries, rate, effective dates, version, and source.');
  }
  if ((scenario.tariffRules || []).length > MAX_TARIFF_RULES) errors.push(`A scenario can include at most ${MAX_TARIFF_RULES} tariff rules.`);
  for (const event of scenario.shipmentEvents || []) if (!event || !event.id || !event.eventType || !isDateString(event.eventTime)) errors.push('Shipment events need a type and valid timestamp.');
  if ((scenario.shipmentEvents || []).length > MAX_SHIPMENT_EVENTS) errors.push(`A scenario can include at most ${MAX_SHIPMENT_EVENTS} shipment events.`);
  if ((scenario.demurrageCases || []).length > MAX_DEMURRAGE_CASES) errors.push(`A scenario can include at most ${MAX_DEMURRAGE_CASES} demurrage evidence packs.`);
  for (const doc of scenario.complianceDocuments || []) {
    if (doc?.evidenceUrl && !isSafeHttpUrl(doc.evidenceUrl)) errors.push('Compliance document evidence URLs must use safe HTTP or HTTPS URLs.');
  }
  if ((scenario.complianceDocuments || []).length > MAX_COMPLIANCE_DOCUMENTS) errors.push(`A scenario can include at most ${MAX_COMPLIANCE_DOCUMENTS} compliance documents.`);
  return [...new Set(errors)];
}

function isAssumptionField(value: unknown): value is (typeof ASSUMPTION_FIELDS)[number] {
  return typeof value === 'string' && (ASSUMPTION_FIELDS as readonly string[]).includes(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value));
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return value.length <= MAX_SOURCE_URL && ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch { return false; }
}
