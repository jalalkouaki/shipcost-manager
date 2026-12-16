import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultWaterInputs,
  getDefaultAirInputs,
  getDefaultLandInputs,
  calculateWaterAnalysis,
  calculateAirAnalysis,
  calculateLandAnalysis,
  buildModeComparisonRows,
  SOLAS_VGM_LIMIT_KG,
} from '../src/utils/modeCalculations.ts';
import {
  calculateCustomsBreakdown,
  getDefaultCustomsConfig,
} from '../src/utils/customsCalculator.ts';
import { findApplicableTariff } from '../src/utils/technicalLogistics.ts';
import {
  computeDemurrageSummary,
  milestonesFromShipmentEvents,
  formatEvidencePackMarkdown,
} from '../src/utils/demurrageEvidence.ts';
import {
  seedChecklistForMode,
  evaluateComplianceReadiness,
} from '../src/utils/complianceChecklist.ts';
import type { ProductBase, TariffRule, DemurrageEvidencePack } from '../src/types/index.ts';

const product: ProductBase = {
  unitCost: 40,
  dutyRate: 12,
  annualDemand: 6_000,
  holdingRate: 20,
  safetyStock: 200,
  weightKg: 3,
  cbm: 0.03,
  hsCode: '8517.62.00',
  countryOfOrigin: 'CN',
  importCountry: 'MA',
  importDate: '2026-06-15',
};

describe('Multi-Mode Transport Planning (Water, Air, Land)', () => {
  it('calculates Water D&D clock, LCL vs FCL break-even, and SOLAS VGM overweight alert', () => {
    const water = getDefaultWaterInputs();
    water.arrivalDate = '2026-06-01';
    water.gateOutDate = '2026-06-10'; // 9 days elapsed
    water.freeDays = 5; // 4 billable days
    water.dailyDemurrageRate = 120;

    const okAnalysis = calculateWaterAnalysis(water, product);
    assert.equal(okAnalysis.demurrage.elapsedDays, 9);
    assert.equal(okAnalysis.demurrage.billableDays, 4);
    assert.equal(okAnalysis.demurrage.projectedCharge, 480);
    assert.equal(okAnalysis.demurrage.status, 'exceeded');

    // Trigger SOLAS VGM overweight (> 30,480 kg including 2,200 kg 20ft tare)
    const heavyWater = { ...water, shipmentUnits: 10_000 }; // 30,000 kg cargo + 2,200 tare = 32,200 kg
    const overAnalysis = calculateWaterAnalysis(heavyWater, product);
    assert.equal(overAnalysis.vgm.isOverweight, true);
    assert.ok(overAnalysis.vgm.vgmKg > SOLAS_VGM_LIMIT_KG);
    assert.ok(overAnalysis.vgm.excessKg > 0);
  });

  it('calculates Air chargeable weight (standard vs express) and hard-blocks compliance violations', () => {
    const air = getDefaultAirInputs();
    air.isExpress = false;
    const std = calculateAirAnalysis(air, product);
    const express = calculateAirAnalysis({ ...air, isExpress: true }, product);
    assert.equal(std.chargeable.divisor, 6000);
    assert.equal(express.chargeable.divisor, 5000);
    assert.ok(express.chargeable.volumetricWeightKg > std.chargeable.volumetricWeightKg);

    // Compliance hard-blocking
    const blocked = calculateAirAnalysis(
      {
        ...air,
        securityScreened: false,
        iataDgRequired: true,
        iataDgCertified: false,
        serviceType: 'belly',
        lithiumBatteryType: 'pi965_bulk',
        perishableRequired: true,
        coldChainValidated: false,
      },
      product,
    );
    assert.equal(blocked.compliance.isBlocked, true);
    assert.deepEqual(blocked.compliance.violations, [
      'securityUnscreened',
      'iataDgUncertified',
      'lithiumBellyProhibited',
      'coldChainUnvalidated',
    ]);
  });

  it('calculates Land LDM, ELD rest cycles, and compliance hard-blocking', () => {
    const land = getDefaultLandInputs();
    land.routeDistanceKm = 1500;
    land.avgSpeedKmh = 75; // 20h driving
    land.eldDailyDrivingLimitHours = 9; // ceil(20/9)-1 = 2 rest cycles
    const res = calculateLandAnalysis(land, product);
    assert.equal(res.routeFeasibility.eldViolated, true);
    assert.ok(res.routeFeasibility.restCyclesRequired >= 2);
    assert.ok(res.routeFeasibility.totalTransitHours > res.routeFeasibility.drivingHours);

    const blockedLand = calculateLandAnalysis(
      {
        ...land,
        adrRequired: true,
        adrCertified: false,
        cabotageViolation: true,
        tempControlledRequired: true,
        atpValidated: false,
      },
      product,
    );
    assert.equal(blockedLand.compliance.isBlocked, true);
    assert.deepEqual(blockedLand.compliance.violations, [
      'adrUncertified',
      'cabotageBreach',
      'atpUnvalidated',
    ]);
  });

  it('builds cross-mode comparison rows for Water, Air, and Land', () => {
    const rows = buildModeComparisonRows(
      { id: 's_cmp', name: 'Compare', product, profiles: [] },
      getDefaultWaterInputs(),
      getDefaultAirInputs(),
      getDefaultLandInputs(),
    );
    assert.equal(rows.length, 3);
    assert.deepEqual(
      rows.map((r) => r.mode),
      ['water', 'air', 'land'],
    );
    for (const row of rows) {
      assert.ok(Number.isFinite(row.estimatedFreightCost) && row.estimatedFreightCost >= 0);
      assert.ok(Number.isFinite(row.leadTimeDays) && row.leadTimeDays > 0);
    }
  });
});

describe('Customs, Tariffs, Demurrage Evidence & Compliance Checklist', () => {
  it('matches most specific valid tariff rule by HS prefix and date window', () => {
    const rules: TariffRule[] = [
      {
        id: 'r1',
        hsCode: '8517',
        originCountry: 'CN',
        importCountry: 'MA',
        dutyRate: 17.5,
        validFrom: '2025-01-01',
        version: 'v1',
        source: 'Customs',
      },
      {
        id: 'r2',
        hsCode: '851762',
        originCountry: 'CN',
        importCountry: 'MA',
        dutyRate: 2.5,
        validFrom: '2026-01-01',
        validTo: '2026-12-31',
        version: 'v2',
        source: 'Customs',
      },
      {
        id: 'r3',
        hsCode: '85176200',
        originCountry: 'CN',
        importCountry: 'MA',
        dutyRate: 0,
        validFrom: '2020-01-01',
        validTo: '2021-12-31', // expired
        version: 'old',
        source: 'Customs',
      },
    ];
    const matched = findApplicableTariff(product, rules, '2026-06-15');
    assert.equal(matched?.id, 'r2');
    assert.equal(matched?.dutyRate, 2.5);
  });

  it('calculates customs valuation (CIF vs FOB) and FTA origin qualification', () => {
    const cfg = getDefaultCustomsConfig();
    cfg.valuationIncoterm = 'FOB';
    cfg.insurancePct = 1;
    cfg.ftaProgram = 'eu_ma';
    cfg.preferentialDutyRate = 0;
    cfg.rvcActualPct = 45;
    cfg.rvcThresholdPct = 40;
    cfg.hasOriginProof = true;

    const qualified = calculateCustomsBreakdown({
      product,
      config: cfg,
      shipmentUnits: 100,
      freightPerShipment: 500, // 5/unit
      transportMode: 'water',
    });
    assert.equal(qualified.originQualified, true);
    assert.equal(qualified.effectiveDutyRatePct, 0);
    assert.equal(qualified.freightPerUnit, 5);
    assert.ok(qualified.insurancePerUnit > 0);
    assert.ok(qualified.dutySavingsPerUnit > 0);

    const disqualified = calculateCustomsBreakdown({
      product,
      config: { ...cfg, hasOriginProof: false, rvcActualPct: 25 },
      shipmentUnits: 100,
      freightPerShipment: 500,
      transportMode: 'water',
    });
    assert.equal(disqualified.originQualified, false);
    assert.deepEqual(disqualified.originDisqualificationReasons, [
      'rvc_below_threshold',
      'missing_origin_proof',
    ]);
    assert.equal(disqualified.effectiveDutyRatePct, 12);
  });

  it('computes demurrage evidence summary, milestones, and markdown export', () => {
    const pack: DemurrageEvidencePack = {
      id: 'dm_1',
      transportMode: 'water',
      shipmentRef: 'SHP-100',
      equipmentOrWaybillRef: 'MSCU1234567',
      carrierOrTerminal: 'Tanger Med',
      arrivalDate: '2026-06-01',
      gateOutDate: '2026-06-10',
      freeDays: 4,
      dailyRate: 150,
      claimedAmount: 900,
      disputedAmount: 300,
      disputeReason: 'customs_inspection_delay',
      status: 'disputed',
      milestones: milestonesFromShipmentEvents(
        [
          {
            id: 'e1',
            shipmentId: 'SHP-100',
            eventType: 'ARRI',
            eventTime: '2026-06-01T08:00:00Z',
            location: 'MAPTM',
            source: 'DCSA',
          },
          {
            id: 'e2',
            shipmentId: 'OTHER',
            eventType: 'DEPA',
            eventTime: '2026-06-02T08:00:00Z',
            source: 'DCSA',
          },
        ],
        'SHP-100',
      ),
      evidenceItems: [],
      notes: 'Customs hold for 2 days.',
      updatedAt: '2026-06-11T00:00:00Z',
    };
    const summary = computeDemurrageSummary(pack);
    assert.equal(summary.elapsedDays, 9);
    assert.equal(summary.billableDays, 5);
    assert.equal(summary.lastFreeDay, '2026-06-05');
    assert.equal(summary.projectedCharge, 750);
    assert.equal(summary.netPayableAfterDispute, 600);
    assert.equal(pack.milestones.length, 1);

    const md = formatEvidencePackMarkdown(pack, 'Test Scenario', 'MAD');
    assert.ok(md.includes('SHP-100'));
    assert.ok(md.includes('600.00 MAD'));
  });

  it('seeds compliance checklist and detects missing and expired required documents', () => {
    const docs = seedChecklistForMode('air');
    assert.ok(docs.some((d) => d.name.includes('Air Waybill')));
    const initial = evaluateComplianceReadiness(docs, 'air', '2026-06-15');
    assert.equal(initial.readinessPct, 0);
    assert.equal(initial.missingRequired, initial.requiredTotal);

    const updated = docs.map((d) => ({
      ...d,
      status: 'verified' as const,
      expiresAt: d.required ? '2026-06-01' : undefined, // expired!
    }));
    const afterExpiry = evaluateComplianceReadiness(updated, 'air', '2026-06-15');
    assert.equal(afterExpiry.expiredCount, afterExpiry.requiredTotal);
    assert.equal(afterExpiry.readinessPct, 0);
  });
});
