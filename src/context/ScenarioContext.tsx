import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import i18n from '../i18n';
import type { Scenario, ProductBase, ShippingProfile, OptimizationResult, AppSettings } from '../types';
import { findOptimalQ } from '../utils/calculations';
import { generateScenarioPermalink } from '../utils/permalink';
import { loadInitialScenarios } from '../utils/scenarioStorage';
import { migrateScenario } from '../utils/scenarioValidation';
import { ScenarioContext } from './useScenario';

const defaultSettings: AppSettings = {
  currency: 'MAD',
  defaultHoldingRate: 20,
  language: 'en',
};

const defaultProduct: ProductBase = {
  unitCost: 0,
  dutyRate: 0,
  annualDemand: 0,
  holdingRate: 0,
  safetyStock: 0,
  weightKg: 0,
  cbm: 0,
  priceBreaks: [],
  demandCvPct: 0,
};

const defaultProfiles: ShippingProfile[] = [];

const defaultScenario: Scenario = {
  schemaVersion: 2,
  id: 'default',
  name: 'New Scenario',
  product: defaultProduct,
  profiles: defaultProfiles,
};

export const ScenarioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const hasSavedSettingsRef = useRef(Boolean(localStorage.getItem('shipcost-settings')));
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
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    return loadInitialScenarios(localStorage, hash, [defaultScenario]);
  });

  const [activeScenarioId, setActiveScenarioId] = useState<string>(scenarios[0]?.id || 'default');
  const [demandMultiplier, setDemandMultiplier] = useState<number>(1);
  const [isAnalysisFresh, setIsAnalysisFresh] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/__app-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg) => {
        if (!active || !cfg) return;
        const serverVersion = String(cfg.updatedAt || '');
        const seenVersion = localStorage.getItem('shipcost-server-config-version') || '';
        const shouldApplyServerConfig =
          !hasSavedSettingsRef.current || (serverVersion && serverVersion !== seenVersion);

        if (!shouldApplyServerConfig) return;

        setSettings((prev) => ({
          ...prev,
          currency: cfg.defaultCurrency || prev.currency,
          language: cfg.defaultLanguage || prev.language,
        }));
        if (cfg.defaultLanguage) {
          localStorage.setItem('shipcost-language', cfg.defaultLanguage);
          i18n.changeLanguage(cfg.defaultLanguage);
        }
        if (serverVersion) {
          localStorage.setItem('shipcost-server-config-version', serverVersion);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
      JSON.stringify(current.profiles) !== JSON.stringify(updated.profiles);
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
