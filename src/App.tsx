import { lazy, Suspense, useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Ship,
  Plane,
  Truck,
  Download,
  Upload,
  Trash,
  Settings as SettingsIcon,
  MousePointerClick,
  AlertCircle,
  CheckCircle2,
  X,
  Share2
} from 'lucide-react';
import { TransportModeDropdown } from './components/TransportModeDropdown';
import { WaterModePanel } from './components/modes/WaterModePanel';
const AirModePanel = lazy(() => import('./components/modes/AirModePanel').then(m => ({ default: m.AirModePanel })));
const LandModePanel = lazy(() => import('./components/modes/LandModePanel').then(m => ({ default: m.LandModePanel })));
import { WaterModeControls } from './components/modes/WaterModeControls';
const AirModeControls = lazy(() => import('./components/modes/AirModeControls').then(m => ({ default: m.AirModeControls })));
const LandModeControls = lazy(() => import('./components/modes/LandModeControls').then(m => ({ default: m.LandModeControls })));
import { ThemeMenu } from './components/ThemeMenu';
import { DEFAULT_THEME_ID, isValidThemeId, type ThemeId } from './utils/themes';
import { safeGetItem, safeSetItem } from './utils/safeStorage';
import { ScenarioProvider } from './context/ScenarioContext';
import { useScenario } from './context/useScenario';
import { parseCsvToScenario } from './utils/csvImporter';
import { formatImportErrorWithExample, importPdfWithOcr } from './utils/pdfOcrImporter';
import { ProductForm } from './components/ProductForm';
import { ShippingProfilesForm } from './components/ShippingProfilesForm';
import { SensitivitySlider } from './components/SensitivitySlider';
import { ResultsPanel } from './components/ResultsPanel';
const CostComparisonChart = lazy(() => import('./components/charts/CostComparisonChart').then(m => ({ default: m.CostComparisonChart })));
const CostCurveChart = lazy(() => import('./components/charts/CostCurveChart').then(m => ({ default: m.CostCurveChart })));
const SettingsPanel = lazy(() => import('./components/SettingsPanel').then(m => ({ default: m.SettingsPanel })));
import { PasscodeGate } from './components/PasscodeGate';
import { RunAnalysisButton } from './components/RunAnalysisButton';
import { InventoryImpact } from './components/InventoryImpact';
import { EvaluationTable } from './components/EvaluationTable';
import { ExportButtons } from './components/ExportButtons';
import { LeadTimeStockoutSimulator } from './components/LeadTimeStockoutSimulator';
import { CarbonFootprintESG } from './components/CarbonFootprintESG';
import { IncotermsComparison } from './components/IncotermsComparison';
import { ScenarioSourcesPanel } from './components/ScenarioSourcesPanel';
import { ScenarioComparison } from './components/ScenarioComparison';
const TechnicalLogisticsPanel = lazy(() => import('./components/TechnicalLogisticsPanel').then(m => ({ default: m.TechnicalLogisticsPanel })));
const QuoteVaultPanel = lazy(() => import('./components/QuoteVaultPanel').then(m => ({ default: m.QuoteVaultPanel })));
const DemurrageEvidencePanel = lazy(() => import('./components/DemurrageEvidencePanel').then(m => ({ default: m.DemurrageEvidencePanel })));
const ComplianceVaultPanel = lazy(() => import('./components/ComplianceVaultPanel').then(m => ({ default: m.ComplianceVaultPanel })));
const CustomsCalculatorPanel = lazy(() => import('./components/CustomsCalculatorPanel').then(m => ({ default: m.CustomsCalculatorPanel })));

const Dashboard = () => {
  const { t } = useTranslation();
  const {
    scenarios,
    activeScenarioId,
    setActiveScenarioId,
    createScenario,
    deleteScenario,
    isAnalysisFresh,
    importScenario,
    shareActiveScenario,
    transportMode,
    setTransportMode
  } = useScenario();

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeGetItem('shipcost-theme');
      if (saved) return saved === 'dark';
      return document.documentElement.classList.contains('dark') || window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  const [colorTheme, setColorTheme] = useState<ThemeId>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeGetItem('shipcost-color-theme');
      if (isValidThemeId(saved)) return saved;
    }
    return DEFAULT_THEME_ID;
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const storageWarnedRef = useRef(false);
  const [importNotification, setImportNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [shareNotice, setShareNotice] = useState('');

  const handleShare = async () => {
    const link = await shareActiveScenario();
    if (!link) return;
    setShareNotice(navigator.clipboard ? t('header.shareCopied') : link);
    setTimeout(() => setShareNotice(''), 6000);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
      const saved = safeSetItem('shipcost-theme', 'dark');
      if (!saved && !storageWarnedRef.current) {
        storageWarnedRef.current = true;
        console.warn('Unable to persist theme preference; using in-memory theme.');
      }
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
      const saved = safeSetItem('shipcost-theme', 'light');
      if (!saved && !storageWarnedRef.current) {
        storageWarnedRef.current = true;
        console.warn('Unable to persist theme preference; using in-memory theme.');
      }
    }
  }, [isDark]);

  useEffect(() => {
    document.documentElement.dataset.theme = colorTheme;
    safeSetItem('shipcost-color-theme', colorTheme);
  }, [colorTheme]);

  const handleCreateScenario = () => {
    const name = prompt(t('header.promptCloneName'));
    if (name) {
      createScenario(name);
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be re-selected if updated
    e.target.value = '';

    const showImportError = (rawMessage: string) => {
      const errMsg = rawMessage.includes('Make sure your file matches how ShipCost reads import data.')
        ? rawMessage
        : formatImportErrorWithExample(rawMessage);
      setImportNotification({
        type: 'error',
        message: errMsg,
      });
      alert(errMsg);
    };

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      setImportNotification({
        type: 'success',
        message: `Reading PDF / running OCR on "${file.name}"...`,
      });
      const result = await importPdfWithOcr(file);
      if (result.success && result.scenario) {
        importScenario(result.scenario);
        setImportNotification({
          type: 'success',
          message: t('header.importSuccess', { name: result.scenario.name, file: file.name }),
        });
        setTimeout(() => setImportNotification(null), 6000);
      } else {
        showImportError(result.error || t('header.importErrorInvalid'));
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const result = parseCsvToScenario(text, file.name);

        if (result.success && result.scenario) {
          importScenario(result.scenario);
          setImportNotification({
            type: 'success',
            message: t('header.importSuccess', { name: result.scenario.name, file: file.name })
          });
          setTimeout(() => setImportNotification(null), 6000);
        } else {
          showImportError(result.error || t('header.importErrorInvalid'));
        }
      } catch (err: any) {
        showImportError(t('header.importErrorPrefix', { message: err?.message || t('header.importErrorUnexpected') }));
      }
    };

    reader.onerror = () => {
      showImportError(t('header.importErrorDisk'));
    };

    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 transition-colors selection:bg-brand-500/25">
      <header className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-20 print:hidden shadow-sm">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-tr from-brand-600 to-blue-500 p-2 rounded-xl text-white shadow-md shadow-brand-500/20">
                {transportMode === 'air' ? (
                  <Plane size={22} />
                ) : transportMode === 'land' ? (
                  <Truck size={22} />
                ) : (
                  <Ship size={22} />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {(typeof document !== 'undefined' && document.title && !document.title.includes('%VITE_APP_TITLE%'))
                      ? document.title
                      : (import.meta.env.VITE_APP_TITLE || 'ShipCost Optimizer')}
                  </h1>
                  <TransportModeDropdown mode={transportMode} onChange={setTransportMode} />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-0.5 hidden sm:block">
                  {t('header.subtitle')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-6">
              <div className="flex items-center gap-2">
                <select
                  value={activeScenarioId}
                  onChange={(e) => setActiveScenarioId(e.target.value)}
                  className="bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm rounded-lg px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-brand-500 cursor-pointer outline-none max-w-[130px] sm:max-w-[190px] truncate transition-colors"
                >
                  {scenarios.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>

                <button
                  onClick={handleCreateScenario}
                  className="text-xs flex items-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer font-semibold gap-1"
                  title={t('header.cloneTitle')}
                >
                  <Download size={13} className="text-brand-600 dark:text-brand-400" /> {t('header.clone')}
                </button>

                {/* Hidden CSV / PDF file input */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleCsvFileChange}
                  accept=".csv,text/csv,.pdf,application/pdf"
                  className="hidden"
                />

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs flex items-center bg-brand-50 dark:bg-brand-950/60 hover:bg-brand-100 dark:hover:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-200/70 dark:border-brand-800/80 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer font-semibold gap-1"
                  title={t('header.importTitle')}
                >
                  <Upload size={13} className="text-brand-600 dark:text-brand-400" />
                  <span>{t('header.import')}</span>
                </button>

                <button onClick={handleShare} className="text-xs flex items-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer font-semibold gap-1" title={t('header.shareTitle')}>
                  <Share2 size={13} /> {t('header.share')}
                </button>

                <button
                  onClick={() => deleteScenario(activeScenarioId)}
                  className="text-xs flex items-center text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 p-1.5 rounded-lg transition-colors cursor-pointer"
                  title={t('header.deleteTitle')}
                >
                  <Trash size={15} />
                </button>
              </div>

              <div className="w-px h-5 bg-slate-200 dark:border-slate-800"></div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setIsSettingsOpen(true)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title={t('header.settings')}
                >
                  <SettingsIcon size={18} />
                </button>

                <ThemeMenu
                  isDark={isDark}
                  onSelectMode={setIsDark}
                  colorTheme={colorTheme}
                  onSelectColorTheme={setColorTheme}
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* CSV Import Notification Banner */}
      {shareNotice && <div role="status" className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 mt-3 text-xs text-brand-700 dark:text-brand-300">{shareNotice}</div>}
      {importNotification && (
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 mt-4 animate-in fade-in slide-in-from-top-2 duration-150 print:hidden">
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-semibold shadow-sm ${
              importNotification.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/70 border-red-200 dark:border-red-900/80 text-red-700 dark:text-red-300'
                : 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-900/80 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {importNotification.type === 'error' ? (
                <AlertCircle size={16} className="text-red-500 shrink-0" />
              ) : (
                <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
              )}
              <span className="whitespace-pre-line">{importNotification.message}</span>
            </div>
            <button
              onClick={() => setImportNotification(null)}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title={t('header.dismiss')}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Print-only header */}
      <div className="hidden print:block mb-8 border-b-2 border-slate-900 pb-4">
        <h1 className="text-3xl font-extrabold text-slate-900">{t('print.title')}</h1>
        <p className="text-slate-600 mt-2">
          {t('print.scenario')}: {scenarios.find(s => s.id === activeScenarioId)?.name} | {t('print.date')}: {new Date().toLocaleDateString()}
        </p>
      </div>

      <Suspense fallback={null}>
        <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col gap-8">
          {/* Controls Section */}
          <div className="w-full space-y-6 print:hidden">
            <ProductForm />
            {transportMode === 'water' && (
              <>
                <ShippingProfilesForm />
                <WaterModeControls />
              </>
            )}
            {transportMode === 'air' && <AirModeControls />}
            {transportMode === 'land' && <LandModeControls />}
            <SensitivitySlider />
            <TechnicalLogisticsPanel />
            <ScenarioSourcesPanel />

            <details className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-bold text-sm text-slate-900 dark:text-slate-100 select-none">
                {t('customsCalc.title')}
              </summary>
              <div className="px-2 pb-2">
                <CustomsCalculatorPanel section="inputs" />
              </div>
            </details>

            <details className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-bold text-sm text-slate-900 dark:text-slate-100 select-none">
                {t('quoteVault.title')}
              </summary>
              <div className="px-2 pb-2">
                <QuoteVaultPanel />
              </div>
            </details>

            <details className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-bold text-sm text-slate-900 dark:text-slate-100 select-none">
                {t('complianceVault.title')}
              </summary>
              <div className="px-2 pb-2">
                <ComplianceVaultPanel />
              </div>
            </details>

            <details className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-bold text-sm text-slate-900 dark:text-slate-100 select-none">
                {t('demurragePack.title')}
              </summary>
              <div className="px-2 pb-2">
                <DemurrageEvidencePanel />
              </div>
            </details>

            <RunAnalysisButton />
          </div>

          {/* Results Section (always below controls) */}
          <section aria-label="Results" className="w-full min-w-0 pb-16 space-y-6">
            {!isAnalysisFresh ? (
              <div className="min-h-[260px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl print:hidden bg-white/40 dark:bg-slate-900/30 p-8">
                <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4 shadow-inner">
                  <MousePointerClick size={32} />
                </div>
                <h2 className="text-xl font-bold mb-2 text-slate-800 dark:text-slate-200 tracking-tight">
                  {t('emptyState.title')}
                </h2>
                <p className="max-w-md text-center text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t('emptyState.descriptionBefore')}{' '}
                  <strong className="text-brand-600 dark:text-brand-400 font-semibold">{t('emptyState.descriptionAction')}</strong>{' '}
                  {t('emptyState.descriptionAfter')}
                </p>
              </div>
            ) : transportMode === 'air' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 print:hidden bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      {t('exportSection.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('exportSection.subtitle')}
                    </p>
                  </div>
                  <ExportButtons />
                </div>
                <AirModePanel />
                <CustomsCalculatorPanel section="results" />
              </>
            ) : transportMode === 'land' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 print:hidden bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      {t('exportSection.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('exportSection.subtitle')}
                    </p>
                  </div>
                  <ExportButtons />
                </div>
                <LandModePanel />
                <CustomsCalculatorPanel section="results" />
              </>
            ) : (
              <>
                {/* Export Options */}
                <div className="flex flex-wrap items-center justify-between gap-4 print:hidden bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      {t('exportSection.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('exportSection.subtitle')}
                    </p>
                  </div>
                  <ExportButtons />
                </div>

                {/* Primary Results */}
                <ResultsPanel />
                <WaterModePanel />
                <ScenarioComparison />

                {/* Charts */}
                <Suspense fallback={<div className="mt-6 h-[420px] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 animate-pulse" />}>
                  <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6 mt-6">
                    <CostComparisonChart />
                    <CostCurveChart />
                  </div>
                </Suspense>

                {/* Incoterms Matrix & Customs Tax Output */}
                <IncotermsComparison />
                <CustomsCalculatorPanel section="results" />

                {/* Lead Time & Stockout Simulator */}
                <LeadTimeStockoutSimulator />

                {/* Scope 3 Carbon Emissions */}
                <CarbonFootprintESG />

                {/* Working Capital & Cycle Stock */}
                <InventoryImpact />

                {/* Evaluation Table */}
                <EvaluationTable />
              </>
            )}
          </section>
        </div>
        </main>

        <SettingsPanel isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      </Suspense>
    </div>
  );
};

export default function App() {
  return (
    <PasscodeGate>
      <ScenarioProvider>
        <Dashboard />
      </ScenarioProvider>
    </PasscodeGate>
  );
}
