import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Plane, Ship, Truck } from 'lucide-react';
import type { TransportMode } from '../types';

interface TransportModeDropdownProps {
  mode: TransportMode;
  onChange: (mode: TransportMode) => void;
}

const MODE_OPTIONS: Array<{
  id: TransportMode;
  icon: typeof Ship;
  accentClass: string;
}> = [
  { id: 'land', icon: Truck, accentClass: 'text-amber-600 dark:text-amber-400' },
  { id: 'water', icon: Ship, accentClass: 'text-brand-600 dark:text-brand-400' },
  { id: 'air', icon: Plane, accentClass: 'text-sky-600 dark:text-sky-400' },
];

export const TransportModeDropdown: React.FC<TransportModeDropdownProps> = ({ mode, onChange }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const current = MODE_OPTIONS.find((opt) => opt.id === mode) || MODE_OPTIONS[1];
  const CurrentIcon = current.icon;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('transportMode.selectorLabel')}
        data-testid="transport-mode-dropdown"
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
      >
        <CurrentIcon size={14} className={current.accentClass} />
        <span>{t(`transportMode.${mode}.label`)}</span>
        <ChevronDown
          size={13}
          className={`text-slate-500 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={t('transportMode.selectorLabel')}
          className="absolute start-0 mt-2 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 py-1.5"
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t('transportMode.menuTitle')}
          </div>
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = opt.id === mode;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.id);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-start flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon size={15} className={`shrink-0 ${opt.accentClass}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">
                      {t(`transportMode.${opt.id}.label`)}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {t(`transportMode.${opt.id}.shortDesc`)}
                    </div>
                  </div>
                </div>
                {selected && <Check size={14} className="text-brand-600 dark:text-brand-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
