// Shared by the service worker (src/app/sw.ts) and the page. No imports: the worker bundle
// must stay small.

/** Cache Storage name of the pages (HTML) the service worker keeps for offline opening. */
export const PAGES_CACHE = 'trackr-pages';

/** The tab roots kept ready offline after one online visit. */
export const TAB_ROOTS = ['/today', '/progress', '/activity', '/settings'] as const;

/**
 * Settings' sub-pages, kept ready offline too: they open read-only there (changing settings
 * needs a connection, flows/04-settings.md). The split's day pages are added by 4b.
 */
export const SETTINGS_PAGES = [
  '/settings/habits',
  '/settings/exercises',
  '/settings/split',
] as const;

/** 9a's offline state: what a page never saved on the phone opens as with no signal. */
export const OFFLINE_URL = '/offline';

/** Message from the page: cache these same-origin pages now (sent once per page load). */
export const WARM_PAGES = 'trackr:warm-pages';

/** The worker's URL (built by `serwist build` into public/). */
export const SW_URL = '/sw.js';
