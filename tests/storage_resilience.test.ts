import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadInitialScenarios,
  SCENARIOS_STORAGE_KEY,
} from '../src/utils/scenarioStorage.ts';
import { migrateScenario } from '../src/utils/scenarioValidation.ts';
import { encodeScenarioToHash } from '../src/utils/permalink.ts';
import { safeGetItem, safeSetItem, type SafeStorage } from '../src/utils/safeStorage.ts';
import type { Scenario } from '../src/types/index.ts';

function makeScenario(id: string, name: string): Scenario {
  return {
    schemaVersion: 2,
    id,
    name,
    transportMode: 'water',
    product: {
      unitCost: 50,
      dutyRate: 5,
      annualDemand: 1000,
      holdingRate: 20,
      safetyStock: 100,
      weightKg: 2,
      cbm: 0.04,
      demandCvPct: 20,
      priceBreaks: [],
    },
    profiles: [
      {
        id: `${id}_lcl`,
        name: 'Standard LCL',
        type: 'lcl',
        mode: 'sea',
        fixedHandling: 150,
        variablePerUnit: 3.5,
      },
    ],
  };
}

function createMemoryStorage(initial: Record<string, string> = {}): SafeStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Defect 1: Permalink Preserves Saved Scenarios', () => {
  it('merges a permalink scenario with 3 existing localStorage scenarios without data loss', () => {
    const saved3 = [
      makeScenario('s1', 'Saved One'),
      makeScenario('s2', 'Saved Two'),
      makeScenario('s3', 'Saved Three'),
    ];
    const storage = createMemoryStorage({
      [SCENARIOS_STORAGE_KEY]: JSON.stringify(saved3),
    });
    const fourth = makeScenario('s1', 'Shared Fourth'); // intentionally collides with s1 id
    const hash = `#${encodeScenarioToHash(fourth)}`;

    const loaded = loadInitialScenarios(storage, hash, [makeScenario('default', 'Default')]);
    assert.equal(loaded.length, 4);
    assert.equal(loaded[0].name, 'Shared Fourth');
    assert.notEqual(loaded[0].id, 's1');
    assert.deepEqual(
      loaded.slice(1).map((s) => s.name),
      ['Saved One', 'Saved Two', 'Saved Three'],
    );
  });

  it('deduplicates repeated opens of the same permalink by content hash', () => {
    const storage = createMemoryStorage();
    const shared = makeScenario('orig_id', 'Repeated Permalink');
    const hash = `#${encodeScenarioToHash(shared)}`;
    const fallback = [makeScenario('default', 'Default')];

    const firstLoad = loadInitialScenarios(storage, hash, fallback);
    assert.equal(firstLoad.length, 1);
    storage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(firstLoad));

    const secondLoad = loadInitialScenarios(storage, hash, fallback);
    assert.equal(secondLoad.length, 1);
    assert.equal(secondLoad[0].id, firstLoad[0].id);
    assert.equal(secondLoad[0].name, 'Repeated Permalink');
  });
});

describe('Defect 2: Resilient Migration & Corrupted Storage Recovery', () => {
  it('does not throw in migrateScenario on incomplete/null product or non-objects', () => {
    assert.doesNotThrow(() => migrateScenario({ id: 'x' } as unknown as Scenario));
    assert.doesNotThrow(() => migrateScenario({ id: 'x', product: null } as unknown as Scenario));
    assert.doesNotThrow(() => migrateScenario({ id: 'x', product: {} } as unknown as Scenario));
    assert.doesNotThrow(() => migrateScenario(null as unknown as Scenario));
  });

  it('recovers valid scenarios and drops corrupt items in loadInitialScenarios', () => {
    const valid = makeScenario('v1', 'Valid Survivor');
    const fallback = [makeScenario('default', 'Fallback')];

    for (const badPayload of [
      [{ id: 'x' }],
      [{ id: 'x', product: null }],
      [null, 42, 'bad', []],
    ]) {
      const storage = createMemoryStorage({
        [SCENARIOS_STORAGE_KEY]: JSON.stringify(badPayload),
      });
      const res = loadInitialScenarios(storage, '', fallback);
      assert.equal(res.length, 1);
      assert.equal(res[0].id, 'default');
    }

    // Empty product object is structurally recoverable without crashing
    const partialStorage = createMemoryStorage({
      [SCENARIOS_STORAGE_KEY]: JSON.stringify([{ id: 'p1', name: 'Partial', product: {} }]),
    });
    const partialRes = loadInitialScenarios(partialStorage, '', fallback);
    assert.equal(partialRes.length, 1);
    assert.equal(partialRes[0].id, 'p1');
    assert.equal(partialRes[0].product.demandCvPct, 20);

    // Mixed valid and invalid items: valid ones survive
    const mixedStorage = createMemoryStorage({
      [SCENARIOS_STORAGE_KEY]: JSON.stringify([
        null,
        { id: 'x' },
        { id: 'x2', product: null },
        valid,
        'corrupt',
      ]),
    });
    const mixedRes = loadInitialScenarios(mixedStorage, '', fallback);
    assert.equal(mixedRes.length, 1);
    assert.equal(mixedRes[0].name, 'Valid Survivor');
  });
});

describe('Defect 3: Safe Storage Wrapper (QuotaExceededError & SecurityError)', () => {
  it('handles normal writes, QuotaExceededError, and SecurityError safely', () => {
    const mem = createMemoryStorage();
    assert.equal(safeSetItem('k1', 'v1', { storage: mem }), true);
    assert.equal(safeGetItem('k1', mem), 'v1');

    let quotaNotified = false;
    const quotaStorage: SafeStorage = {
      getItem: () => null,
      setItem: () => {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
    };
    assert.equal(
      safeSetItem('k2', 'v2', {
        storage: quotaStorage,
        onQuotaExceeded: () => {
          quotaNotified = true;
        },
      }),
      false,
    );
    assert.equal(quotaNotified, true);

    const blockedStorage: SafeStorage = {
      getItem: () => {
        const err = new Error('Access denied');
        err.name = 'SecurityError';
        throw err;
      },
      setItem: () => {
        const err = new Error('Access denied');
        err.name = 'SecurityError';
        throw err;
      },
    };
    assert.equal(safeGetItem('k3', blockedStorage), null);
    assert.equal(safeSetItem('k3', 'v3', { storage: blockedStorage }), false);
  });
});
