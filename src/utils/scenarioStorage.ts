import type { Scenario } from '../types/index.ts';
import { decodeScenarioFromHash } from './permalink.ts';
import { safeGetItem, safeSetItem, type SafeStorage } from './safeStorage.ts';
import { migrateScenario } from './scenarioValidation.ts';

export const SCENARIOS_STORAGE_KEY = 'shipcost-scenarios';
export const SEEDED_STORAGE_KEY = 'shipcost-seeded';

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** Stable content key for deduplicating scenarios regardless of `id`. */
export function scenarioContentKey(scenario: Scenario): string {
  const { id: _ignoredId, ...rest } = scenario;
  return stableStringify(rest);
}

function isRecoverableScenarioItem(item: unknown): item is Scenario {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const candidate = item as Partial<Scenario>;
  return Boolean(candidate.product && typeof candidate.product === 'object' && !Array.isArray(candidate.product));
}

function loadSavedScenarios(storage: SafeStorage | null | undefined): Scenario[] {
  const saved = safeGetItem(SCENARIOS_STORAGE_KEY, storage);
  if (!saved) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    const recovered: Scenario[] = [];
    for (const item of parsed) {
      if (!isRecoverableScenarioItem(item)) continue;
      try {
        recovered.push(migrateScenario(item));
      } catch (e) {
        console.error('Skipping corrupted scenario entry', e);
      }
    }
    return recovered;
  } catch (e) {
    console.error('Failed to load scenarios', e);
    return [];
  }
}

/**
 * Loads initial scenarios from URL hash and/or localStorage without
 * discarding saved scenarios or duplicating identical permalink imports.
 */
export function loadInitialScenarios(
  storage: SafeStorage | null | undefined,
  hash: string,
  defaultScenarios: Scenario[],
): Scenario[] {
  const savedScenarios = loadSavedScenarios(storage);

  if (hash) {
    const decoded = decodeScenarioFromHash(hash);
    if (decoded) {
      const migrated = migrateScenario(decoded);
      const targetKey = scenarioContentKey(migrated);
      const existingMatch = savedScenarios.find((s) => scenarioContentKey(s) === targetKey);
      if (existingMatch) {
        return [existingMatch, ...savedScenarios.filter((s) => s !== existingMatch)];
      }
      const existingIds = new Set(savedScenarios.map((s) => s.id));
      let sharedId = `shared_${Date.now()}`;
      while (existingIds.has(sharedId)) {
        sharedId = `${sharedId}_1`;
      }
      migrated.id = sharedId;
      return [migrated, ...savedScenarios];
    }
  }

  if (savedScenarios.length > 0) {
    return savedScenarios;
  }

  if (safeGetItem(SEEDED_STORAGE_KEY, storage) !== 'true') {
    safeSetItem(SEEDED_STORAGE_KEY, 'true', { storage });
  }

  return defaultScenarios;
}
