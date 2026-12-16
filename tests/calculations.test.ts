import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  roundCurrency,
  getUnitCostForQ,
  calculateTotalCost,
  calculateCarbonMetrics,
  calculateStockoutMetrics,
  findOptimalQ,
} from '../src/utils/calculations.ts';
import { simulateReplenishment } from '../src/utils/stockoutSimulation.ts';
import { maxGridFitUnits, cartonVolumeCbm, chargeableWm } from '../src/utils/technicalLogistics.ts';
import type { ProductBase, LCLProfile, FCLProfile } from '../src/types/index.ts';

const baseProduct: ProductBase = {
  unitCost: 50,
  dutyRate: 10,
  annualDemand: 10_000,
  holdingRate: 20,
  safetyStock: 200,
  weightKg: 2.5,
  cbm: 0.04,
  demandCvPct: 20,
};

const baseLcl: LCLProfile = {
  id: 'lcl_1',
  name: 'Standard LCL',
  type: 'lcl',
  mode: 'sea',
  fixedHandling: 200,
  variablePerUnit: 3.5,
  distanceKm: 11_000,
  leadTimeDays: 40,
  leadTimeVarianceDays: 8,
};

const baseFcl: FCLProfile = {
  id: 'fcl_1',
  name: '20ft FCL',
  type: 'fcl',
  mode: 'sea',
  containerCost: 2_800,
  capacity: 1_200,
  containerType: '20ft',
  distanceKm: 11_000,
  leadTimeDays: 35,
  leadTimeVarianceDays: 6,
};

describe('EOQ & Landed Cost Optimization Engine', () => {
  it('computes classical EOQ and working capital metrics for LCL', () => {
    const res = findOptimalQ(baseLcl, baseProduct);
    // Effective landed cost = 50 * 1.10 = 55; holding rate = 0.20; h*c = 11
    // EOQ = sqrt(2 * 10000 * 200 / 11) = sqrt(363636.36) ~= 603.02
    assert.ok(res.optimalQ >= 602 && res.optimalQ <= 604, `Expected optimalQ ~603, got ${res.optimalQ}`);
    assert.equal(res.effectiveUnitCostAtQ, 50);
    assert.strictEqual(res.effectiveLandedCost, 55);
    assert.ok(res.minTotalCost > 0);
    assert.ok(res.costCurve.length > 0);
    assert.ok(res.avgInventoryValue > 0);
    assert.ok(res.daysOfInventory > 0);
    assert.ok(res.cashTiedUp > 0);
    assert.ok(res.carbon && res.carbon.annualCo2MetricTons > 0);
    assert.ok(res.stockout && res.stockout.reorderPoint > 0);
  });

  it('respects FCL container unit capacity, volume, weight, and 3D carton grid fit', () => {
    const tightFcl: FCLProfile = {
      ...baseFcl,
      capacity: 1000,
      volumeCapacityCbm: 33.2,
      maxPayloadKg: 28_200,
      containerLengthCm: 589,
      containerWidthCm: 235,
      containerHeightCm: 239,
    };
    const boxedProduct: ProductBase = {
      ...baseProduct,
      cartonLengthCm: 100,
      cartonWidthCm: 80,
      cartonHeightCm: 80,
    };
    const gridMax = maxGridFitUnits(boxedProduct, tightFcl);
    // Best orientation of 100x80x80 in 589x235x239:
    // 589/100=5, 235/80=2, 239/80=2 -> 5*2*2 = 20
    // 589/80=7, 235/100=2, 239/80=2 -> 7*2*2 = 28
    assert.equal(gridMax, 28);
    const res = findOptimalQ(tightFcl, boxedProduct);
    assert.ok(res.optimalQ <= 28 && res.optimalQ >= 1, `Expected optimalQ <= 28, got ${res.optimalQ}`);
  });

  it('evaluates supplier volume discount price breaks and jumps to discount tier when economical', () => {
    const discountedProduct: ProductBase = {
      ...baseProduct,
      priceBreaks: [
        { minQty: 1000, unitCost: 42 },
        { minQty: 5000, unitCost: 35 },
      ],
    };
    assert.equal(getUnitCostForQ(500, discountedProduct), 50);
    assert.equal(getUnitCostForQ(1000, discountedProduct), 42);
    assert.equal(getUnitCostForQ(5000, discountedProduct), 35);

    const res = findOptimalQ(baseLcl, discountedProduct);
    assert.equal(res.optimalQ, 5000);
    assert.equal(res.effectiveUnitCostAtQ, 35);
  });

  it('includes per_shipment, per_unit, and annual accessorial charges', () => {
    const lclWithCharges: LCLProfile = {
      ...baseLcl,
      accessorialCharges: [
        { id: 'c1', name: 'B/L Fee', amount: 100, basis: 'per_shipment' },
        { id: 'c2', name: 'Handling', amount: 0.5, basis: 'per_unit' },
        { id: 'c3', name: 'Annual Bond', amount: 1200, basis: 'annual' },
      ],
    };
    const cost = calculateTotalCost(1000, lclWithCharges, baseProduct);
    // per_shipment: (10000/1000)*100 = 1000; per_unit: 10000*0.5 = 5000; annual: 1200 => 7200
    assert.equal(cost.accessorialChargesCost, 7200);
  });

  it('computes LCL W/M chargeable rate correctly when wmRatePerUnit is set', () => {
    const wmLcl: LCLProfile = {
      ...baseLcl,
      variablePerUnit: 999, // ignored when wmRatePerUnit > 0
      wmRatePerUnit: 100,
    };
    const lightBulkyProduct: ProductBase = {
      ...baseProduct,
      weightKg: 10, // 0.01 tonnes
      cbm: 0.05, // 0.05 CBM > 0.01 tonnes => chargeable W/M = 0.05
    };
    assert.equal(cartonVolumeCbm(lightBulkyProduct), 0.05);
    assert.equal(chargeableWm(lightBulkyProduct), 0.05);

    const cost = calculateTotalCost(1000, wmLcl, lightBulkyProduct);
    // shippingCost = (10000/1000)*200 + 10000 * 0.05 * 100 = 2000 + 50000 = 52000
    assert.equal(cost.shippingCost, 52000);
  });

  it('handles zero/negative demand and zero FCL capacity safely', () => {
    const zeroDemand = findOptimalQ(baseLcl, { ...baseProduct, annualDemand: 0 });
    assert.equal(zeroDemand.optimalQ, 0);
    assert.equal(zeroDemand.minTotalCost, 0);

    const zeroCap = findOptimalQ({ ...baseFcl, capacity: 0 }, baseProduct);
    assert.equal(zeroCap.optimalQ, 0);
    assert.equal(zeroCap.minTotalCost, 0);
  });

  it('produces reproducible Monte Carlo stockout simulations with a fixed seed', () => {
    const sim1 = simulateReplenishment(10_000, 600, 200, baseLcl, 1000, 42, 20);
    const sim2 = simulateReplenishment(10_000, 600, 200, baseLcl, 1000, 42, 20);
    assert.deepEqual(sim1, sim2);
    assert.equal(sim1.cyclesRun, 1000);
    assert.ok(sim1.fillRatePct >= 0 && sim1.fillRatePct <= 100);

    const analytical = calculateStockoutMetrics(600, 10_000, baseLcl, 200, 20);
    assert.ok(analytical.recommendedSafetyStock > 0);
    assert.ok(analytical.stockoutProbabilityPct >= 0 && analytical.stockoutProbabilityPct <= 100);
  });

  it('computes indicative carbon metrics and ratings', () => {
    const carbon = calculateCarbonMetrics(1000, 10_000, baseFcl, baseProduct);
    // 10,000 * 2.5kg = 25 tonnes * 11,000km * 0.012 kg/tkm = 3300 kg = 3.30 metric tons
    assert.equal(carbon.annualCo2MetricTons, 3.3);
    assert.equal(carbon.emissionRating, 'A');
  });

  it('performs large-dataset optimization within performance budget (< 100ms)', () => {
    const largeProduct: ProductBase = {
      ...baseProduct,
      annualDemand: 1_000_000,
      priceBreaks: Array.from({ length: 50 }, (_, i) => ({
        minQty: (i + 1) * 500,
        unitCost: Math.max(10, 50 - i * 0.5),
      })),
    };
    const heavyLcl: LCLProfile = {
      ...baseLcl,
      accessorialCharges: Array.from({ length: 100 }, (_, i) => ({
        id: `chg_${i}`,
        name: `Fee ${i}`,
        amount: 10 + i,
        basis: i % 3 === 0 ? 'per_shipment' : i % 3 === 1 ? 'per_unit' : 'annual',
      })),
    };
    const start = performance.now();
    const res = findOptimalQ(heavyLcl, largeProduct);
    const elapsedMs = performance.now() - start;
    assert.ok(res.optimalQ > 0);
    assert.ok(elapsedMs < 100, `Expected optimization < 100ms, took ${elapsedMs.toFixed(2)}ms`);
  });

  it('rounds derived currency values stably to cents without IEEE 754 drift', () => {
    assert.strictEqual(roundCurrency(0.1 + 0.2), 0.3);
    assert.strictEqual(roundCurrency(50 * 1.1), 55);
    assert.strictEqual(roundCurrency(-0.0001), 0);

    const p1 = findOptimalQ(baseLcl, { ...baseProduct, unitCost: 19.99, dutyRate: 7 });
    assert.strictEqual(p1.effectiveLandedCost, 21.39);

    const p2 = findOptimalQ(baseLcl, { ...baseProduct, unitCost: 33.33, dutyRate: 15 });
    assert.strictEqual(p2.effectiveLandedCost, 38.33);
  });
});
