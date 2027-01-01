// The service worker (decisions 2026-12-14 "Serwist built after next build"). Bundled by
// `serwist build` (serwist.config.js) into public/sw.js with the precache manifest injected;
// registered only in production builds (src/modules/offline/register-sw.ts).
// - Precache: the built app shell and static assets (/_next/static, public/, prerendered pages).
// - Pages: NetworkFirst with a cached fallback, so the tab roots open with no signal after one
//   online visit. The page asks for the tab roots and Settings' sub-pages to be cached on
//   load (WARM_PAGES). A workout's summary (/activity/<id>) opens offline from one shared copy
//   that holds no workout and reads its id from the address. A page never saved opens as 9a's offline page (/offline, precached).
// - Never /api/*: the app keeps its data in IndexedDB itself. A new version takes over on
//   the next load (skipWaiting + clientsClaim).
import {
  CacheableResponsePlugin,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  StaleWhileRevalidate,
  type PrecacheEntry,
  type RouteMatchCallbackOptions,
} from 'serwist';
import {
  OFFLINE_URL,
  PAGES_CACHE,
  SUMMARY_SHELL,
  TAB_ROOTS,
  WARM_PAGES,
  workoutIdIn,
} from '../modules/offline/constants';

// The worker's global scope, typed only as far as this file needs it (the project's lib is
// "dom"; adding "webworker" would clash with it).
type WorkerScope = {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  location: Location;
  addEventListener(
    type: 'message',
    fn: (e: { data: unknown; waitUntil(p: Promise<unknown>): void }) => void,
  ): void;
  addEventListener(
    type: 'activate',
    fn: (e: { waitUntil(p: Promise<unknown>): void }) => void,
  ): void;
};
declare const self: WorkerScope;

const sameOrigin = (url: URL) => url.origin === self.location.origin;
const isApi = (url: URL) => url.pathname === '/api' || url.pathname.startsWith('/api/');

const pageStrategy = new NetworkFirst({
  cacheName: PAGES_CACHE,
  // Gym signal: a page that has not answered in 4 s comes from the cache instead.
  networkTimeoutSeconds: 4,
  // Next adds Vary (RSC headers); a navigation and the warm-up fetch must hit the same entry.
  matchOptions: { ignoreVary: true },
  plugins: [
    // Only real pages: never a redirect (signed out) or an error page.
    new CacheableResponsePlugin({ statuses: [200] }),
    new ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 30 * 24 * 60 * 60 }),
  ],
});

/**
 * /activity/<id>: the server's page while it answers (a real 404 included), else the shared
 * summary page. What the server sends is never kept: a copy per workout would say nothing more,
 * and one finished offline has none.
 */
const summaryStrategy = new NetworkFirst({
  cacheName: PAGES_CACHE,
  networkTimeoutSeconds: 4,
  matchOptions: { ignoreVary: true },
  plugins: [
    {
      cacheKeyWillBeUsed: async () => new URL(SUMMARY_SHELL, self.location.origin).href,
      cacheWillUpdate: async () => null,
    },
  ],
});

const serwist: Serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      // A tab root with a query (the island's + is /today?add=1): the network, and offline the
      // cached plain page, which reads its query when it starts. Read-only: a URL with a query
      // is never written to the cache.
      matcher: ({ request, url }: RouteMatchCallbackOptions) =>
        request.mode === 'navigate' &&
        sameOrigin(url) &&
        url.search !== '' &&
        (TAB_ROOTS as readonly string[]).includes(url.pathname),
      handler: async ({ request, url }): Promise<Response> => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(PAGES_CACHE);
          return (
            (await cache.match(url.origin + url.pathname, { ignoreVary: true })) ??
            (await serwist.matchPrecache(OFFLINE_URL)) ??
            Response.error()
          );
        }
      },
    },
    {
      // With or without a query: the page does not read one.
      matcher: ({ request, url }: RouteMatchCallbackOptions) =>
        request.mode === 'navigate' && sameOrigin(url) && workoutIdIn(url.pathname) !== null,
      handler: summaryStrategy,
    },
    {
      // Plain page URLs only: links with a query (reset and verify tokens, ?next=) are never
      // kept, and go to the network as if there were no worker.
      matcher: ({ request, url }: RouteMatchCallbackOptions) =>
        request.mode === 'navigate' && sameOrigin(url) && !isApi(url) && url.search === '',
      handler: pageStrategy,
    },
    {
      // Same-origin files outside the precache (the web manifest, the favicon route).
      matcher: ({ request, url }: RouteMatchCallbackOptions) =>
        sameOrigin(url) &&
        !isApi(url) &&
        request.mode !== 'navigate' &&
        ['image', 'font', 'style', 'script', 'manifest'].includes(request.destination),
      handler: new StaleWhileRevalidate({
        cacheName: 'trackr-assets',
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }),
          new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 }),
        ],
      }),
    },
  ],
  // No signal and no saved copy: 9a's offline page, never the browser's error.
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.mode === 'navigate' }],
  },
});

/** Fetch same-origin pages and keep the good ones, as if they had been visited. */
async function warmPages(urls: readonly string[]) {
  const cache = await caches.open(PAGES_CACHE);
  await Promise.all(
    urls.map(async (u) => {
      try {
        const url = new URL(u, self.location.origin);
        if (!sameOrigin(url) || isApi(url) || url.search !== '') return;
        const res = await fetch(url, { credentials: 'same-origin', redirect: 'manual' });
        if (res.status === 200 && res.type === 'basic') await cache.put(url.href, res);
      } catch {
        // offline or refused: the page stays as it was
      }
    }),
  );
}

self.addEventListener('message', (event) => {
  const data = event.data as { type?: unknown; urls?: unknown } | null;
  if (data?.type !== WARM_PAGES || !Array.isArray(data.urls)) return;
  event.waitUntil(warmPages(data.urls.filter((u): u is string => typeof u === 'string')));
});

// A new version's pages may point at chunks the new precache no longer has: refresh them,
// and drop the ones that cannot be fetched now.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES_CACHE);
      const keys = await cache.keys();
      await Promise.all(
        keys.map(async (req) => {
          try {
            const res = await fetch(req.url, { credentials: 'same-origin', redirect: 'manual' });
            if (res.status === 200 && res.type === 'basic') await cache.put(req, res);
            else await cache.delete(req);
          } catch {
            await cache.delete(req);
          }
        }),
      );
    })(),
  );
});

serwist.addEventListeners();
