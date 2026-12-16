import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateScenario,
  migrateScenario,
  CURRENT_SCHEMA_VERSION,
} from '../src/utils/scenarioValidation.ts';
import { parseCsvToScenario } from '../src/utils/csvImporter.ts';
import { serializeScenarioCsv } from '../src/utils/exportReport.ts';
import { parseShipmentEvents } from '../src/utils/technicalLogistics.ts';
import { encodeScenarioToHash, decodeScenarioFromHash } from '../src/utils/permalink.ts';
import {
  getQuoteExpiryStatus,
  effectiveQuoteBasePrice,
  nextQuoteVersion,
  latestValidQuote,
} from '../src/utils/quoteHistory.ts';
import { formatCurrency, formatCompactCurrency } from '../src/utils/format.ts';
import {
  formatImportErrorWithExample,
  parseExtractedTextToScenario,
  importPdfWithOcr,
} from '../src/utils/pdfOcrImporter.ts';
import { findOptimalQ } from '../src/utils/calculations.ts';
import type { Scenario } from '../src/types/index.ts';

function makeValidScenario(): Scenario {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'scen_1',
    name: 'Casablanca Electronics Import',
    transportMode: 'water',
    product: {
      unitCost: 120,
      dutyRate: 10,
      annualDemand: 5000,
      holdingRate: 20,
      safetyStock: 150,
      weightKg: 1.5,
      cbm: 0.02,
      demandCvPct: 20,
      priceBreaks: [{ minQty: 1000, unitCost: 105 }],
      hsCode: '85176200',
      countryOfOrigin: 'CN',
      importCountry: 'MA',
    },
    profiles: [
      {
        id: 'prof_lcl',
        name: 'Standard LCL',
        type: 'lcl',
        mode: 'sea',
        fixedHandling: 250,
        variablePerUnit: 4.5,
        distanceKm: 17500,
        leadTimeDays: 38,
        leadTimeVarianceDays: 7,
      },
      {
        id: 'prof_fcl',
        name: '20ft FCL',
        type: 'fcl',
        mode: 'sea',
        containerCost: 3100,
        capacity: 1500,
        containerType: '20ft',
        distanceKm: 17500,
        leadTimeDays: 34,
        leadTimeVarianceDays: 5,
      },
    ],
    sources: [
      {
        id: 'src_1',
        title: 'Freight Forwarder Quote',
        url: 'https://example.com/quote/123',
        notes: 'Valid Q3',
        addedAt: '2026-06-01T10:00:00Z',
        assumption: 'Freight rate',
      },
    ],
    quoteHistory: [
      {
        id: 'q_1',
        supplier: 'Shenzhen Tech',
        term: 'FOB',
        unitPrice: 120,
        currency: 'MAD',
        deliveryPoint: 'CNSZX',
        includesDuty: false,
        validUntil: '2026-12-31',
        capturedAt: '2026-06-01T10:00:00Z',
        notes: 'Baseline quote',
        sourceUrl: 'https://example.com/rfq',
      },
    ],
    auditLog: [],
    tariffRules: [],
    shipmentEvents: [],
    demurrageCases: [],
    complianceDocuments: [],
  };
}

describe('Scenario Validation & Migration', () => {
  it('accepts a valid scenario with zero errors', () => {
    const errors = validateScenario(makeValidScenario());
    assert.deepEqual(errors, []);
  });

  it('preserves future schema versions byte-for-byte in migrateScenario and rejects them in validateScenario', () => {
    const future: Scenario = { ...makeValidScenario(), schemaVersion: 99 };
    const migrated = migrateScenario(future);
    assert.equal(migrated, future);
    const errors = validateScenario(migrated);
    assert.ok(errors.some((e) => e.includes('newer application version')));
  });

  it('blocks unconfigured zero-cost LCL profiles and unsafe URLs', () => {
    const bad = makeValidScenario();
    bad.profiles = [
      {
        id: 'zero_lcl',
        name: 'Unconfigured LCL',
        type: 'lcl',
        fixedHandling: 0,
        variablePerUnit: 0,
      },
    ];
    bad.sources = [
      {
        id: 'bad_src',
        title: 'XSS Link',
        url: 'javascript:alert(1)',
        notes: '',
        addedAt: '2026-06-01',
        assumption: 'General',
      },
    ];
    const errors = validateScenario(bad);
    assert.ok(errors.some((e) => e.includes('configure a positive freight rate')));
    assert.ok(errors.some((e) => e.includes('safe HTTP or HTTPS URL')));
  });

  it('rejects invalid numeric boundaries (unitCost<=0, holdingRate>100, duplicate priceBreaks)', () => {
    const bad = makeValidScenario();
    bad.product.unitCost = 0;
    bad.product.holdingRate = 150;
    bad.product.priceBreaks = [
      { minQty: 500, unitCost: 90 },
      { minQty: 500, unitCost: 85 },
    ];
    const errors = validateScenario(bad);
    assert.ok(errors.some((e) => e.includes('Unit cost must be greater than zero')));
    assert.ok(errors.some((e) => e.includes('Holding rate')));
    assert.ok(errors.some((e) => e.includes('Price break quantities must be unique')));
  });
});

describe('CSV Export & Import Round-Trip + Security', () => {
  it('round-trips a full scenario through serializeScenarioCsv and parseCsvToScenario', () => {
    const scenario = makeValidScenario();
    const results: Record<string, ReturnType<typeof findOptimalQ>> = {};
    for (const prof of scenario.profiles) {
      results[prof.id] = findOptimalQ(prof, scenario.product);
    }
    const csv = serializeScenarioCsv({
      activeScenario: scenario,
      results,
      settings: { currency: 'MAD' },
      demandMultiplier: 1,
      transportMode: 'water',
    });
    const imported = parseCsvToScenario(csv, 'export.csv');
    assert.equal(imported.success, true, imported.error);
    assert.ok(imported.scenario);
    assert.equal(imported.scenario.name, scenario.name);
    assert.equal(imported.scenario.transportMode, 'water');
    assert.equal(imported.scenario.product.unitCost, scenario.product.unitCost);
    assert.equal(imported.scenario.product.annualDemand, scenario.product.annualDemand);
    assert.equal(imported.scenario.profiles.length, 2);
    assert.equal(imported.scenario.sources?.length, 1);
    assert.equal(imported.scenario.quoteHistory?.length, 1);
  });

  it('neutralizes formula-leading CSV cells (=, +, -, @)', () => {
    const scenario = makeValidScenario();
    scenario.name = '=CMD("calc")';
    const csv = serializeScenarioCsv({
      activeScenario: scenario,
      results: {},
      settings: { currency: 'MAD' },
      demandMultiplier: 1,
    });
    assert.ok(csv.includes('"\'=CMD(""calc"")"'));
  });

  it('rejects empty, binary, oversized (>10MB), and unrecognized CSV inputs', () => {
    assert.equal(parseCsvToScenario('').success, false);
    assert.equal(parseCsvToScenario('abc\x00def\x01').success, false);
    assert.equal(parseCsvToScenario('a'.repeat(10_000_001)).success, false);
    assert.equal(parseCsvToScenario('foo,bar\n1,2').success, false);
  });
});

describe('DCSA Events, Permalinks, Quote History & Currency Formatting', () => {
  it('parses DCSA-shaped shipment events and enforces 500-event limit', () => {
    const json = JSON.stringify([
      {
        eventID: 'ev_1',
        transportEventTypeCode: 'ARRI',
        eventDateTime: '2026-06-10T12:00:00Z',
        transportCall: { location: { locationName: 'MAPTM' }, vesselName: 'MSC OSCAR' },
        equipmentReference: 'MSCU111',
      },
    ]);
    const events = parseShipmentEvents(json);
    assert.equal(events.length, 1);
    assert.equal(events[0].eventType, 'ARRI');
    assert.equal(events[0].location, 'MAPTM');
    assert.equal(events[0].vessel, 'MSC OSCAR');

    const tooMany = JSON.stringify(
      Array.from({ length: 501 }, (_, i) => ({
        id: `e_${i}`,
        eventType: 'ARRI',
        eventTime: '2026-06-10T12:00:00Z',
      })),
    );
    assert.throws(() => parseShipmentEvents(tooMany), /no more than 500/);
  });

  it('round-trips UTF-8 scenario names through permalink base64 encoding', () => {
    const scenario = makeValidScenario();
    scenario.name = 'Casablanca · الدار البيضاء · €100';
    const hash = encodeScenarioToHash(scenario);
    assert.ok(hash.startsWith('scenario='));
    const decoded = decodeScenarioFromHash(`#${hash}`);
    assert.ok(decoded);
    assert.equal(decoded.name, scenario.name);
    assert.equal(decoded.product.unitCost, scenario.product.unitCost);
    assert.equal(decodeScenarioFromHash('#invalid=123'), null);
  });

  it('evaluates quote expiry, FX base price, versioning, and currency formatting', () => {
    const baseQuote = makeValidScenario().quoteHistory![0];
    assert.equal(getQuoteExpiryStatus(baseQuote, '2026-12-28'), 'expiring_soon');
    assert.equal(getQuoteExpiryStatus(baseQuote, '2027-01-02'), 'expired');
    assert.equal(
      effectiveQuoteBasePrice({ ...baseQuote, unitPrice: 10, fxRateToBase: 10.2, fxBaseCurrency: 'MAD' }, 'MAD'),
      102,
    );
    assert.equal(nextQuoteVersion([{ ...baseQuote, quoteGroupId: 'grp1', version: 2 }], 'grp1'), 3);
    assert.equal(latestValidQuote([baseQuote], 'FOB', 'MAD', '2026-06-15')?.id, 'q_1');

    assert.ok(formatCurrency(1234.5, 'MAD').startsWith('MAD '));
    assert.ok(formatCurrency(1234.5, '$').startsWith('$'));
    assert.equal(formatCompactCurrency(2_500_000, 'MAD'), 'MAD 2.5M');
  });
});

describe('PDF / OCR Importer & Error Format Guidance', () => {
  it('formats import errors with a variable:value example matching ShipCost fields', () => {
    const msg = formatImportErrorWithExample('Unrecognized CSV format.');
    assert.ok(msg.includes('Import error: Unrecognized CSV format.'));
    assert.ok(msg.includes('Make sure your file matches how ShipCost reads import data.'));
    assert.ok(msg.includes('Base Unit Cost: 120'));
    assert.ok(msg.includes('Annual Demand: 5000'));
  });

  it('parses Key:Value OCR text into a valid Scenario and rejects unrecognized text with guidance', () => {
    const ocrText = [
      'Scenario Name: Tangier Port Import',
      'Transport Mode: water',
      'Base Unit Cost: 85',
      'Annual Demand: 4000',
      'Import Tariff Rate: 12',
      'Annual Holding Rate: 18',
      'Safety Stock: 100',
      'Fixed Handling: 220',
      'Variable Cost: 4.2',
    ].join('\n');

    const res = parseExtractedTextToScenario(ocrText, 'tangier_scan.pdf');
    assert.equal(res.success, true, res.error);
    assert.equal(res.scenario?.name, 'Tangier Port Import');
    assert.equal(res.scenario?.transportMode, 'water');
    assert.equal(res.scenario?.product.unitCost, 85);
    assert.equal(res.scenario?.product.annualDemand, 4000);

    const bad = parseExtractedTextToScenario('random unreadable scan noise 12345', 'bad.pdf');
    assert.equal(bad.success, false);
    assert.ok(bad.error?.includes('Make sure your file matches how ShipCost reads import data.'));
    assert.ok(bad.error?.includes('Base Unit Cost: 120'));
  });

  it('rejects oversized (>10MB) PDF files with formatted guidance', async () => {
    const oversized = { size: 10_000_001, name: 'huge.pdf' } as File;
    const res = await importPdfWithOcr(oversized);
    assert.equal(res.success, false);
    assert.ok(res.error?.includes('10 MB'));
    assert.ok(res.error?.includes('Base Unit Cost: 120'));
  });
});
