import React, { useState } from 'react';
import { Check, Moon, Palette, Sun, Type, X } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';
export type ThemeAccent = 'emerald' | 'indigo' | 'amber' | 'rose';
export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

const MODE_KEY = 'gateflow_theme_mode';
const ACCENT_KEY = 'gateflow_theme_accent';
const FONT_KEY = 'gateflow_font_scale';

export function applySavedTheme(): { mode: ThemeMode; accent: ThemeAccent; font: FontScale } {
  const mode = (localStorage.getItem(MODE_KEY) as ThemeMode) || 'light';
  const accent = (localStorage.getItem(ACCENT_KEY) as ThemeAccent) || 'emerald';
  const font = (localStorage.getItem(FONT_KEY) as FontScale) || 'md';
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-accent', accent);
  root.setAttribute('data-font', font);
  return { mode, accent, font };
}

export function setThemeMode(mode: ThemeMode): void {
  localStorage.setItem(MODE_KEY, mode);
  if (mode === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export function setThemeAccent(accent: ThemeAccent): void {
  localStorage.setItem(ACCENT_KEY, accent);
  document.documentElement.setAttribute('data-accent', accent);
}

export function setFontScale(font: FontScale): void {
  localStorage.setItem(FONT_KEY, font);
  document.documentElement.setAttribute('data-font', font);
}

const ACCENTS: { id: ThemeAccent; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'Emerald', swatch: '#0F766E' },
  { id: 'indigo', label: 'Royal Blue', swatch: '#4338CA' },
  { id: 'amber', label: 'Warm Amber', swatch: '#B45309' },
  { id: 'rose', label: 'Crimson', swatch: '#BE123C' }
];

const FONTS: { id: FontScale; label: string; sample: string }[] = [
  { id: 'sm', label: 'Small', sample: 'A' },
  { id: 'md', label: 'Normal', sample: 'A' },
  { id: 'lg', label: 'Large', sample: 'A' },
  { id: 'xl', label: 'XL', sample: 'A' }
];

export const ThemeModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const saved = applySavedTheme();
  const [mode, setMode] = useState<ThemeMode>(saved.mode);
  const [accent, setAccent] = useState<ThemeAccent>(saved.accent);
  const [font, setFont] = useState<FontScale>(saved.font);

  const pickMode = (m: ThemeMode) => {
    setMode(m);
    setThemeMode(m);
  };

  const pickAccent = (a: ThemeAccent) => {
    setAccent(a);
    setThemeAccent(a);
  };

  const pickFont = (f: FontScale) => {
    setFont(f);
    setFontScale(f);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-sm animate-slide-up rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-brand-700" />
            <h3 className="text-lg font-extrabold text-slate-900">Theme &amp; Font Size</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Light / Dark Mode Toggle */}
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Appearance</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => pickMode('light')}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3 text-sm font-bold transition ${
              mode === 'light'
                ? 'border-brand-700 bg-brand-50 text-brand-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Sun className="h-4 w-4" />
            Light
          </button>
          <button
            type="button"
            onClick={() => pickMode('dark')}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3 text-sm font-bold transition ${
              mode === 'dark'
                ? 'border-brand-700 bg-brand-50 text-brand-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Moon className="h-4 w-4" />
            Dark
          </button>
        </div>

        {/* Font Size Picker */}
        <p className="mb-2 mt-5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Type className="h-3.5 w-3.5" /> Font Size
        </p>
        <div className="grid grid-cols-4 gap-2">
          {FONTS.map((item, idx) => {
            const active = font === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => pickFont(item.id)}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 py-2.5 transition ${
                  active
                    ? 'border-brand-700 bg-brand-50 text-brand-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <span
                  className="font-extrabold leading-none"
                  style={{ fontSize: `${13 + idx * 3}px` }}
                >
                  {item.sample}
                </span>
                <span className="mt-1 text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-center text-sm font-semibold text-slate-700">
          Preview: Dheeraj Savera • Flat A-101
        </div>

        {/* Color Accent Picker */}
        <p className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Accent Color</p>
        <div className="grid grid-cols-2 gap-2.5">
          {ACCENTS.map((item) => {
            const active = accent === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => pickAccent(item.id)}
                className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 text-xs font-bold transition ${
                  active ? 'border-slate-900 bg-slate-50 text-slate-900' : 'border-slate-200 text-slate-600'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: item.swatch }} />
                  {item.label}
                </span>
                {active && <Check className="h-4 w-4 text-emerald-600" />}
              </button>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full rounded-2xl bg-brand-700 py-3 text-sm font-bold text-white transition hover:bg-brand-800"
        >
          Done
        </button>
      </div>
    </div>
  );
};
