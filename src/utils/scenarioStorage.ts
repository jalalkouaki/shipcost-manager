import type { Scenario } from '../types/index.ts';
import { decodeScenarioFromHash } from './permalink.ts';
import { migrateScenario } from './scenarioValidation.ts';

export const SCENARIOS_STORAGE_KEY = 'shipcost-scenarios';
export const SEEDED_STORAGE_KEY = 'shipcost-seeded';

/**
 * Loads initial scenarios from URL hash or localStorage without ever
 * discarding stored user scenarios via content heuristics.
 */
export function loadInitialScenarios(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  hash: string,
  defaultScenarios: Scenario[],
): Scenario[] {
  if (hash) {
    const decoded = decodeScenarioFromHash(hash);
    if (decoded) {
      const migrated = migrateScenario(decoded);
      migrated.id = `shared_${Date.now()}`;
      return [migrated];
    }
  }

  const saved = storage.getItem(SCENARIOS_STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((scenario: Scenario) => migrateScenario(scenario));
      }
    } catch (e) {
      console.error('Failed to load scenarios', e);
    }
  }

  if (storage.getItem(SEEDED_STORAGE_KEY) !== 'true') {
    storage.setItem(SEEDED_STORAGE_KEY, 'true');
  }

  return defaultScenarios;
}
