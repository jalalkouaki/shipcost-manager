import type {
  ProductBase,
  ShippingProfile,
  OptimizationResult,
  CostCurvePoint,
  LCLProfile,
  FCLProfile,
  CarbonMetrics,
  StockoutMetrics
} from '../types';
import { maxGridFitUnits } from './technicalLogistics.ts';

/**
 * Rounds currency amounts to 2 decimal places to prevent IEEE 754 float drift.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const rounded = Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Returns the effective base unit cost at order quantity q based on price breaks.
 */
export function getUnitCostForQ(q: number, product: ProductBase): number {
  if (!product.priceBreaks || product.priceBreaks.length === 0) {
    return product.unitCost;
  }

  // Sort tiers ascending by minQty
  const sortedTiers = [...product.priceBreaks].sort((a, b) => a.minQty - b.minQty);
  let appliedCost = product.unitCost;

  for (const tier of sortedTiers) {
    if (q >= tier.minQty) {
      appliedCost = tier.unitCost;
    }
  }

  return appliedCost;
}

export function calculateTotalCost(
  q: number,
  profile: ShippingProfile,
  product: ProductBase,
  adjustedDemand?: number
): Omit<CostCurvePoint, 'q'> {
  const d = adjustedDemand ?? product.annualDemand;
  const baseCost = getUnitCostForQ(q, product);
  const effectiveLandedCost = baseCost * (1 + (product.dutyRate || 0) / 100);
  const h = product.holdingRate / 100;
  const ss = product.safetyStock;

  if (d === 0 || q <= 0) {
    return { shippingCost: 0, accessorialChargesCost: 0, holdingCost: 0, purchaseCost: 0, totalCost: 0, unitCostAtQ: roundCurrency(baseCost) };
  }

  let shippingCost = 0;

  if (profile.type === 'lcl') {
    const lcl = profile as LCLProfile;
    shippingCost = (d / q) * lcl.fixedHandling + (profile.wmRatePerUnit ? 0 : d * lcl.variablePerUnit);
    const volume = product.cartonLengthCm && product.cartonWidthCm && product.cartonHeightCm
      ? product.cartonLengthCm * product.cartonWidthCm * product.cartonHeightCm / 1_000_000
      : (product.cbm ?? 0.04);
    if (profile.wmRatePerUnit && profile.wmRatePerUnit > 0) {
      const chargeableWm = Math.max(volume, (product.weightKg ?? 2) / 1_000);
      shippingCost += d * chargeableWm * profile.wmRatePerUnit;
    }
  } else if (profile.type === 'fcl') {
    const fcl = profile as FCLProfile;
    // single container limit means Q <= capacity
    shippingCost = (d / q) * fcl.containerCost;
  }

  const accessorialChargesCost = (profile.accessorialCharges || []).reduce((sum, charge) => sum +
    (charge.basis === 'per_shipment' ? (d / q) * charge.amount : charge.basis === 'per_unit' ? d * charge.amount : charge.amount), 0);

  const holdingCost = (q / 2 + ss) * effectiveLandedCost * h;
  const purchaseCost = d * effectiveLandedCost;
  const totalCost = shippingCost + accessorialChargesCost + holdingCost + purchaseCost;

  return {
    shippingCost: roundCurrency(shippingCost),
    accessorialChargesCost: roundCurrency(accessorialChargesCost),
    holdingCost: roundCurrency(holdingCost),
    purchaseCost: roundCurrency(purchaseCost),
    totalCost: roundCurrency(totalCost),
    unitCostAtQ: roundCurrency(baseCost),
  };
}

/**
 * Calculates Scope 3 transport greenhouse gas emissions (GLEC framework).
 */
export function calculateCarbonMetrics(
  q: number,
  annualDemand: number,
  profile: ShippingProfile,
  product: ProductBase
): CarbonMetrics {
  const distanceKm = profile.distanceKm ?? 11000; // Trans-Pacific/Atlantic baseline
  const unitWeightKg = product.weightKg ?? 2.0; // default 2kg if unstated
  const shipmentWeightTons = (q * unitWeightKg) / 1000;

  // Emissions factor in kg CO2e per ton-km
  const indicativeFactors = { sea: profile.type === 'lcl' ? 0.018 : 0.012, road: 0.08, rail: 0.025, air: 0.65 };
  const factor = profile.emissionsFactorKgPerTonneKm ?? indicativeFactors[profile.mode || 'sea'];

  const co2PerShipmentKg = shipmentWeightTons * distanceKm * factor;
  const annualShipments = q > 0 ? annualDemand / q : 0;
  const annualCo2MetricTons = (co2PerShipmentKg * annualShipments) / 1000;

  let emissionRating: CarbonMetrics['emissionRating'] = 'B';
  if (annualCo2MetricTons <= 2.5) emissionRating = 'A+';
  else if (annualCo2MetricTons <= 6) emissionRating = 'A';
  else if (annualCo2MetricTons <= 18) emissionRating = 'B';
  else if (annualCo2MetricTons <= 40) emissionRating = 'C';
  else if (annualCo2MetricTons <= 80) emissionRating = 'D';
  else emissionRating = 'E';

  return {
    co2PerShipmentKg: Math.round(co2PerShipmentKg * 10) / 10,
    annualCo2MetricTons: Math.round(annualCo2MetricTons * 100) / 100,
    emissionRating,
    factorKgPerTonneKm: factor,
    factorSource: profile.emissionsFactorSource || `Indicative built-in ${profile.mode || 'sea'} default; replace with carrier or GLEC data`,
    methodVersion: profile.emissionsMethodVersion || 'Indicative model; not GLEC-verified',
  };
}

/**
 * Calculates transit lead time stockout risk and recommended safety buffer.
 */
export function calculateStockoutMetrics(
  q: number,
  annualDemand: number,
  profile: ShippingProfile,
  safetyStock: number,
  demandCvPct = 20
): StockoutMetrics {
  const leadTimeDays = (profile.leadTimeDays ?? (profile.type === 'fcl' ? 35 : 42)) + (profile.portDelayDays ?? 0) + (profile.disruptionBufferDays ?? 0);
  const leadTimeVarianceDays = Math.sqrt(Math.pow(profile.leadTimeVarianceDays ?? (profile.type === 'fcl' ? 6 : 8), 2) + Math.pow(profile.portDelayVarianceDays ?? 0, 2));

  const dailyDemand = annualDemand / 365;
  const dailyDemandStdDev = dailyDemand * Math.max(0, demandCvPct) / 100;

  // Combined lead time demand variance: Var(LTD) = L * Var(D) + D^2 * Var(L)
  const ltdVariance =
    leadTimeDays * Math.pow(dailyDemandStdDev, 2) +
    Math.pow(dailyDemand, 2) * Math.pow(leadTimeVarianceDays, 2);
  const ltdStdDev = Math.sqrt(Math.max(0, ltdVariance));

  // Z-score for 95% service level = 1.645
  const recommendedSafetyStock = Math.round(1.645 * ltdStdDev);
  const reorderPoint = Math.round(dailyDemand * leadTimeDays + safetyStock);

  // Current Z-score of user's safety stock
  const zScore = ltdStdDev > 0 ? safetyStock / ltdStdDev : 8;
  const cdf = normalCdf(zScore);
  const stockoutProbabilityPct = Math.max(0, Math.min(100, (1 - cdf) * 100));
  // Expected units short per replenishment cycle, divided by order quantity.
  const density = Math.exp(-0.5 * zScore * zScore) / Math.sqrt(2 * Math.PI);
  const expectedShortage = ltdStdDev * Math.max(0, density - zScore * (1 - cdf));
  const fillRate = q > 0 ? Math.max(0, Math.min(100, (1 - expectedShortage / q) * 100)) : 0;

  return {
    recommendedSafetyStock,
    stockoutProbabilityPct: Math.round(stockoutProbabilityPct * 10) / 10,
    simulatedFillRatePct: Math.round(fillRate * 10) / 10,
    reorderPoint
  };
}

function normalCdf(x: number): number {
  // Abramowitz–Stegun 7.1.26 approximation; absolute error is under 8e-8.
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * erf);
}

export function findOptimalQ(
  profile: ShippingProfile,
  product: ProductBase,
  adjustedDemand?: number
): OptimizationResult {
  const d = adjustedDemand ?? product.annualDemand;
  const initialBaseCost = getUnitCostForQ(1, product);
  const initialLandedCost = initialBaseCost * (1 + (product.dutyRate || 0) / 100);
  const h = product.holdingRate / 100;

  if (d <= 0 || initialLandedCost <= 0) {
    return {
      profileId: profile.id,
      optimalQ: 0,
      minTotalCost: 0,
      shippingCost: 0,
      holdingCost: 0,
      purchaseCost: 0,
      effectiveUnitCostAtQ: initialBaseCost,
      shipmentsPerYear: 0,
      avgInventoryValue: 0,
      daysOfInventory: 0,
      cashTiedUp: 0,
      effectiveLandedCost: initialLandedCost,
      accessorialChargesCost: 0,
      costCurve: []
    };
  }

  let maxQ = d;
  if (profile.type === 'fcl') {
    const capacity = (profile as FCLProfile).capacity;
    if (capacity <= 0) {
      return {
        profileId: profile.id,
        optimalQ: 0,
        minTotalCost: 0,
        shippingCost: 0,
        holdingCost: 0,
        purchaseCost: 0,
        effectiveUnitCostAtQ: initialBaseCost,
        shipmentsPerYear: 0,
        avgInventoryValue: 0,
        daysOfInventory: 0,
        cashTiedUp: 0,
        effectiveLandedCost: initialLandedCost,
        accessorialChargesCost: 0,
        costCurve: []
      };
    }
    const volume = product.cartonLengthCm && product.cartonWidthCm && product.cartonHeightCm
      ? product.cartonLengthCm * product.cartonWidthCm * product.cartonHeightCm / 1_000_000
      : (product.cbm ?? 0.04);
    const volumeLimit = profile.volumeCapacityCbm && volume > 0 ? Math.floor(profile.volumeCapacityCbm / volume) : Infinity;
    const weightLimit = profile.maxPayloadKg && (product.weightKg ?? 2) > 0 ? Math.floor(profile.maxPayloadKg / (product.weightKg ?? 2)) : Infinity;
    const geometricLimit = maxGridFitUnits(product, profile) ?? Infinity;
    maxQ = Math.min(d, capacity, volumeLimit, weightLimit, geometricLimit);
  }

  if (maxQ < 1) {
    return {
      profileId: profile.id, optimalQ: 0, minTotalCost: 0, shippingCost: 0, accessorialChargesCost: 0,
      holdingCost: 0, purchaseCost: 0, effectiveUnitCostAtQ: initialBaseCost, shipmentsPerYear: 0,
      avgInventoryValue: 0, daysOfInventory: 0, cashTiedUp: 0, effectiveLandedCost: initialLandedCost, costCurve: [],
      carbon: calculateCarbonMetrics(0, d, profile, product),
      stockout: calculateStockoutMetrics(0, d, profile, product.safetyStock, product.demandCvPct ?? 20),
    };
  }

  // Evaluate exact integer neighbors of the convex EOQ optimum in each
  // price tier, plus tier edges. This avoids missing the optimum on a coarse grid.
  const pointsSet = new Set<number>();
  const starts = [1, ...(product.priceBreaks || []).map(t => Math.ceil(t.minQty))]
    .filter(q => q >= 1 && q <= maxQ).sort((a, b) => a - b);
  const uniqueStarts = [...new Set(starts)];
  const fixedCost = profile.type === 'fcl'
    ? (profile as FCLProfile).containerCost
    : (profile as LCLProfile).fixedHandling;
  const orderFixedCharges = (profile.accessorialCharges || []).filter(charge => charge.basis === 'per_shipment').reduce((sum, charge) => sum + charge.amount, 0);
  const eoqFixedCost = fixedCost + orderFixedCharges;
  for (let i = 0; i < uniqueStarts.length; i++) {
    const start = uniqueStarts[i];
    const end = Math.min(maxQ, (uniqueStarts[i + 1] ?? (maxQ + 1)) - 1);
    if (start > end) continue;
    pointsSet.add(start);
    pointsSet.add(end);
    const effectiveCost = getUnitCostForQ(start, product) * (1 + (product.dutyRate || 0) / 100);
    const eoq = h > 0 && eoqFixedCost > 0
      ? Math.sqrt((2 * d * eoqFixedCost) / (effectiveCost * h))
      : start;
    for (const q of [Math.floor(eoq), Math.ceil(eoq)]) {
      if (q >= start && q <= end) pointsSet.add(q);
    }
  }
  // Keep a representative curve for charts and review tables; exact EOQ and
  // price-tier boundary candidates above remain included in this set.
  if (maxQ <= 200) {
    for (let q = 1; q <= maxQ; q++) pointsSet.add(q);
  } else {
    const sampleCount = 200;
    const logMax = Math.log(maxQ);
    for (let i = 0; i < sampleCount; i++) {
      pointsSet.add(Math.max(1, Math.min(maxQ, Math.round(Math.exp(logMax * i / (sampleCount - 1))))));
    }
  }

  const sortedPoints = Array.from(pointsSet).sort((a, b) => a - b);

  let minTotalCost = Infinity;
  let optimalQ = 1;
  let optShippingCost = 0;
  let optAccessorialCost = 0;
  let optHoldingCost = 0;
  let optPurchaseCost = 0;
  let optUnitCost = initialBaseCost;

  const costCurve: CostCurvePoint[] = [];

  for (const q of sortedPoints) {
    const { shippingCost, accessorialChargesCost, holdingCost, purchaseCost, totalCost, unitCostAtQ } = calculateTotalCost(
      q,
      profile,
      product,
      adjustedDemand
    );

    costCurve.push({ q, shippingCost, accessorialChargesCost, holdingCost, purchaseCost, totalCost, unitCostAtQ });

    if (totalCost < minTotalCost) {
      minTotalCost = totalCost;
      optimalQ = q;
      optShippingCost = shippingCost;
      optAccessorialCost = accessorialChargesCost;
      optHoldingCost = holdingCost;
      optPurchaseCost = purchaseCost;
      optUnitCost = unitCostAtQ || initialBaseCost;
    }
  }

  const rawLandedCost = optUnitCost * (1 + (product.dutyRate || 0) / 100);
  const shipmentsPerYear = d / optimalQ;
  const avgInventoryUnits = optimalQ / 2 + product.safetyStock;
  const avgInventoryValue = roundCurrency(avgInventoryUnits * rawLandedCost);
  const daysOfInventory = avgInventoryUnits / (d / 365);
  const cashTiedUp = roundCurrency((optimalQ / 2) * rawLandedCost);

  const carbon = calculateCarbonMetrics(optimalQ, d, profile, product);
  const stockout = calculateStockoutMetrics(optimalQ, d, profile, product.safetyStock, product.demandCvPct ?? 20);

  return {
    profileId: profile.id,
    optimalQ,
    minTotalCost: roundCurrency(minTotalCost),
    shippingCost: roundCurrency(optShippingCost),
    holdingCost: roundCurrency(optHoldingCost),
    purchaseCost: roundCurrency(optPurchaseCost),
    effectiveUnitCostAtQ: roundCurrency(optUnitCost),
    shipmentsPerYear,
    avgInventoryValue,
    daysOfInventory,
    cashTiedUp,
    effectiveLandedCost: roundCurrency(rawLandedCost),
    accessorialChargesCost: roundCurrency(optAccessorialCost),
    carbon,
    stockout,
    costCurve
  };
}
