import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import type { Scenario, ProductBase, ShippingProfile, OptimizationResult, AppSettings } from '../types';
import { findOptimalQ } from '../utils/calculations';
import { decodeScenarioFromHash, generateScenarioPermalink } from '../utils/permalink';
import { migrateScenario } from '../utils/scenarioValidation';

const defaultSettings: AppSettings = {
  currency: 'MAD',
  defaultHoldingRate: 20,
};

const defaultProduct: ProductBase = {
  unitCost: 0,
  dutyRate: 0,
  annualDemand: 0,
  holdingRate: 0,
  safetyStock: 0,
  weightKg: 2.0,
  cbm: 0.04,
  priceBreaks: [],
  demandCvPct: 20,
};

const defaultProfiles: ShippingProfile[] = [];

const defaultScenario: Scenario = {
  schemaVersion: 2,
  id: 'default',
  name: 'New Scenario',
  product: defaultProduct,
  profiles: defaultProfiles,
  secondarySkus: [],
  incotermQuotes: [],
};

interface ScenarioContextType {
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

const ScenarioContext = createContext<ScenarioContextType | undefined>(undefined);

export const useScenario = () => {
  const ctx = useContext(ScenarioContext);
  if (!ctx) throw new Error('useScenario must be used within a ScenarioProvider');
  return ctx;
};

export const ScenarioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('shipcost-settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!parsed.currency || parsed.currency === '$') {
          parsed.currency = 'MAD';
        }
        return { ...defaultSettings, ...parsed };
      } catch (e) {
        console.error('Failed to load settings', e);
      }
    }
    return defaultSettings;
  });

  const [scenarios, setScenarios] = useState<Scenario[]>(() => {
    // 1. Check if URL hash has a shared scenario
    if (typeof window !== 'undefined' && window.location.hash) {
      const decoded = decodeScenarioFromHash(window.location.hash);
      if (decoded) {
        const migrated = migrateScenario(decoded);
        migrated.id = `shared_${Date.now()}`;
        return [migrated];
      }
    }

    // 2. Otherwise load saved scenarios from localStorage
    const saved = localStorage.getItem('shipcost-scenarios');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasLegacyDummy = parsed.length === 1 && (
            (parsed[0].product?.unitCost === 50 && parsed[0].product?.annualDemand === 10000) ||
            parsed[0].profiles?.some((p: ShippingProfile) => p.name === 'Standard LCL' || p.name === '20ft FCL')
          );
          if (!hasLegacyDummy) return parsed.map((scenario: Scenario) => migrateScenario(scenario));
        }
      } catch (e) {
        console.error('Failed to load scenarios', e);
      }
    }
    return [defaultScenario];
  });

  const [activeScenarioId, setActiveScenarioId] = useState<string>(scenarios[0]?.id || 'default');
  const [demandMultiplier, setDemandMultiplier] = useState<number>(1);
  const [isAnalysisFresh, setIsAnalysisFresh] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('shipcost-settings', JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings', e);
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('shipcost-scenarios', JSON.stringify(scenarios));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        alert('Storage quota exceeded. Unable to save scenarios.');
      } else {
        console.error('Failed to save scenarios', e);
      }
    }
  }, [scenarios]);

  const activeScenario = useMemo(() => {
    return scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  }, [scenarios, activeScenarioId]);

  const results = useMemo(() => {
    const res: Record<string, OptimizationResult> = {};
    if (!activeScenario) return res;

    const adjustedDemand = Math.round(activeScenario.product.annualDemand * demandMultiplier);

    for (const profile of activeScenario.profiles) {
      res[profile.id] = findOptimalQ(profile, activeScenario.product, adjustedDemand);
    }
    return res;
  }, [activeScenario, demandMultiplier]);

  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  }, []);

  const runAnalysis = useCallback(() => {
    setIsAnalysisFresh(true);
  }, []);

  const createScenario = useCallback((name: string) => {
    if (!activeScenario) return;
    const newScenario: Scenario = {
      id: Date.now().toString(),
      name,
      product: { ...activeScenario.product, holdingRate: settings.defaultHoldingRate },
      profiles: activeScenario.profiles.map(p => ({
        ...p,
        id: Date.now().toString() + Math.random().toString().slice(2, 5)
      })),
      secondarySkus: activeScenario.secondarySkus || [],
      incotermQuotes: activeScenario.incotermQuotes || [],
      schemaVersion: 2,
      sources: (activeScenario.sources || []).map(source => ({ ...source })),
      quoteHistory: (activeScenario.quoteHistory || []).map(quote => ({ ...quote })),
      auditLog: (activeScenario.auditLog || []).map(entry => ({ ...entry }))
    };
    setScenarios(prev => [...prev, newScenario]);
    setActiveScenarioId(newScenario.id);
    setIsAnalysisFresh(false);
  }, [activeScenario, settings.defaultHoldingRate]);

  const updateActiveScenario = useCallback((updated: Scenario) => {
    const current = scenarios.find(s => s.id === updated.id);
    const calculationInputsChanged = !current ||
      JSON.stringify(current.product) !== JSON.stringify(updated.product) ||
      JSON.stringify(current.profiles) !== JSON.stringify(updated.profiles) ||
      JSON.stringify(current.secondarySkus || []) !== JSON.stringify(updated.secondarySkus || []);
    setScenarios(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    if (calculationInputsChanged) setIsAnalysisFresh(false);
  }, [scenarios]);

  const renameActiveScenario = useCallback((name: string) => {
    setScenarios(prev => prev.map(s => (s.id === activeScenarioId ? { ...s, name } : s)));
  }, [activeScenarioId]);

  const deleteScenario = useCallback((id: string) => {
    if (scenarios.length === 1) {
      alert('Cannot delete the last scenario.');
      return;
    }
    setScenarios(prev => prev.filter(s => s.id !== id));
    if (activeScenarioId === id) {
      const nextActive = scenarios.find(s => s.id !== id);
      if (nextActive) setActiveScenarioId(nextActive.id);
      setIsAnalysisFresh(false);
    }
  }, [scenarios, activeScenarioId]);

  const handleSetActiveScenarioId = useCallback((id: string) => {
    setActiveScenarioId(id);
    setIsAnalysisFresh(false);
  }, []);

  const shareActiveScenario = useCallback(async (): Promise<string> => {
    if (!activeScenario) return '';
    const permalink = generateScenarioPermalink(activeScenario);
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(permalink);
    }
    return permalink;
  }, [activeScenario]);

  const importScenario = useCallback((sc: Scenario) => {
    const imported: Scenario = {
      ...migrateScenario(sc),
      id: `imported_${Date.now()}`
    };
    setScenarios(prev => [...prev, imported]);
    setActiveScenarioId(imported.id);
    setIsAnalysisFresh(true);
  }, []);

  return (
    <ScenarioContext.Provider
      value={{
        scenarios,
        activeScenarioId,
        activeScenario,
        results,
        demandMultiplier,
        setDemandMultiplier,
        settings,
        updateSettings,
        isAnalysisFresh,
        runAnalysis,
        createScenario,
        updateActiveScenario,
        deleteScenario,
        setActiveScenarioId: handleSetActiveScenarioId,
        renameActiveScenario,
        shareActiveScenario,
        importScenario
      }}
    >
      {children}
    </ScenarioContext.Provider>
  );
};
