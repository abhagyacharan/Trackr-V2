// Registers the service worker (production builds only) and asks it to keep the tab roots
// ready for offline opening. `pnpm build` writes public/sw.js (serwist.config.js).
import {
  SETTINGS_PAGES,
  SW_URL,
  TAB_ROOTS,
  WARM_PAGES,
  workoutIdIn,
  WORKOUT_PAGES,
} from './constants';

let started = false;

/**
 * What the worker keeps on each app load: the tab roots, Settings' sub-pages, the workout pages
 * and the page this is. Not a summary's own page: the shared one answers for it.
 */
export function pagesToKeep(pathname: string): string[] {
  const here = workoutIdIn(pathname) === null ? [pathname] : [];
  return [...new Set<string>([...TAB_ROOTS, ...SETTINGS_PAGES, ...WORKOUT_PAGES, ...here])];
}

export function registerServiceWorker(): void {
  if (started || process.env.NODE_ENV !== 'production') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  started = true;
  const sw = navigator.serviceWorker;
  sw.register(SW_URL, { scope: '/' })
    .then(() => sw.ready)
    .then((reg) => {
      // On each app load: have the worker fetch and keep these, so they open offline (and as
      // they are now) from here on.
      if (!navigator.onLine) return;
      const urls = pagesToKeep(window.location.pathname);
      reg.active?.postMessage({ type: WARM_PAGES, urls });
    })
    .catch(() => {
      // No worker (private mode, unsupported): the app still works online.
    });
}

/**
 * Ask the worker to fetch and keep these same-origin pages now (2a keeps its lifts' 2b pages
 * ready for offline opening). Production builds only, and only online; never throws.
 */
export function warmPages(urls: readonly string[]): void {
  if (process.env.NODE_ENV !== 'production' || urls.length === 0) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!navigator.onLine) return;
  navigator.serviceWorker.ready
    .then((reg) => reg.active?.postMessage({ type: WARM_PAGES, urls: [...urls] }))
    .catch(() => {
      // no worker: the pages open online only
    });
}
