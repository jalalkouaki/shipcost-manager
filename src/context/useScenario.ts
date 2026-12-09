import { createContext, useContext } from 'react';
import type { Scenario, OptimizationResult, AppSettings } from '../types';

export interface ScenarioContextType {
  scenarios: Scenario[];
  activeScenarioId: string;
  activeScenario: Scenario | undefined;
  results: Record<string, OptimizationResult>;
  demandMultiplier: number;
  setDemandMultiplier: (val: number) => void;

  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;

  isAnalysisFresh: boolean;
  runAnalysis: () => void;

  createScenario: (name: string) => void;
  updateActiveScenario: (updated: Scenario) => void;
  deleteScenario: (id: string) => void;
  setActiveScenarioId: (id: string) => void;
  renameActiveScenario: (name: string) => void;

  // Permalink sharing
  shareActiveScenario: () => Promise<string>;
  importScenario: (sc: Scenario) => void;
}

export const ScenarioContext = createContext<ScenarioContextType | undefined>(undefined);

export const useScenario = () => {
  const ctx = useContext(ScenarioContext);
  if (!ctx) throw new Error('useScenario must be used within a ScenarioProvider');
  return ctx;
};
