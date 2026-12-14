'use client';

import { useSyncExternalStore } from 'react';

/** The desktop layout starts at 1024 px (DESIGN.md "Breakpoints"; Tailwind `lg`). */
export const DESKTOP_QUERY = '(min-width: 1024px)';

/**
 * Whether a media query matches, kept in sync with the window. `null` on the server and during
 * hydration, so callers can wait instead of rendering the wrong layout first.
 */
export function useMediaQuery(query: string): boolean | null {
  return useSyncExternalStore<boolean | null>(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => null,
  );
}

export function useIsDesktop(): boolean | null {
  return useMediaQuery(DESKTOP_QUERY);
}
