import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTotalCost, findOptimalQ, getUnitCostForQ, calculateStockoutMetrics } from '../src/utils/calculations.ts';
import { simulateReplenishment } from '../src/utils/stockoutSimulation.ts';
import { serializeScenarioCsv } from '../src/utils/exportReport.ts';
import { parseCsvToScenario } from '../src/utils/csvImporter.ts';
import { migrateScenario, validateScenario } from '../src/utils/scenarioValidation.ts';

const product = {
  unitCost: 10, dutyRate: 10, annualDemand: 100, holdingRate: 20, safetyStock: 5,
  weightKg: 2, cbm: 0.04, demandCvPct: 20,
  priceBreaks: [{ minQty: 50, unitCost: 8 }],
};
const lcl = { id: 'lcl', type: 'lcl', name: 'LCL', fixedHandling: 100, variablePerUnit: 1, leadTimeDays: 40, leadTimeVarianceDays: 6, distanceKm: 9000 };

test('applies the correct price tier at its exact boundary', () => {
  assert.equal(getUnitCostForQ(49, product), 10);
  assert.equal(getUnitCostForQ(50, product), 8);
});

test('total cost includes purchase duty, freight, and holding components', () => {
  const result = calculateTotalCost(50, lcl, product);
  assert.ok(Math.abs(result.purchaseCost - 880) < 1e-9);
  assert.equal(result.shippingCost, 300);
  assert.ok(Math.abs(result.holdingCost - 52.8) < 1e-9);
  assert.ok(Math.abs(result.totalCost - 1232.8) < 1e-9);
});

test('optimizer finds the exact integer minimum for a small price-break scenario', () => {
  const result = findOptimalQ(lcl, product);
  let bruteMin = Infinity;
  let bruteQ = 1;
  for (let q = 1; q <= product.annualDemand; q++) {
    const cost = calculateTotalCost(q, lcl, product).totalCost;
    if (cost < bruteMin) { bruteMin = cost; bruteQ = q; }
  }
  assert.equal(result.optimalQ, bruteQ);
  assert.equal(result.minTotalCost, bruteMin);
});

test('stockout probability decreases and reorder point increases with safety stock', () => {
  const low = calculateStockoutMetrics(20, 10000, lcl, 0);
  const high = calculateStockoutMetrics(20, 10000, lcl, 500);
  assert.ok(high.stockoutProbabilityPct < low.stockoutProbabilityPct);
  assert.ok(high.reorderPoint > low.reorderPoint);
  assert.ok(high.simulatedFillRatePct >= low.simulatedFillRatePct);
});

test('seeded Monte Carlo output is reproducible and safety stock reduces risk', () => {
  const first = simulateReplenishment(10000, 500, 200, lcl, 2000, 123);
  const second = simulateReplenishment(10000, 500, 200, lcl, 2000, 123);
  const protectedResult = simulateReplenishment(10000, 500, 600, lcl, 2000, 123);
  assert.deepEqual(first, second);
  assert.ok(protectedResult.stockoutEvents <= first.stockoutEvents);
  assert.ok(protectedResult.fillRatePct >= first.fillRatePct);
});

test('scenario CSV preserves price tiers, sources, quotes, and calculation inputs', () => {
  const scenario = {
    id: 's1', name: 'Round trip', product,
    profiles: [lcl], secondarySkus: [], incotermQuotes: [],
    sources: [{ id: 'src1', title: 'Rate card', url: 'https://example.test/rate', notes: '2026 rates', addedAt: '2026-01-01T00:00:00Z' }],
    quoteHistory: [{ id: 'q1', supplier: 'Supplier', term: 'CIF', unitPrice: 14, currency: 'MAD', deliveryPoint: 'Casablanca', includesDuty: false, validUntil: '2026-12-31', capturedAt: '2026-01-01T00:00:00Z', sourceUrl: 'https://example.test/quote', notes: 'quote' }],
    auditLog: [{ id: 'a1', at: '2026-01-01T00:00:00Z', action: 'Source added', detail: 'Rate card' }],
  };
  const csv = serializeScenarioCsv({ activeScenario: scenario, results: { lcl: findOptimalQ(lcl, product) }, settings: { currency: 'MAD' }, demandMultiplier: 1 });
  const imported = parseCsvToScenario(csv, 'round-trip.csv');
  assert.equal(imported.success, true, imported.error);
  assert.deepEqual(imported.scenario.product.priceBreaks, product.priceBreaks);
  assert.equal(imported.scenario.product.demandCvPct, 20);
  assert.equal(imported.scenario.sources[0].title, 'Rate card');
  assert.equal(imported.scenario.quoteHistory[0].unitPrice, 14);
  assert.equal(imported.scenario.auditLog[0].action, 'Source added');
});

test('schema migration supplies defaults and rejects scenarios from newer versions', () => {
  const migrated = migrateScenario({ id: 'old', name: 'Legacy', product: { ...product, demandCvPct: undefined }, profiles: [lcl] });
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.product.demandCvPct, 20);
  assert.deepEqual(migrated.sources, []);
  assert.equal(validateScenario({ ...migrated, schemaVersion: 99 }).some(message => message.includes('newer application version')), true);
});

test('scenario validation rejects invalid capacity, tiers, and unsupported source URLs', () => {
  const invalid = {
    id: 'bad', schemaVersion: 2, name: 'Bad', product: { ...product, priceBreaks: [{ minQty: 0, unitCost: -1 }] },
    profiles: [{ ...lcl, type: 'fcl', capacity: 0, containerCost: 0 }],
    sources: [{ id: 'x', title: 'unsafe', url: 'javascript:alert(1)' }],
  };
  const errors = validateScenario(invalid);
  assert.ok(errors.some(message => message.includes('FCL container cost')));
  assert.ok(errors.some(message => message.includes('positive integer quantities')));
  assert.ok(errors.some(message => message.includes('HTTP or HTTPS')));
});
