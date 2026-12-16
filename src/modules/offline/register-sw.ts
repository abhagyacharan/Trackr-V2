// Registers the service worker (production builds only) and asks it to keep the tab roots
// ready for offline opening. `pnpm build` writes public/sw.js (serwist.config.js).
import { SETTINGS_PAGES, SW_URL, TAB_ROOTS, WARM_PAGES } from './constants';

let started = false;

export function registerServiceWorker(): void {
  if (started || process.env.NODE_ENV !== 'production') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  started = true;
  const sw = navigator.serviceWorker;
  sw.register(SW_URL, { scope: '/' })
    .then(() => sw.ready)
    .then((reg) => {
      // On each app load: have the worker fetch and keep the tab roots, Settings' sub-pages
      // and this page, so they open offline (and as they are now) from here on.
      if (!navigator.onLine) return;
      const urls = [
        ...new Set<string>([...TAB_ROOTS, ...SETTINGS_PAGES, window.location.pathname]),
      ];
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
