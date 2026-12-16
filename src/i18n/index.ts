import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { safeGetItem } from '../utils/safeStorage';
import en from './locales/en.json';
import ar from './locales/ar.json';
import fr from './locales/fr.json';
import es from './locales/es.json';
import zhCN from './locales/zh-CN.json';
import de from './locales/de.json';
import ptBR from './locales/pt-BR.json';
import zgh from './locales/zgh.json';
import hi from './locales/hi.json';

export interface LanguageOption {
  code: string;
  label: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'ar', label: 'العربية (Arabic)', dir: 'rtl' },
  { code: 'zgh', label: 'ⵜⴰⵎⴰⵣⵉⵖⵜ (Standard Moroccan Tamazight)', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी (Hindi)', dir: 'ltr' },
  { code: 'fr', label: 'Français (French)', dir: 'ltr' },
  { code: 'es', label: 'Español (Spanish)', dir: 'ltr' },
  { code: 'zh-CN', label: '简体中文 (Simplified Chinese)', dir: 'ltr' },
  { code: 'de', label: 'Deutsch (German)', dir: 'ltr' },
  { code: 'pt-BR', label: 'Português do Brasil (Brazilian Portuguese)', dir: 'ltr' },
];

const SUPPORTED_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

export function getInitialLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    const savedSettings = safeGetItem('shipcost-settings');
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      if (parsed?.language && SUPPORTED_CODES.has(parsed.language)) {
        return parsed.language;
      }
    }
    const savedLang = safeGetItem('shipcost-language');
    if (savedLang && SUPPORTED_CODES.has(savedLang)) {
      return savedLang;
    }
  } catch {
    // Ignore storage parse errors and fall back to English
  }
  return 'en';
}

export function applyDocumentDirection(langCode: string): void {
  if (typeof document === 'undefined') return;
  const lang = SUPPORTED_LANGUAGES.find((l) => l.code === langCode);
  const dir = lang?.dir ?? 'ltr';
  document.documentElement.dir = dir;
  document.documentElement.lang = lang?.code ?? 'en';
}

const initialLanguage = getInitialLanguage();
applyDocumentDirection(initialLanguage);

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
    fr: { translation: fr },
    es: { translation: es },
    'zh-CN': { translation: zhCN },
    de: { translation: de },
    'pt-BR': { translation: ptBR },
    zgh: { translation: zgh },
    hi: { translation: hi },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

i18n.on('languageChanged', (lng) => {
  applyDocumentDirection(lng);
});

export default i18n;
