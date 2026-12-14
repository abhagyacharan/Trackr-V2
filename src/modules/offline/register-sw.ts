// Registers the service worker (production builds only) and asks it to keep the tab roots
// ready for offline opening. `pnpm build` writes public/sw.js (serwist.config.js).
import { SW_URL, TAB_ROOTS, WARM_PAGES } from './constants';

let started = false;

export function registerServiceWorker(): void {
  if (started || process.env.NODE_ENV !== 'production') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  started = true;
  const sw = navigator.serviceWorker;
  sw.register(SW_URL, { scope: '/' })
    .then(() => sw.ready)
    .then((reg) => {
      // The page that registered the worker loaded before it existed: have the worker fetch
      // and keep the tab roots (and this page) so they open offline from now on.
      if (!navigator.onLine) return;
      const urls = [...new Set<string>([...TAB_ROOTS, window.location.pathname])];
      reg.active?.postMessage({ type: WARM_PAGES, urls });
    })
    .catch(() => {
      // No worker (private mode, unsupported): the app still works online.
    });
}
