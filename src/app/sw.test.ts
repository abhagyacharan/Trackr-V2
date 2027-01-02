import 'fake-indexeddb/auto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NEXT_PAGES_CACHE,
  PAGES_CACHE,
  SUMMARY_SHELL,
  WARM_PAGES,
} from '@/modules/offline/constants';

// The real worker file in a small stand-in for a worker's scope: what a navigation is answered
// with online, offline and on a slow network. Cache Storage is a map.

const ORIGIN = 'https://trackr.test';
const A = '019b0000-0000-7000-8000-00000000000a';
const B = '019b0000-0000-7000-8000-00000000000b';

type Handler = (e: unknown) => void;
const handlers: Record<string, Handler[]> = {};
const stores = new Map<string, Map<string, Response>>();
const url = (r: RequestInfo | URL) =>
  new URL(r instanceof Request ? r.url : String(r), ORIGIN).href;

const openCache = (name: string) => {
  const store = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, store);
  return {
    match: async (r: RequestInfo | URL) => store.get(url(r))?.clone(),
    put: async (r: RequestInfo | URL, res: Response) => void store.set(url(r), res),
    delete: async (r: RequestInfo | URL) => store.delete(url(r)),
    keys: async () => [...store.keys()].map((k) => new Request(k)),
  };
};
const cached = () => [...(stores.get(PAGES_CACHE)?.keys() ?? [])].map((k) => new URL(k).pathname);

/** The network: the page each address answers, or no network at all. */
let network: ((path: string) => Response | Promise<Response>) | null;
const page = (body: string, status = 200) => {
  const res = new Response(body, { status });
  Object.defineProperty(res, 'type', { value: 'basic' });
  return res;
};

/** Opens an address as the browser does (a cold start, or Next's fallback when it is offline). */
async function navigate(path: string): Promise<{ status: number; body: string } | null> {
  const request = new Request(ORIGIN + path);
  Object.defineProperty(request, 'mode', { value: 'navigate' });
  let answer: Promise<Response> | undefined;
  const event = Object.assign(new Event('fetch'), {
    request,
    respondWith: (r: Promise<Response>) => (answer = r),
    waitUntil: () => undefined,
  });
  for (const fn of handlers.fetch) fn(event);
  const res = await answer?.catch(() => undefined);
  return res ? { status: res.status, body: await res.text() } : null;
}
async function warm(urls: string[]) {
  const waits: Promise<unknown>[] = [];
  const event = {
    data: { type: WARM_PAGES, urls },
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  };
  for (const fn of handlers.message) fn(event);
  await Promise.all(waits);
}

/** One of the worker's own steps, as the browser runs it: done when all it waits for is. */
async function lifecycle(type: 'install' | 'activate') {
  const waits: Promise<unknown>[] = [];
  const event = Object.assign(new Event(type), {
    waitUntil: (p: Promise<unknown>) => void waits.push(p),
  });
  for (const fn of handlers[type]) fn(event);
  await Promise.all(waits);
}
const silent = () => new Promise<Response>(() => undefined);

beforeAll(async () => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('__WB_DISABLE_DEV_LOGS', true);
  vi.stubGlobal('location', new URL(ORIGIN));
  vi.stubGlobal('registration', { scope: `${ORIGIN}/` });
  vi.stubGlobal('ExtendableEvent', Event);
  vi.stubGlobal('FetchEvent', Event);
  vi.stubGlobal('skipWaiting', async () => undefined);
  vi.stubGlobal('clients', { claim: async () => undefined });
  vi.stubGlobal('__SW_MANIFEST', []);
  vi.stubGlobal('caches', {
    open: async (name: string) => openCache(name),
    has: async (name: string) => stores.has(name),
    delete: async (name: string) => stores.delete(name),
    match: async (r: RequestInfo | URL, o: { cacheName: string }) =>
      openCache(o.cacheName).match(r),
  });
  vi.stubGlobal('addEventListener', (type: string, fn: Handler) =>
    (handlers[type] ??= []).push(fn),
  );
  vi.stubGlobal('fetch', async (r: RequestInfo | URL) => {
    if (!network) throw new TypeError('Failed to fetch');
    return network(new URL(url(r)).pathname);
  });
  await import('./sw');
});
beforeEach(() => {
  stores.clear();
  network = (path) => page(`page of ${path}`);
});
afterEach(() => vi.useRealTimers());

describe('a workout’s summary page', () => {
  it('online is the server’s, its 404 included, and none is kept', async () => {
    expect(await navigate(`/activity/${A}`)).toEqual({
      status: 200,
      body: `page of /activity/${A}`,
    });
    network = () => page('Nothing here', 404);
    await warm([SUMMARY_SHELL]);
    expect(await navigate(`/activity/${B}`)).toEqual({ status: 404, body: 'Nothing here' });
    expect(cached()).toEqual([]);
  });

  it('offline, every one opens as the one shared page, also never seen before', async () => {
    await warm([SUMMARY_SHELL, '/activity/now']);
    await navigate(`/activity/${A}`);
    network = null;
    for (const path of [`/activity/${A}`, `/activity/${B}`, `/activity/${B}?from=x`]) {
      expect((await navigate(path))?.body).toBe(`page of ${SUMMARY_SHELL}`);
    }
    expect((await navigate('/activity/now'))?.body).toBe('page of /activity/now');
  });

  it('on a network that does not answer, comes after 4 seconds', async () => {
    await warm([SUMMARY_SHELL]);
    network = () => new Promise<Response>(() => undefined);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const answer = navigate(`/activity/${B}`);
    await vi.advanceTimersByTimeAsync(4_100);
    expect((await answer)?.body).toBe(`page of ${SUMMARY_SHELL}`);
  });

  it('is not used for other pages: one never saved is not answered with it', async () => {
    await warm([SUMMARY_SHELL]);
    network = null;
    // (the offline page itself comes from the precache, which is empty here)
    expect((await navigate(`/progress/${A}`))?.body).not.toBe(`page of ${SUMMARY_SHELL}`);
    expect((await navigate('/activity/history'))?.body).not.toBe(`page of ${SUMMARY_SHELL}`);
  });
});

describe('opening the app never waits for ever', () => {
  it('a new version takes over without the network, with the pages it fetched before', async () => {
    await warm(['/today', '/progress']);
    network = (path) => (path === '/progress' ? page('', 500) : page(`new ${path}`));
    await lifecycle('install');
    // Until it takes over, the old pages are the ones that open.
    expect(await stores.get(PAGES_CACHE)?.get(`${ORIGIN}/today`)?.clone().text()).toBe(
      'page of /today',
    );

    network = silent; // the browser holds every page load until this is done
    await lifecycle('activate');
    expect(cached()).toEqual(['/today']);
    expect(stores.has(NEXT_PAGES_CACHE)).toBe(false);
    network = null;
    expect((await navigate('/today'))?.body).toBe('new /today');
  });

  it('a new version that cannot fetch the pages is not installed, and the old ones stay', async () => {
    await warm(['/today', '/progress']);
    network = null;
    await expect(lifecycle('install')).rejects.toThrow('Failed to fetch');
    expect(cached()).toEqual(['/today', '/progress']);
    expect((await navigate('/today'))?.body).toBe('page of /today');
  });

  it('a first install with nothing saved needs no pages', async () => {
    network = null;
    await lifecycle('install');
    await lifecycle('activate');
    expect(cached()).toEqual([]);
  });

  it.each(['/today', '/today?add=1', `/activity/${A}`])(
    '%s with no saved copy gives up on a silent network after 12 seconds',
    async (path) => {
      network = silent;
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let done = false;
      const answer = navigate(path).finally(() => (done = true));
      await vi.advanceTimersByTimeAsync(11_000);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1_100);
      // (the offline page comes from the precache, which is empty here: an error, but an answer)
      expect(done).toBe(true);
      await answer;
    },
  );

  it('/today?add=1 opens from the saved page after 4 seconds', async () => {
    await warm(['/today']);
    network = silent;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const answer = navigate('/today?add=1');
    await vi.advanceTimersByTimeAsync(4_100);
    expect((await answer)?.body).toBe('page of /today');
  });
});
