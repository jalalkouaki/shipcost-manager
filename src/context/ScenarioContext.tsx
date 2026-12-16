import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import i18n from '../i18n';
import type {
  Scenario,
  ProductBase,
  ShippingProfile,
  OptimizationResult,
  AppSettings,
  TransportMode,
  WaterModeInputs,
  AirModeInputs,
  LandModeInputs,
} from '../types';
import { findOptimalQ } from '../utils/calculations';
import { generateScenarioPermalink } from '../utils/permalink';
import { loadInitialScenarios } from '../utils/scenarioStorage';
import { safeGetItem, safeSetItem } from '../utils/safeStorage';
import { migrateScenario } from '../utils/scenarioValidation';
import {
  getDefaultWaterInputs,
  getDefaultAirInputs,
  getDefaultLandInputs,
} from '../utils/modeCalculations';
import { ScenarioContext } from './useScenario';

const TRANSPORT_MODE_KEY = 'shipcost-transport-mode';
const MODE_INPUTS_KEY = 'shipcost-mode-inputs';

function loadSavedMode(): TransportMode {
  const saved = safeGetItem(TRANSPORT_MODE_KEY);
  if (saved === 'land' || saved === 'water' || saved === 'air') return saved;
  return 'water';
}

function loadSavedModeInputs(fallbackScenario?: Scenario): {
  water: WaterModeInputs;
  air: AirModeInputs;
  land: LandModeInputs;
} {
  const defaults = {
    water: getDefaultWaterInputs(fallbackScenario),
    air: getDefaultAirInputs(fallbackScenario),
    land: getDefaultLandInputs(fallbackScenario),
  };
  try {
    const raw = safeGetItem(MODE_INPUTS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      water: { ...defaults.water, ...(parsed?.water || {}) },
      air: { ...defaults.air, ...(parsed?.air || {}) },
      land: { ...defaults.land, ...(parsed?.land || {}) },
    };
  } catch {
    return defaults;
  }
}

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
  const hasSavedSettingsRef = useRef(Boolean(safeGetItem('shipcost-settings')));
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = safeGetItem('shipcost-settings');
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
    let storage: Storage | null = null;
    try {
      storage = typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      storage = null;
    }
    return loadInitialScenarios(storage, hash, [defaultScenario]);
  });

  const [activeScenarioId, setActiveScenarioId] = useState<string>(scenarios[0]?.id || 'default');
  const [demandMultiplier, setDemandMultiplier] = useState<number>(1);
  const [isAnalysisFresh, setIsAnalysisFresh] = useState<boolean>(false);
  const [transportMode, setTransportModeState] = useState<TransportMode>(() => loadSavedMode());
  const [modeInputs, setModeInputs] = useState(() => loadSavedModeInputs(scenarios[0]));

  useEffect(() => {
    safeSetItem(TRANSPORT_MODE_KEY, transportMode);
  }, [transportMode]);

  useEffect(() => {
    safeSetItem(MODE_INPUTS_KEY, JSON.stringify(modeInputs));
  }, [modeInputs]);

  const setTransportMode = useCallback((mode: TransportMode) => {
    setTransportModeState(mode);
    setIsAnalysisFresh(false);
    setScenarios(prev =>
      prev.map(s => (s.id === activeScenarioId ? { ...s, transportMode: mode } : s))
    );
  }, [activeScenarioId]);

  const updateWaterInputs = useCallback((patch: Partial<WaterModeInputs>) => {
    setModeInputs(prev => ({ ...prev, water: { ...prev.water, ...patch } }));
  }, []);

  const updateAirInputs = useCallback((patch: Partial<AirModeInputs>) => {
    setModeInputs(prev => ({ ...prev, air: { ...prev.air, ...patch } }));
  }, []);

  const updateLandInputs = useCallback((patch: Partial<LandModeInputs>) => {
    setModeInputs(prev => ({ ...prev, land: { ...prev.land, ...patch } }));
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/__app-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg) => {
        if (!active || !cfg) return;
        const serverVersion = String(cfg.updatedAt || '');
        const seenVersion = safeGetItem('shipcost-server-config-version') || '';
        const shouldApplyServerConfig =
          !hasSavedSettingsRef.current || (serverVersion && serverVersion !== seenVersion);

        if (!shouldApplyServerConfig) return;

        setSettings((prev) => ({
          ...prev,
          currency: cfg.defaultCurrency || prev.currency,
          language: cfg.defaultLanguage || prev.language,
        }));
        if (cfg.defaultLanguage) {
          safeSetItem('shipcost-language', cfg.defaultLanguage);
          i18n.changeLanguage(cfg.defaultLanguage);
        }
        if (serverVersion) {
          safeSetItem('shipcost-server-config-version', serverVersion);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    safeSetItem('shipcost-settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    safeSetItem('shipcost-scenarios', JSON.stringify(scenarios), {
      onQuotaExceeded: () => {
        alert('Storage quota exceeded. Unable to save scenarios.');
      },
    });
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
    if (imported.transportMode === 'land' || imported.transportMode === 'water' || imported.transportMode === 'air') {
      setTransportModeState(imported.transportMode);
    }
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
        transportMode,
        setTransportMode,
        waterInputs: modeInputs.water,
        updateWaterInputs,
        airInputs: modeInputs.air,
        updateAirInputs,
        landInputs: modeInputs.land,
        updateLandInputs,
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
