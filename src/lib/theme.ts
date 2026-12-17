'use client';

import * as React from 'react';

/**
 * The colour theme (4a Preferences, decisions 2026-12-18). Light or dark, no "System" choice.
 * Per device: localStorage `trackr:theme` is 'light' or 'dark'; until someone picks, the phone's
 * own setting decides (and keeps deciding as it changes). The head script in `src/app/fonts.ts`
 * (`themeScript`) applies it before the first paint and exposes nothing; this module changes it
 * later. `data-theme` on <html> is the one source the app reads.
 */
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'trackr:theme';

/** The browser chrome colours: each theme's `--background` (the chrome cannot read CSS variables). */
export const THEME_COLOR: Record<Theme, string> = { dark: '#141312', light: '#E8E6E1' };

/** The theme on the page now (dark on the server and before the head script ran). */
export function currentTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/** Puts `theme` on the page: `data-theme` and every theme-color meta (the status bar). */
export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute('content', THEME_COLOR[theme]));
}

/** The user's choice: kept on this device, applied at once, and seen by other open tabs. */
export function setTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // storage blocked (private modes): the choice lasts for this page only
  }
  applyTheme(theme);
}

function subscribe(onChange: () => void): () => void {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => obs.disconnect();
}

/** The theme on the page, kept current, and the setter. SSR-safe (dark until hydrated). */
export function useTheme(): [theme: Theme, setTheme: (t: Theme) => void] {
  const theme = React.useSyncExternalStore(subscribe, currentTheme, () => 'dark' as const);
  return [theme, setTheme];
}
