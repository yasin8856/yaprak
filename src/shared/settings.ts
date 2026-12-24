import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from './i18n';

export const THEMES = ['day', 'sepia', 'night'] as const;
export type Theme = (typeof THEMES)[number];
export type ViewMode = 'single' | 'double';

interface Settings {
  locale: Locale;
  theme: Theme;
  viewMode: ViewMode;
  sound: boolean;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

/** User preferences. Contains nothing sensitive, hence plain localStorage. */
export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      locale: 'tr',
      theme: 'day',
      viewMode: 'double',
      sound: true,
      set,
    }),
    { name: 'yaprak-settings', version: 1 },
  ),
);
