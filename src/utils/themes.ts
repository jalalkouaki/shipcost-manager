export type ThemeId =
  | 'marine-teal'
  | 'executive-navy'
  | 'emerald-ledger'
  | 'royal-indigo'
  | 'obsidian-amber';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  primary: string;
  accent: string;
  lightBg: string;
  darkBg: string;
}

export const PREMADE_THEMES: ThemeDefinition[] = [
  {
    id: 'marine-teal',
    name: 'Marine',
    primary: '#396b6d',
    accent: '#496580',
    lightBg: '#f8fafc',
    darkBg: '#0b1116',
  },
  {
    id: 'executive-navy',
    name: 'Navy',
    primary: '#1d4ed8',
    accent: '#0284c7',
    lightBg: '#f4f7fb',
    darkBg: '#090f1a',
  },
  {
    id: 'emerald-ledger',
    name: 'Emerald',
    primary: '#059669',
    accent: '#0d9488',
    lightBg: '#f4faf7',
    darkBg: '#08130f',
  },
  {
    id: 'royal-indigo',
    name: 'Indigo',
    primary: '#4f46e5',
    accent: '#7c3aed',
    lightBg: '#f6f6fc',
    darkBg: '#0c0c18',
  },
  {
    id: 'obsidian-amber',
    name: 'Amber',
    primary: '#b45309',
    accent: '#d97706',
    lightBg: '#faf8f5',
    darkBg: '#12100e',
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'marine-teal';

export function isValidThemeId(value: string | null): value is ThemeId {
  return PREMADE_THEMES.some((theme) => theme.id === value);
}
