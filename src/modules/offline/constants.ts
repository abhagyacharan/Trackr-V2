// Shared by the service worker (src/app/sw.ts) and the page. No imports: the worker bundle
// must stay small.

/** Cache Storage name of the pages (HTML) the service worker keeps for offline opening. */
export const PAGES_CACHE = 'trackr-pages';

/** The same pages as a new version fetched them, until it takes over (sw.ts). */
export const NEXT_PAGES_CACHE = 'trackr-pages-next';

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

/**
 * The summary page (3d) for no workout. A summary's address is new with every workout, and one
 * finished offline was never on the server, so no page can be kept per workout: this one copy
 * answers every /activity/<id> offline (sw.ts) and reads the id from the address.
 */
export const SUMMARY_SHELL = '/activity/summary';

/** M8's pages kept ready offline: training (3c), the past activities (3e), any summary (3d). */
export const WORKOUT_PAGES = ['/activity/now', '/activity/history', SUMMARY_SHELL] as const;

const SUMMARY_PATH =
  /^\/activity\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** The workout a summary's address names; null for every other page. */
export function workoutIdIn(pathname: string): string | null {
  return SUMMARY_PATH.exec(pathname)?.[1].toLowerCase() ?? null;
}

/** 9a's offline state: what a page never saved on the phone opens as with no signal. */
export const OFFLINE_URL = '/offline';

/** Message from the page: cache these same-origin pages now (sent once per page load). */
export const WARM_PAGES = 'trackr:warm-pages';

/** The worker's URL (built by `serwist build` into public/). */
export const SW_URL = '/sw.js';
