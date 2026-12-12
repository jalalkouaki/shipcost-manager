import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Moon, Palette, Sun, X } from 'lucide-react';
import { PREMADE_THEMES, type ThemeId } from '../utils/themes';

interface ThemeMenuProps {
  isDark: boolean;
  onSelectMode: (dark: boolean) => void;
  colorTheme: ThemeId;
  onSelectColorTheme: (theme: ThemeId) => void;
}

const DEFAULT_WIDTH = 340;
const DEFAULT_HEIGHT = 336;
const MIN_WIDTH = 260;
const MIN_HEIGHT = 240;

export const ThemeMenu: React.FC<ThemeMenuProps> = ({
  isDark,
  onSelectMode,
  colorTheme,
  onSelectColorTheme,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [windowRect, setWindowRect] = useState({
    x: 120,
    y: 90,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
  });

  const dragStateRef = useRef<{
    type: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const openThemeModal = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const width = Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, vw - 32));
    const height = Math.min(DEFAULT_HEIGHT, Math.max(MIN_HEIGHT, vh - 48));
    setWindowRect({
      x: Math.max(16, Math.round((vw - width) / 2)),
      y: Math.max(16, Math.round((vh - height) / 2)),
      width,
      height,
    });
    setIsDropdownOpen(false);
    setIsThemeModalOpen(true);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
        setIsThemeModalOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (drag.type === 'move') {
        const maxX = Math.max(0, vw - drag.origW);
        const maxY = Math.max(0, vh - drag.origH);
        setWindowRect((prev) => ({
          ...prev,
          x: Math.min(maxX, Math.max(0, drag.origX + dx)),
          y: Math.min(maxY, Math.max(0, drag.origY + dy)),
        }));
      } else {
        const maxW = Math.max(MIN_WIDTH, vw - drag.origX - 8);
        const maxH = Math.max(MIN_HEIGHT, vh - drag.origY - 8);
        setWindowRect((prev) => ({
          ...prev,
          width: Math.min(maxW, Math.max(MIN_WIDTH, drag.origW + dx)),
          height: Math.min(maxH, Math.max(MIN_HEIGHT, drag.origH + dy)),
        }));
      }
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const startDrag = (type: 'move' | 'resize', event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dragStateRef.current = {
      type,
      startX: event.clientX,
      startY: event.clientY,
      origX: windowRect.x,
      origY: windowRect.y,
      origW: windowRect.width,
      origH: windowRect.height,
    };
  };

  const activeTheme = PREMADE_THEMES.find((t) => t.id === colorTheme) || PREMADE_THEMES[0];

  const themeModal = isThemeModalOpen
    ? createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/25"
          onClick={() => setIsThemeModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="theme-modal-title"
        >
          <div
            style={{
              left: `${windowRect.x}px`,
              top: `${windowRect.y}px`,
              width: `${windowRect.width}px`,
              height: `${windowRect.height}px`,
            }}
            className="fixed flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onPointerDown={(e) => startDrag('move', e)}
              className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 cursor-move select-none shrink-0"
            >
              <h2 id="theme-modal-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Theme
              </h2>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setIsThemeModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-2 space-y-1 flex-1 overflow-y-auto">
              {PREMADE_THEMES.map((theme) => {
                const isSelected = theme.id === colorTheme;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectColorTheme(theme.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-black/10 dark:border-white/15"
                        style={{
                          background: `linear-gradient(135deg, ${theme.primary} 55%, ${theme.accent} 55%)`,
                        }}
                      />
                      <span className="text-sm font-medium truncate">{theme.name}</span>
                    </span>
                    {isSelected && <Check size={15} className="text-brand-600 dark:text-brand-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div
              onPointerDown={(e) => startDrag('resize', e)}
              aria-label="Resize"
              className="absolute bottom-1 right-1 w-3.5 h-3.5 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-400"
            >
              <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M11 3L3 11M11 7L7 11" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={isDropdownOpen}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Appearance"
        >
          {isDark ? <Moon size={16} /> : <Sun size={16} />}
          <ChevronDown
            size={13}
            className={`transition-transform duration-150 ${isDropdownOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {isDropdownOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1 z-40"
          >
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!isDark}
              onClick={() => {
                onSelectMode(false);
                setIsDropdownOpen(false);
              }}
              className="w-full px-3 py-2 text-xs font-medium flex items-center justify-between text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sun size={14} className="text-slate-500 dark:text-slate-400" />
                Light
              </span>
              {!isDark && <Check size={14} className="text-brand-600 dark:text-brand-400" />}
            </button>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={isDark}
              onClick={() => {
                onSelectMode(true);
                setIsDropdownOpen(false);
              }}
              className="w-full px-3 py-2 text-xs font-medium flex items-center justify-between text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Moon size={14} className="text-slate-500 dark:text-slate-400" />
                Dark
              </span>
              {isDark && <Check size={14} className="text-brand-600 dark:text-brand-400" />}
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              role="menuitem"
              onClick={openThemeModal}
              className="w-full px-3 py-2 text-xs font-medium flex items-center justify-between text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Palette size={14} className="text-slate-500 dark:text-slate-400" />
                Theme
              </span>
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/10 dark:border-white/20"
                style={{ backgroundColor: activeTheme.primary }}
              />
            </button>
          </div>
        )}
      </div>

      {themeModal}
    </>
  );
};
