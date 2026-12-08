import type { Scenario } from '../types';

export function migrateScenario(input: Scenario): Scenario {
  const sources = Array.isArray(input.sources) ? input.sources.filter(source => source && typeof source.id === 'string' && typeof source.title === 'string' && typeof source.url === 'string' && isHttpUrl(source.url)) : [];
  const quoteHistory = Array.isArray(input.quoteHistory) ? input.quoteHistory.filter(quote => quote && typeof quote.id === 'string' && typeof quote.supplier === 'string' && ['FOB', 'CIF', 'DDP'].includes(quote.term) && Number.isFinite(quote.unitPrice) && (!quote.sourceUrl || isHttpUrl(quote.sourceUrl))) : [];
  const auditLog = Array.isArray(input.auditLog) ? input.auditLog.filter(entry => entry && typeof entry.id === 'string' && typeof entry.action === 'string' && typeof entry.detail === 'string') : [];
  return {
    ...input,
    schemaVersion: 2,
    product: { ...input.product, demandCvPct: input.product.demandCvPct ?? 20 },
    sources,
    quoteHistory,
    auditLog,
  };
}

export function validateScenario(scenario: Scenario): string[] {
  const errors: string[] = [];
  if (scenario.schemaVersion !== undefined && scenario.schemaVersion > 2) errors.push('This scenario was saved by a newer application version. Update the app before importing it.');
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
  if (scenario.profiles.length === 0) errors.push('Add at least one shipping profile.');
  for (const profile of scenario.profiles) {
    if (!profile.name.trim()) errors.push('Every shipping profile needs a name.');
    if (profile.type === 'lcl') {
      if (!finiteNonNegative(profile.fixedHandling) || !finiteNonNegative(profile.variablePerUnit)) errors.push(`${profile.name}: LCL charges cannot be negative.`);
    } else if (!Number.isFinite(profile.containerCost) || profile.containerCost <= 0 || !Number.isFinite(profile.capacity) || profile.capacity <= 0) {
      errors.push(`${profile.name}: FCL container cost and unit capacity must be greater than zero.`);
    }
    if (!finiteNonNegative(profile.distanceKm) || (profile.distanceKm ?? 1) <= 0) errors.push(`${profile.name}: trade lane distance must be greater than zero.`);
    if (!finiteNonNegative(profile.leadTimeDays) || (profile.leadTimeDays ?? 1) <= 0) errors.push(`${profile.name}: lead time must be greater than zero.`);
    if (!finiteNonNegative(profile.leadTimeVarianceDays)) errors.push(`${profile.name}: lead time standard deviation cannot be negative.`);
  }
  if (p.priceBreaks !== undefined && !Array.isArray(p.priceBreaks)) errors.push('Price breaks must be a list.');
  const tiers = [...(Array.isArray(p.priceBreaks) ? p.priceBreaks : [])].sort((a, b) => (a?.minQty ?? 0) - (b?.minQty ?? 0));
  for (let i = 0; i < tiers.length; i++) {
    if (!tiers[i] || !Number.isInteger(tiers[i].minQty) || tiers[i].minQty <= 0 || !Number.isFinite(tiers[i].unitCost) || tiers[i].unitCost <= 0) errors.push('Price breaks need positive integer quantities and positive unit prices.');
    if (i > 0 && tiers[i]?.minQty === tiers[i - 1]?.minQty) errors.push('Price break quantities must be unique.');
  }
  for (const source of scenario.sources || []) {
    if (!source || typeof source.title !== 'string' || typeof source.url !== 'string' || !isHttpUrl(source.url)) errors.push('Assumption sources must have a title and an HTTP or HTTPS URL.');
  }
  for (const quote of scenario.quoteHistory || []) {
    if (!quote || !Number.isFinite(quote.unitPrice) || quote.unitPrice < 0) errors.push('Quote history contains an invalid unit price.');
    if (quote?.sourceUrl && !isHttpUrl(quote.sourceUrl)) errors.push('Quote source URLs must use HTTP or HTTPS.');
  }
  return [...new Set(errors)];
}

function isHttpUrl(value: string): boolean {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}
