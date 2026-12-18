// Reads kept for offline (spec m2-progress-habits §2 and Q2): 2a (GET /api/progress) and 2b
// (GET /api/progress/[exerciseId]) open from the last answer kept in the user's offline
// database, then revalidate: when they mount, on `online`, and after a sync batch applied.
// Not React: use-progress.ts reads these through subscribe/snapshot.
//
// - The cached copy shows at once; a network answer always wins over it, even if the
//   database answers later.
// - Status: 'ready' once there is data (cached or fresh) and the last answer was not a
//   failure; 'offline' when the network failed (or went away) and a copy is shown; 'error'
//   when the server failed, or the network failed with nothing to show; 'not_found' when
//   the lift is not the user's (404): its cached copy is deleted.
// - Lifts: only the first page is kept; loadMore appends pages in memory, and a
//   revalidation fetches again as many pages as were shown.
import type { LiftDto, LiftRange, ProgressDto } from '@/modules/progress/types';
import type { OfflineEngine } from './engine';

export type ReadStatus = 'loading' | 'ready' | 'offline' | 'error' | 'not_found';

export type ReadSnapshot<T> = {
  data: T | null;
  status: ReadStatus;
  loadingMore: boolean;
  /** When the copy shown was fetched from the server (ISO); null with no data. */
  fetchedAt: string | null;
};

type Outcome = 'pending' | 'ok' | 'network' | 'error' | 'not_found';

export type Fetched<T> =
  { kind: 'ok'; data: T } | { kind: 'network' } | { kind: 'error' } | { kind: 'not_found' };

/** GET `path` through the engine and read `{ ok: true, data }`. Never throws. */
export async function getJson<T>(engine: OfflineEngine, path: string): Promise<Fetched<T>> {
  if (!engine.isOnline()) return { kind: 'network' };
  let res: Response;
  try {
    res = await engine.get(path);
  } catch {
    return { kind: 'network' };
  }
  if (res.status === 404) return { kind: 'not_found' };
  if (!res.ok) return { kind: 'error' };
  try {
    const body = (await res.json()) as { ok?: boolean; data?: T };
    return body.ok && body.data ? { kind: 'ok', data: body.data } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

/** The cache key of a lift's first page. */
export const liftKey = (exerciseId: string, range: LiftRange) => `lift:${exerciseId}:${range}`;
export const PROGRESS_KEY = 'progress';

export abstract class CachedRead<T> {
  snapshot: ReadSnapshot<T> = {
    data: null,
    status: 'loading',
    loadingMore: false,
    fetchedAt: null,
  };
  private listeners = new Set<() => void>();
  private outcome: Outcome = 'pending';
  /** A network answer arrived: the database's copy must not replace it. */
  private fresh = false;
  /** Bumps on start and stop: answers from an earlier run are dropped. */
  protected gen = 0;
  /** Bumps on each revalidation: only the latest answer applies. */
  protected req = 0;

  constructor(
    protected readonly engine: OfflineEngine,
    readonly key: string,
  ) {
    // Opened again in this session: show what the tab already has at once (then revalidate).
    const held = engine.peekCacheRecord(key);
    if (held !== undefined) {
      this.snapshot = {
        data: this.normalize(held.data as T),
        status: 'ready',
        loadingMore: false,
        fetchedAt: held.fetchedAt,
      };
    }
  }

  /** A copy cached by an older version, in today's shape (M7 added fields). */
  protected normalize(data: T): T {
    return data;
  }

  /** A network read; `cache` is what to keep in the database (the first page for lifts). */
  protected abstract fetchFresh(): Promise<Fetched<{ data: T; cache: T }>>;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  protected set(patch: Partial<ReadSnapshot<T>>, outcome?: Outcome) {
    if (outcome) this.outcome = outcome;
    const data = patch.data !== undefined ? patch.data : this.snapshot.data;
    this.snapshot = { ...this.snapshot, ...patch, status: this.statusOf(data) };
    for (const fn of this.listeners) fn();
  }

  private statusOf(data: T | null): ReadStatus {
    switch (this.outcome) {
      case 'not_found':
        return 'not_found';
      case 'ok':
        return 'ready';
      case 'network':
        return data ? 'offline' : 'error';
      case 'error':
        return 'error';
      case 'pending':
        return data ? 'ready' : 'loading';
    }
  }

  /** Show the cached copy, revalidate, and keep revalidating; returns the stop function. */
  start(): () => void {
    const gen = ++this.gen;
    void this.engine.readCacheRecord(this.key).then((cached) => {
      if (gen !== this.gen || this.fresh || cached === undefined) return;
      if (this.outcome === 'not_found') return;
      this.set({ data: this.normalize(cached.data as T), fetchedAt: cached.fetchedAt });
    });
    const onOnline = () => void this.revalidate();
    const onOffline = () => {
      if (this.snapshot.data) this.set({}, 'network');
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    const offSynced = this.engine.onSynced(onOnline);
    void this.revalidate();
    return () => {
      this.gen += 1;
      offSynced();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    };
  }

  /** Fetch again now (Retry). Without anything shown it reads as loading meanwhile. */
  retry(): Promise<void> {
    if (!this.snapshot.data && this.outcome !== 'pending') this.set({}, 'pending');
    return this.revalidate();
  }

  async revalidate(): Promise<void> {
    const gen = this.gen;
    const req = ++this.req;
    const r = await this.fetchFresh();
    if (gen !== this.gen || req !== this.req) return;
    switch (r.kind) {
      case 'ok':
        this.fresh = true;
        this.set(
          { data: r.data.data, fetchedAt: this.engine.writeCache(this.key, r.data.cache) },
          'ok',
        );
        break;
      case 'not_found':
        this.fresh = true;
        this.engine.deleteCache(this.key);
        this.set({ data: null, loadingMore: false, fetchedAt: null }, 'not_found');
        break;
      case 'network':
        this.set({}, 'network');
        break;
      case 'error':
        this.set({}, 'error');
        break;
    }
  }
}

/** 2a: GET /api/progress. */
export class ProgressRead extends CachedRead<ProgressDto> {
  constructor(engine: OfflineEngine) {
    super(engine, PROGRESS_KEY);
  }

  protected override normalize(data: ProgressDto): ProgressDto {
    if (data.lifts.every((l) => l.stalledSince !== undefined)) return data;
    return {
      ...data,
      lifts: data.lifts.map((l) => ({ ...l, stalledSince: l.stalledSince ?? null })),
    };
  }

  protected async fetchFresh(): Promise<Fetched<{ data: ProgressDto; cache: ProgressDto }>> {
    const r = await getJson<ProgressDto>(this.engine, '/api/progress');
    if (r.kind === 'not_found') return { kind: 'error' };
    return r.kind === 'ok' ? { kind: 'ok', data: { data: r.data, cache: r.data } } : r;
  }
}

/** 2b: GET /api/progress/[exerciseId]?range=…, history 20 days a page (cursor). */
export class LiftRead extends CachedRead<LiftDto> {
  /** Pages shown (1 + each loadMore that landed): a revalidation fetches as many. */
  private pages = 1;

  constructor(
    engine: OfflineEngine,
    readonly exerciseId: string,
    readonly range: LiftRange,
  ) {
    super(engine, liftKey(exerciseId, range));
  }

  protected override normalize(data: LiftDto): LiftDto {
    if (data.insights) return data;
    return { ...data, insights: { stall: null, sleep: null } };
  }

  private page(cursor?: string): Promise<Fetched<LiftDto>> {
    return fetchLiftPage(this.engine, this.exerciseId, this.range, cursor);
  }

  protected async fetchFresh(): Promise<Fetched<{ data: LiftDto; cache: LiftDto }>> {
    const first = await this.page();
    if (first.kind !== 'ok') return first;
    let data = first.data;
    let pages = 1;
    // The pages already shown, again: an edit on an older day (2c) shows where it was.
    while (pages < this.pages && data.nextCursor) {
      const more = await this.page(data.nextCursor);
      if (more.kind !== 'ok') break; // keep what came; loadMore can try the rest
      data = appendPage(data, more.data);
      pages += 1;
    }
    this.pages = pages;
    return { kind: 'ok', data: { data, cache: first.data } };
  }

  /** The next page of history, appended in memory. */
  async loadMore(): Promise<void> {
    const shown = this.snapshot.data;
    if (!shown?.nextCursor || this.snapshot.loadingMore) return;
    const gen = this.gen;
    const req = this.req;
    this.set({ loadingMore: true });
    const r = await this.page(shown.nextCursor);
    if (gen !== this.gen) return;
    if (req !== this.req || this.snapshot.data !== shown) {
      // A revalidation started meanwhile: it brings its own pages.
      this.set({ loadingMore: false });
      return;
    }
    if (r.kind === 'ok') {
      this.pages += 1;
      this.set({ data: appendPage(shown, r.data), loadingMore: false });
    } else if (r.kind === 'not_found') {
      this.engine.deleteCache(this.key);
      this.set({ data: null, loadingMore: false, fetchedAt: null }, 'not_found');
    } else {
      // Nothing more shown; the list stays as it is and loadMore can be called again.
      this.set({ loadingMore: false });
    }
  }
}

/** One page of GET /api/progress/[exerciseId]. */
function fetchLiftPage(
  engine: OfflineEngine,
  exerciseId: string,
  range: LiftRange,
  cursor?: string,
): Promise<Fetched<LiftDto>> {
  const q = new URLSearchParams({ range });
  if (cursor) q.set('cursor', cursor);
  return getJson<LiftDto>(
    engine,
    `/api/progress/${encodeURIComponent(exerciseId)}?${q.toString()}`,
  );
}

/** A warmed lift younger than this is not fetched again (unless a batch applied since). */
export const WARM_FRESH_MS = 60 * 60 * 1000;

const warming = new WeakMap<OfflineEngine, Set<string>>();

/**
 * Keep these lifts' 2b data (range 3M, the first page: what 2b opens on) in the offline cache,
 * so a lift opens offline without a visit online first. 2a calls it next to warmPages. One
 * request at a time, online only; a copy that is still fresh is skipped; a 404 deletes the
 * copy; the first network failure stops the run. Never throws.
 */
export async function warmLifts(engine: OfflineEngine, ids: readonly string[]): Promise<void> {
  let busy = warming.get(engine);
  if (!busy) {
    busy = new Set();
    warming.set(engine, busy);
  }
  for (const id of ids) {
    if (!engine.isOnline()) return;
    const key = liftKey(id, '3m');
    if (busy.has(key)) continue;
    busy.add(key);
    try {
      const rec = await engine.readCacheRecord(key);
      if (rec && engine.isFresh(rec, WARM_FRESH_MS)) continue;
      const r = await fetchLiftPage(engine, id, '3m');
      if (r.kind === 'ok') engine.writeCache(key, r.data);
      else if (r.kind === 'not_found') engine.deleteCache(key);
      else if (r.kind === 'network') return;
    } catch {
      return;
    } finally {
      busy.delete(key);
    }
  }
}

/** `page`'s history after `shown`'s (days already shown are not repeated). */
function appendPage(shown: LiftDto, page: LiftDto): LiftDto {
  const seen = new Set(shown.history.map((h) => h.date));
  return {
    ...shown,
    history: [...shown.history, ...page.history.filter((h) => !seen.has(h.date))],
    nextCursor: page.nextCursor,
  };
}
