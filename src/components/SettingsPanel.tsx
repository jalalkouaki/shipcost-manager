import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useScenario } from '../context/useScenario';
import { SUPPORTED_LANGUAGES } from '../i18n';
import { safeSetItem } from '../utils/safeStorage';
import { X, Save, SlidersHorizontal, DollarSign, Globe, HelpCircle, ArrowLeft, Mail } from 'lucide-react';

interface QaItem {
  question: string;
  answer: string;
}

const QA_ITEMS: QaItem[] = [
  {
    question: 'Why is "Run EOQ Optimization" disabled or showing a validation error?',
    answer:
      'Water EOQ optimization requires unit cost > 0, annual demand > 0, holding rate between 0% and 100%, and at least one shipping profile with a positive freight rate or landed charge (so a zero-cost profile cannot falsely win).',
  },
  {
    question: 'Does changing the currency convert my prices automatically?',
    answer:
      'No. The Base Currency setting changes the display symbol across charts, tables, and exports (default MAD) without applying exchange-rate conversion. For multi-currency supplier quotes, use the Quote Vault FX fields.',
  },
  {
    question: 'Where is my data stored, and will opening a shared permalink overwrite my scenarios?',
    answer:
      'All scenarios and settings are saved locally in your browser (localStorage) — there is no external database. Opening a #scenario= permalink merges the shared scenario into your list without overwriting existing saved scenarios, and deduplicates repeated opens.',
  },
  {
    question: 'What is the difference between Water, Air, and Land modes?',
    answer:
      'Use the header mode switcher to plan Water (LCL/FCL ocean EOQ, W/M break-even, SOLAS VGM, demurrage), Air (chargeable weight ÷6000/÷5000, ULD build, IATA/DG checks), or Land (LDM, axle load, ELD driving limits, road vs. rail vs. intermodal).',
  },
  {
    question: 'Why is my Air or Land shipment flagged or blocked by compliance?',
    answer:
      'Hard safety gates block shipments with missing air security screening, uncertified IATA/ADR dangerous goods, bulk lithium batteries (PI965) on belly aircraft, cabotage breaches, or unvalidated cold-chain/ATP equipment.',
  },
  {
    question: 'How do Customs Duty, FTA Origin, and Supplier Price Breaks work?',
    answer:
      'The Customs Calculator applies the most specific active HS-code tariff rule and checks FTA Regional Value Content (RVC) plus proof of origin. Supplier Volume Discounts let you add quantity tiers so EOQ evaluates whether bulk discounts outweigh higher holding costs.',
  },
  {
    question: 'How can I back up or share my scenarios?',
    answer:
      'Use Share in the top bar to copy a #scenario= permalink, or run an analysis and export to Excel (.xlsx), re-importable CSV, Markdown (.md), JSON, PDF, or 9-language Braille (.brf/.txt).',
  },
  {
    question: 'Are the CO2e emissions and stockout figures verified carrier disclosures?',
    answer:
      'No. Built-in emissions factors and Monte Carlo stockout simulations (1,000 seeded cycles) are indicative planning estimates based on your inputs. Replace default factors with carrier or GLEC-verified data when available.',
  },
];

interface CurrencyPreset {
  code: string;
  symbol: string;
  label: string;
  region: string;
}

const CURRENCY_PRESETS: CurrencyPreset[] = [
  { code: 'MAD', symbol: 'MAD', label: 'MAD – Moroccan Dirham (درهم مغربي)', region: 'Morocco' },
  { code: '$', symbol: '$', label: '$ – US Dollar (USD)', region: 'United States' },
  { code: '€', symbol: '€', label: '€ – Euro (EUR)', region: 'European Union' },
  { code: 'SAR', symbol: 'SAR', label: 'SAR – Saudi Arabian Riyal (ريال سعودي)', region: 'Saudi Arabia' },
  { code: 'AED', symbol: 'AED', label: 'AED – United Arab Emirates Dirham (درهم إماراتي)', region: 'United Arab Emirates' },
  { code: '¥', symbol: '¥', label: '¥ – Japanese Yen (JPY / 円)', region: 'Japan' },
  { code: '£', symbol: '£', label: '£ – British Pound Sterling (GBP)', region: 'United Kingdom' },
  { code: 'CHF', symbol: 'CHF', label: 'CHF – Swiss Franc (Safe-Haven Currency)', region: 'Switzerland' },
];

export const SettingsPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { t, i18n } = useTranslation();
  const { activeScenario, settings, updateSettings, renameActiveScenario } = useScenario();

  const [scenarioName, setScenarioName] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [selectedCurrencyOption, setSelectedCurrencyOption] = useState('MAD');
  const [customCurrency, setCustomCurrency] = useState('');
  const [defaultHolding, setDefaultHolding] = useState(20);
  const [statusMessage, setStatusMessage] = useState('');
  const [showQa, setShowQa] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current && activeScenario) {
      setShowQa(false);
      setStatusMessage('');
      setScenarioName(activeScenario.name);
      const activeLang = settings.language || i18n.language || 'en';
      setSelectedLanguage(activeLang);
      const activeCurr = settings.currency || 'MAD';
      const isPreset = CURRENCY_PRESETS.some(p => p.code === activeCurr || p.symbol === activeCurr);
      if (isPreset) {
        setSelectedCurrencyOption(activeCurr);
        setCustomCurrency('');
      } else {
        setSelectedCurrencyOption('CUSTOM');
        setCustomCurrency(activeCurr);
      }
      setDefaultHolding(settings.defaultHoldingRate);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, activeScenario, settings, i18n.language]);

  if (!isOpen || !activeScenario) return null;

  const handleLanguageChange = (nextLang: string) => {
    setSelectedLanguage(nextLang);
    i18n.changeLanguage(nextLang);
  };

  const handleCancel = () => {
    const savedLang = settings.language || 'en';
    if (i18n.language !== savedLang) {
      i18n.changeLanguage(savedLang);
    }
    onClose();
  };

  const handleSave = () => {
    const trimmedName = scenarioName.trim();
    const finalCurrency = selectedCurrencyOption === 'CUSTOM'
      ? (customCurrency.trim() || 'MAD')
      : selectedCurrencyOption;

    const nameChanged = Boolean(trimmedName && trimmedName !== activeScenario.name);
    const currencyChanged = finalCurrency !== (settings.currency || 'MAD');
    const holdingChanged = defaultHolding !== settings.defaultHoldingRate;
    const languageChanged = selectedLanguage !== (settings.language || 'en');

    if (!nameChanged && !currencyChanged && !holdingChanged && !languageChanged) {
      setStatusMessage(t('settings.noChanges', { defaultValue: 'No changes detected. Current configuration remains unchanged.' }));
      return;
    }

    if (nameChanged) {
      renameActiveScenario(trimmedName);
    }

    i18n.changeLanguage(selectedLanguage);
    safeSetItem('shipcost-language', selectedLanguage);

    updateSettings({
      currency: finalCurrency,
      defaultHoldingRate: defaultHolding,
      language: selectedLanguage,
    });

    // Also persist to localStorage
    safeSetItem('shipcost-settings', JSON.stringify({
      ...settings,
      currency: finalCurrency,
      defaultHoldingRate: defaultHolding,
      language: selectedLanguage,
    }));

    setStatusMessage(t('settings.changesApplied', { defaultValue: 'Changes applied successfully.' }));
    setTimeout(() => onClose(), 650);
  };

  const inputClass =
    "w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700/80 rounded-xl bg-slate-50/60 dark:bg-slate-950/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all text-sm font-semibold";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400">
              {showQa ? <HelpCircle size={16} /> : <SlidersHorizontal size={16} />}
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {showQa
                ? t('settings.qaTitle', { defaultValue: 'Frequently Asked Questions (Q&A)' })
                : t('settings.title')}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowQa((prev) => !prev)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 hover:bg-brand-100 dark:hover:bg-brand-900/50 transition-colors cursor-pointer"
            >
              {showQa ? (
                <>
                  <ArrowLeft size={14} />
                  <span>{t('settings.qaBack', { defaultValue: 'Back to Settings' })}</span>
                </>
              ) : (
                <>
                  <HelpCircle size={14} />
                  <span>{t('settings.qaButton', { defaultValue: 'Q&A' })}</span>
                </>
              )}
            </button>
            <button
              onClick={handleCancel}
              aria-label={t('settings.close')}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {showQa ? (
          <>
            <div className="p-6 space-y-3 max-h-[65vh] overflow-y-auto">
              {QA_ITEMS.map((item, idx) => (
                <details
                  key={item.question}
                  open={idx === 0}
                  className="group rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40"
                >
                  <summary className="cursor-pointer px-4 py-3 text-xs font-bold text-slate-800 dark:text-slate-100 select-none">
                    {item.question}
                  </summary>
                  <p className="px-4 pb-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.answer}
                  </p>
                </details>
              ))}

              <div className="mt-4 p-4 rounded-xl border border-brand-200/80 dark:border-brand-900/60 bg-brand-50/60 dark:bg-brand-950/30 flex items-start gap-3">
                <Mail size={16} className="text-brand-600 dark:text-brand-400 mt-0.5 shrink-0" />
                <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <span className="font-semibold">
                    {t('settings.qaContactPrompt', { defaultValue: 'Still have a question? Contact me through email:' })}
                  </span>{' '}
                  <a
                    href="mailto:jalalkouaki@outlook.com"
                    className="font-bold text-brand-600 dark:text-brand-400 underline hover:text-brand-700 dark:hover:text-brand-300"
                  >
                    jalalkouaki@outlook.com
                  </a>
                </div>
              </div>
            </div>

            <div className="p-4 px-6 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowQa(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                {t('settings.qaBack', { defaultValue: 'Back to Settings' })}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {t('settings.close')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-6 space-y-5">
          {/* Active Scenario Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
              {t('settings.activeScenarioName')}
            </label>
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Language Selection Dropdown */}
          <div>
            <label
              htmlFor="settings-language-select"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider flex items-center gap-1.5"
            >
              <Globe size={13} className="text-brand-500" />
              <span>{t('settings.language')}</span>
            </label>
            <select
              id="settings-language-select"
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className={`${inputClass} cursor-pointer`}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
              {t('settings.languageHint')}
            </p>
          </div>

          {/* Currency Selection Dropdown */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
              <DollarSign size={13} className="text-brand-500" />
              <span>{t('settings.baseCurrency')}</span>
            </label>
            <select
              value={selectedCurrencyOption}
              onChange={(e) => {
                setSelectedCurrencyOption(e.target.value);
                if (e.target.value !== 'CUSTOM') {
                  setCustomCurrency('');
                }
              }}
              className={`${inputClass} cursor-pointer`}
            >
              {CURRENCY_PRESETS.map((curr) => (
                <option key={curr.code} value={curr.code}>
                  {curr.label}
                </option>
              ))}
              <option value="CUSTOM">{t('settings.customCurrencyOption')}</option>
            </select>

            {/* Custom Currency Input if selected */}
            {selectedCurrencyOption === 'CUSTOM' && (
              <div className="mt-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t('settings.customCurrencyLabel')}
                </label>
                <input
                  type="text"
                  value={customCurrency}
                  onChange={(e) => setCustomCurrency(e.target.value)}
                  placeholder={t('settings.customCurrencyPlaceholder')}
                  maxLength={6}
                  className={inputClass}
                  autoFocus
                />
              </div>
            )}
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
              {t('settings.currencyHint')}
            </p>
          </div>

          {/* Default Holding Rate */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
              {t('settings.defaultHoldingRate')}
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={defaultHolding}
              onChange={(e) => setDefaultHolding(parseFloat(e.target.value) || 0)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="p-4 px-6 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5">
          <span role="status" aria-live="polite" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {statusMessage}
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              {t('settings.cancel')}
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white text-xs font-bold rounded-xl transition-all shadow-sm shadow-brand-500/20 cursor-pointer"
            >
              <Save size={14} /> {t('settings.save')}
            </button>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
};
