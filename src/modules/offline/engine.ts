// The offline engine (spec m1-core-loop §3): owns one user's store, the in-memory copy of it,
// and the sync loop. Not React: the provider and useToday read it through subscribe/view.
//
// Rules it keeps (CLAUDE.md, architecture.md, decisions 2026-12-14 "Sync rules"):
// - Every logging write goes into the queue first and shows at once (the view is the cached
//   bootstrap with the queue applied on top); POST /api/sync sends the queue in order, in
//   batches of at most 100, on start, on `online`, after each write, and with backoff.
// - Applied and rejected mutations leave the queue; rejections are final. A rejected
//   set.upsert moves to `failed` ("sync failed", Retry). Anything the server did not report
//   (it stopped on its own failure) stays queued, in order, and is sent again.
// - exercise.adopt refused with `exercise_exists` (the user already has that name): the
//   sets that used the adopted id are pointed at the user's own exercise and queued again.
// - The server's PR flags replace the client's preview.
// - A habit tick replaces an unsent tick of the same habit and date; a rejected tick (habit
//   archived or gone) leaves the queue like any other rejection, so the view falls back to
//   the server's state.
// - Workouts (M8, workout-book.ts): every change is a whole-state workout.upsert at the end of
//   the queue. None replaces an earlier one, so sets and their workout are sent in the order
//   they happened. A rejected one leaves the queue, the view falls back to the server's state
//   (read again at once) and the book remembers it, so a screen can say so.
// - Reads kept for offline (2a, 2b; use-progress.ts) live in the same database, through
//   readCache / writeCache / deleteCache, and refetch when a batch applies (onSynced).
// - 401 stops syncing and keeps the queue (signed out); 429 waits for Retry-After.
import { newId } from '@/lib/id';
import { catalogExercise, nameKey } from '@/modules/exercises/catalog';
import { MAX_MUTATIONS, type Mutation, type SyncResponse } from '@/modules/sync/schema';
import type { SetDto, TodayBootstrap } from '@/modules/today/types';
import type { OfflineStore } from './store';
import type {
  CacheRecord,
  FailedItem,
  LogSetInput,
  LogSetResult,
  QueueItem,
  SetUpsertMutation,
  TodayStatus,
} from './types';
import { applyMutations, serverFlagMap } from './view';
import { WORKOUTS_LOCAL_KEY, WorkoutBook } from './workout-book';

export type TodayView = {
  data: TodayBootstrap | null;
  status: TodayStatus;
  /** Mutations waiting to sync, not counting catalogue adoptions ("N waiting to sync"). */
  pending: number;
  /** Ids of sets with a queued (or in-flight) write: the per-set waiting icon. */
  pendingIds: Set<string>;
  /** Ids of sets the server rejected: the "sync failed" mark. */
  failedIds: Set<string>;
  /** When the cached bootstrap shown was fetched from the server (ISO); null with no data. */
  fetchedAt: string | null;
  /** The session ended (401): syncing stopped, the queue is kept until signed in again. */
  signedOut: boolean;
};

export type EngineOptions = {
  userId: string;
  store: Promise<OfflineStore>;
  fetch?: typeof fetch;
  now?: () => Date;
  online?: () => boolean;
  random?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  /**
   * Web Locks, so only one tab of the user sends the queue at a time (default
   * `navigator.locks`; without it each tab sends on its own, as before).
   */
  locks?: LockManagerLike | null;
};

/** The part of the Web Locks API the engine uses. */
export type LockManagerLike = {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
};

/** Unsynced work: queued writes (not counting adoptions) and sets the server rejected. */
export type Unsynced = { pending: number; failed: number };

/** Longest wait between automatic retries. */
export const MAX_BACKOFF_MS = 60_000;
const BASE_BACKOFF_MS = 1_000;

type FetchStatus = 'loading' | 'ready' | 'offline' | 'error';

const setIdOf = (m: Mutation): string | null =>
  m.type === 'set.upsert' ? m.set.id : m.type === 'set.delete' ? m.id : null;

export class OfflineEngine {
  readonly userId: string;
  private readonly storePromise: Promise<OfflineStore>;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => Date;
  private readonly online: () => boolean;
  private readonly random: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;

  private queue: QueueItem[] = [];
  private failed: FailedItem[] = [];
  private boots = new Map<string, TodayBootstrap>();
  /** When each bootstrap in `boots` was last fetched from the server (ISO). */
  private bootFetched = new Map<string, string>();
  private fetchStatus = new Map<string, FetchStatus>();
  private loads = new Map<string, Promise<void>>();
  /** A catchUpHealth() on its way. */
  private healthRun: Promise<void> | null = null;
  private inFlight = new Set<string>();
  /** Sets deleted this session, for Undo. */
  private deleted = new Map<string, SetDto>();
  /** Adopted exercise id → catalogue key, for adoptions refused with `exercise_exists`. */
  private refusedAdoptions = new Map<string, string>();
  private watched = new Map<string, number>();
  private listeners = new Set<() => void>();
  private syncedListeners = new Set<() => void>();
  /** Cached reads (use-progress.ts) as last read or written on this page. */
  /** null: deleted on this page (the database delete may still be on its way). */
  private cache = new Map<string, CacheRecord | null>();
  /** When a sync batch last applied something (ms): cached reads older than it are stale. */
  private lastApplied = 0;
  private version = 0;
  private views = new Map<string, { version: number; view: TodayView }>();
  private seqCounter = 0;
  private syncing: Promise<void> | null = null;
  private again = false;
  private failures = 0;
  /** Backoff after a network or server failure; a new write may cut it short. */
  private retryAt = 0;
  /** Retry-After from a 429: always waited for. */
  private hardUntil = 0;
  private timer: unknown = null;
  private appliedVersion = 0;
  private signedOut = false;
  private closed = false;
  private writes: Promise<void> = Promise.resolve();
  private readonly locks: LockManagerLike | null;
  /** The database opened: the queue in IndexedDB is the one source of truth for sending. */
  private storeOk = false;
  readonly ready: Promise<void>;
  /** The running workout, and what this device knows of finished ones (M8). */
  readonly workouts: WorkoutBook = new WorkoutBook(this);

  constructor(opts: EngineOptions) {
    this.userId = opts.userId;
    this.storePromise = opts.store;
    this.fetchFn = opts.fetch ?? ((...a) => globalThis.fetch(...a));
    this.now = opts.now ?? (() => new Date());
    this.online =
      opts.online ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false);
    this.random = opts.random ?? Math.random;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
    this.locks =
      opts.locks !== undefined
        ? opts.locks
        : ((globalThis.navigator as { locks?: LockManagerLike } | undefined)?.locks ?? null);
    this.ready = this.storePromise
      .then(async (s) => ({ ...(await s.load()), local: await s.getCache(WORKOUTS_LOCAL_KEY) }))
      .then(({ queue, failed, bootstraps, local }) => {
        // Anything done before the store opened is newer than what it held.
        const known = new Set(this.queue.map((q) => q.mid));
        this.queue = [...queue.filter((q) => !known.has(q.mid)), ...this.queue].sort(
          (a, b) => a.seq - b.seq,
        );
        const failedKnown = new Set(this.failed.map((f) => f.mid));
        this.failed = [...failed.filter((f) => !failedKnown.has(f.mid)), ...this.failed];
        for (const b of bootstraps) {
          if (this.boots.has(b.date)) continue;
          this.boots.set(b.date, b.data);
          this.bootFetched.set(b.date, b.fetchedAt);
        }
        this.workouts.restore(local?.data);
        this.storeOk = true;
        this.bump();
      })
      .catch(() => {
        // No IndexedDB (private mode, blocked): the engine still works in memory.
      });
  }

  // ---- React glue -------------------------------------------------------------------------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private bump() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  /** Changes whenever anything a view shows may have changed. */
  get revision(): number {
    return this.version;
  }

  /** Goes up with each batch the server answered: what was asked before it may be older. */
  get appliedMark(): number {
    return this.appliedVersion;
  }

  /** Tell the subscribers that something kept outside the engine (the workout book) changed. */
  touch(): void {
    this.bump();
  }

  /** The clock the engine runs on. */
  time(): Date {
    return this.now();
  }

  /** The cached bootstraps as the server answered them (applied batches folded in), freshest first. */
  cachedDays(): TodayBootstrap[] {
    const at = (date: string) => Date.parse(this.bootFetched.get(date) ?? '') || 0;
    return [...this.boots.entries()]
      .sort(([a], [b]) => at(b) - at(a) || (a < b ? 1 : -1))
      .map(([, data]) => data);
  }

  /** Today's view for `date`: a stable object until something changes. */
  view(date: string): TodayView {
    const cached = this.views.get(date);
    if (cached && cached.version === this.version) return cached.view;

    const boot = this.boots.get(date) ?? null;
    const data = boot ? applyMutations(boot, this.overlay()) : null;
    const fetched = this.fetchStatus.get(date);
    let status: TodayStatus;
    if (this.signedOut) status = 'error';
    else if (!this.online() || fetched === 'offline') status = 'offline';
    else if (fetched === 'error') status = 'error';
    else if (data) status = 'ready';
    else status = 'loading';

    const pendingIds = new Set<string>();
    let pending = 0;
    for (const q of this.queue) {
      if (q.mutation.type !== 'exercise.adopt') pending += 1;
      const id = setIdOf(q.mutation);
      if (id) pendingIds.add(id);
    }
    const failedIds = new Set(this.failed.map((f) => f.mutation.set.id));
    const view: TodayView = {
      data,
      status,
      pending,
      pendingIds,
      failedIds,
      fetchedAt: data ? (this.bootFetched.get(date) ?? null) : null,
      signedOut: this.signedOut,
    };
    this.views.set(date, { version: this.version, view });
    return view;
  }

  /** Failed sets first (they were written earlier), then the queue. */
  overlay(): Mutation[] {
    const out: Mutation[] = [];
    for (const f of this.failed) {
      if (f.adopt) {
        out.push({
          type: 'exercise.adopt',
          mid: f.mid,
          id: f.adopt.id,
          catalogKey: f.adopt.catalogKey,
        });
      }
      out.push(f.mutation);
    }
    for (const q of this.queue) out.push(q.mutation);
    return out;
  }

  /** Start network work: sync now and on `online`. Call stop() to detach. */
  start(): () => void {
    const onOnline = () => {
      this.retryAt = 0;
      this.bump();
      for (const d of this.watched.keys()) void this.load(d);
      void this.sync();
    };
    const onOffline = () => this.bump();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    void this.sync();
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
      this.cancelTimer();
    };
  }

  /**
   * Keep `date` fresh while watched: loads it now (unless it was fetched on this page less than
   * `maxAgeMs` ago) and after each synced batch.
   */
  watch(date: string, maxAgeMs = 0): () => void {
    this.watched.set(date, (this.watched.get(date) ?? 0) + 1);
    const age = this.now().getTime() - Date.parse(this.bootFetched.get(date) ?? '');
    if (!(this.loadedFresh(date) && age < maxAgeMs)) void this.load(date);
    return () => {
      const n = (this.watched.get(date) ?? 1) - 1;
      if (n <= 0) this.watched.delete(date);
      else this.watched.set(date, n);
    };
  }

  // ---- writes ----------------------------------------------------------------------------

  /** Queue a set (and the catalogue adoption it needs). Returns its id and the PR preview. */
  logSet(input: LogSetInput): LogSetResult {
    const muts: Mutation[] = [];
    let exerciseId = input.exerciseId;
    let adopted = false;
    if (!exerciseId) {
      if (!input.catalogKey) throw new Error('logSet needs an exerciseId or a catalogKey');
      const own = this.findOwnExercise(input.catalogKey, input.date);
      if (own) exerciseId = own;
      else {
        exerciseId = newId();
        adopted = true;
        muts.push({
          type: 'exercise.adopt',
          mid: newId(),
          id: exerciseId,
          catalogKey: input.catalogKey,
        });
      }
    }

    const id = input.id ?? newId();
    const before = input.id ? this.findSet(input.id) : undefined;
    const set: SetUpsertMutation['set'] = {
      id,
      exerciseId,
      date: input.date,
      weightG: input.weightG,
      reps: input.reps,
      // An edit keeps its place in the order sets were logged.
      loggedAt: before?.loggedAt ?? this.now().toISOString(),
    };
    muts.push({ type: 'set.upsert', mid: newId(), set });

    this.dropFailed((f) => f.mutation.set.id === id);
    this.dropQueued((q) => q.mutation.type === 'set.upsert' && q.mutation.set.id === id);
    this.enqueue(muts);

    const shown = this.view(input.date).data?.todaySets.find((s) => s.id === id);
    const preview = shown
      ? { prKind: shown.prKind, firstLog: shown.firstLog }
      : { prKind: null, firstLog: adopted };
    return { id, preview };
  }

  deleteSet(id: string): void {
    const snap = this.findSet(id);
    if (snap) this.deleted.set(id, snap);
    this.dropFailed((f) => f.mutation.set.id === id);
    this.dropQueued((q) => q.mutation.type === 'set.upsert' && q.mutation.set.id === id);
    // Sent even when the set never reached the server: deleting a missing set is applied.
    this.enqueue([{ type: 'set.delete', mid: newId(), id }]);
  }

  /**
   * Undo a delete: drop the queued delete if not sent yet, and write the set back (same id).
   * The write-back is harmless when the delete never left, and needed when it did (from this
   * tab or another one holding the sync lock).
   */
  undoDelete(id: string): void {
    const snap = this.deleted.get(id);
    this.dropQueued((q) => q.mutation.type === 'set.delete' && q.mutation.id === id);
    if (!snap) return;
    this.deleted.delete(id);
    const { id: sid, exerciseId, date, weightG, reps, loggedAt } = snap;
    this.enqueue([
      {
        type: 'set.upsert',
        mid: newId(),
        set: { id: sid, exerciseId, date, weightG, reps, loggedAt },
      },
    ]);
  }

  chooseDay(date: string, splitDayId: string | null): void {
    this.dropQueued((q) => q.mutation.type === 'day.choose' && q.mutation.date === date);
    this.enqueue([{ type: 'day.choose', mid: newId(), date, splitDayId }]);
  }

  /** Tick (or untick) a habit for `date`; an unsent tick of the same habit and date is replaced. */
  tickHabit(date: string, habitId: string, done: boolean): void {
    this.dropQueued(
      (q) =>
        q.mutation.type === 'habit.tick' &&
        q.mutation.habitId === habitId &&
        q.mutation.date === date,
    );
    this.enqueue([{ type: 'habit.tick', mid: newId(), habitId, date, done }]);
  }

  /** Queue workout mutations, in order, after everything already waiting (workout-book.ts). */
  queueWorkouts(muts: Extract<Mutation, { type: 'workout.upsert' | 'workout.delete' }>[]): void {
    this.enqueue(muts);
  }

  /**
   * Take over what other tabs of this user wrote to IndexedDB: the queue, the failed sets and
   * newer bootstraps. A workout's whole state is written each time, so it must start from the
   * latest one, or a finish made in another tab would be undone.
   */
  async refreshFromStore(): Promise<void> {
    await this.ready;
    if (!this.closed) await this.readStore(true);
  }

  /** Retry now: failed sets go back in the queue, backoff and signed-out reset, data reloads. */
  async retry(): Promise<void> {
    this.signedOut = false;
    this.failures = 0;
    this.retryAt = 0;
    this.cancelTimer();
    this.bump();
    // Reload first: a set whose adoption was refused needs the user's own exercise, which
    // only a fresh /api/today may list.
    const dates = new Set(this.watched.keys());
    for (const f of this.failed) if (f.adopt) dates.add(f.mutation.set.date);
    await Promise.all([...dates].map((d) => this.load(d)));

    const items = this.failed;
    if (items.length) {
      this.failed = [];
      this.persist((s) => s.deleteFailed(items.map((f) => f.mid)));
      const muts: Mutation[] = [];
      for (const f of items) {
        let exerciseId = f.mutation.set.exerciseId;
        if (f.adopt) {
          const own = this.findOwnExercise(f.adopt.catalogKey, f.mutation.set.date);
          if (own) exerciseId = own;
          else muts.push({ type: 'exercise.adopt', mid: newId(), ...f.adopt });
        }
        muts.push({ type: 'set.upsert', mid: newId(), set: { ...f.mutation.set, exerciseId } });
      }
      this.enqueue(muts, false);
    }
    await this.sync();
  }

  // ---- queue helpers ---------------------------------------------------------------------

  private nextSeq(): number {
    // Time based, so tabs and sessions interleave in the order things happened.
    const last = this.queue.at(-1)?.seq ?? 0;
    this.seqCounter = (this.seqCounter + 1) % 1000;
    return Math.max(last + 1, this.now().getTime() * 1000 + this.seqCounter);
  }

  private enqueue(muts: Mutation[], kick = true) {
    const items = muts.map<QueueItem>((m) => ({
      mid: m.mid,
      seq: this.nextSeq(),
      mutation: m,
      attempts: 0,
    }));
    this.queue.push(...items);
    this.persist((s) => s.putQueue(items));
    if (kick) this.retryAt = 0;
    this.bump();
    if (kick) void this.sync();
  }

  /** Remove queued mutations that are not in flight and match. */
  private dropQueued(match: (q: QueueItem) => boolean) {
    const gone = this.queue.filter((q) => !this.inFlight.has(q.mid) && match(q));
    if (!gone.length) return;
    const mids = new Set(gone.map((q) => q.mid));
    this.queue = this.queue.filter((q) => !mids.has(q.mid));
    this.persist((s) => s.deleteQueue([...mids]));
    this.bump();
  }

  private dropFailed(match: (f: FailedItem) => boolean) {
    const gone = this.failed.filter(match);
    if (!gone.length) return;
    this.failed = this.failed.filter((f) => !gone.includes(f));
    this.persist((s) => s.deleteFailed(gone.map((f) => f.mid)));
    this.bump();
  }

  /** A set as currently shown on any cached date. */
  private findSet(id: string): SetDto | undefined {
    for (const date of this.boots.keys()) {
      const s = this.view(date).data?.todaySets.find((x) => x.id === id);
      if (s) return s;
    }
    return undefined;
  }

  /** The user's exercise for a catalogue entry (same key, or same name), from cached data. */
  private findOwnExercise(catalogKey: string, preferDate?: string): string | undefined {
    const entry = catalogExercise(catalogKey);
    const key = entry ? nameKey(entry.name) : null;
    const dates = [...this.boots.keys()];
    if (preferDate) dates.sort((a, b) => (a === preferDate ? -1 : b === preferDate ? 1 : 0));
    for (const date of dates) {
      const exercises = this.view(date).data?.exercises ?? [];
      const hit =
        exercises.find((e) => e.catalogKey === catalogKey && !this.refusedAdoptions.has(e.id)) ??
        (key
          ? exercises.find((e) => nameKey(e.name) === key && !this.refusedAdoptions.has(e.id))
          : undefined);
      if (hit) return hit.id;
    }
    return undefined;
  }

  private persist(fn: (s: OfflineStore) => Promise<void>) {
    this.writes = this.writes
      .then(() => this.ready)
      .then(() => this.storePromise)
      .then(fn)
      .catch(() => {
        // The database went away (deleted on sign-out, or storage is off): memory still works.
      });
  }

  /** Waits for every pending IndexedDB write, including ones queued while waiting. */
  async flushWrites(): Promise<void> {
    let w: Promise<void>;
    do {
      w = this.writes;
      await w;
    } while (w !== this.writes);
  }

  /** What has not reached the server, as this tab holds it in memory. */
  unsyncedNow(): Unsynced {
    return {
      pending: this.queue.filter((q) => q.mutation.type !== 'exercise.adopt').length,
      failed: this.failed.length,
    };
  }

  /**
   * What has not reached the server, read from IndexedDB (it also holds other tabs' writes);
   * from memory when the database is not available.
   */
  async unsynced(): Promise<Unsynced> {
    await this.ready;
    await this.flushWrites();
    let queue = this.queue;
    let failed = this.failed;
    if (this.storeOk) {
      try {
        ({ queue, failed } = await (await this.storePromise).load());
      } catch {
        // closed or gone: memory is all there is
      }
    }
    return {
      pending: queue.filter((q) => q.mutation.type !== 'exercise.adopt').length,
      failed: failed.length,
    };
  }

  // ---- cached reads (use-progress.ts) ----------------------------------------------------

  /** Whether the browser (or the test's clock) says it is online. */
  isOnline(): boolean {
    return this.online();
  }

  /** GET a same-origin JSON route, never from the HTTP cache. Throws on a network error. */
  get(path: string): Promise<Response> {
    return this.fetchFn(path, { cache: 'no-store', credentials: 'same-origin' });
  }

  /** Call `fn` each time a sync batch applied something (the server's data changed). */
  onSynced(fn: () => void): () => void {
    this.syncedListeners.add(fn);
    return () => this.syncedListeners.delete(fn);
  }

  /** The last copy kept under `key`: from memory, else from IndexedDB; undefined if none. */
  async readCache<T>(key: string): Promise<T | undefined> {
    return (await this.readCacheRecord(key))?.data as T | undefined;
  }

  /**
   * The copy under `key` if this tab already holds it in memory (read or written since the app
   * opened), without waiting: a screen opened again starts from it instead of a skeleton.
   */
  peekCache<T>(key: string): T | undefined {
    return (this.cache.get(key)?.data as T | undefined) ?? undefined;
  }

  /** As peekCache, with when it was fetched. */
  peekCacheRecord(key: string): CacheRecord | undefined {
    return this.cache.get(key) ?? undefined;
  }

  /** As readCache, with when it was fetched. */
  async readCacheRecord(key: string): Promise<CacheRecord | undefined> {
    if (this.cache.has(key)) return this.cache.get(key) ?? undefined;
    await this.ready;
    if (!this.storeOk || this.closed) return undefined;
    try {
      const rec = await (await this.storePromise).getCache(key);
      // A write may have landed while reading: the newer copy wins.
      return this.cache.has(key) ? (this.cache.get(key) ?? undefined) : rec;
    } catch {
      return undefined;
    }
  }

  /**
   * Whether the copy was fetched within `maxAgeMs` and after the last batch this page saw
   * applied (a set logged since may have changed it).
   */
  isFresh(record: CacheRecord, maxAgeMs: number): boolean {
    const at = Date.parse(record.fetchedAt);
    return Number.isFinite(at) && at >= this.lastApplied && this.now().getTime() - at < maxAgeMs;
  }

  /** Keep `data` under `key` (memory now, IndexedDB in the background). */
  writeCache(key: string, data: unknown): string | null {
    if (this.closed) return null;
    const record: CacheRecord = { key, data, fetchedAt: this.now().toISOString() };
    this.cache.set(key, record);
    this.persist((s) => s.putCache(record));
    return record.fetchedAt;
  }

  /** Forget the copy under `key` (the server says it no longer exists). */
  deleteCache(key: string): void {
    this.cache.set(key, null);
    this.persist((s) => s.deleteCache(key));
  }

  /** Keep only the `keep` copies fetched last among the keys starting with `prefix`. */
  trimCache(prefix: string, keep: number): void {
    this.persist(async (s) => {
      for (const key of await s.trimCache(prefix, keep)) this.cache.delete(key);
    });
  }

  // ---- loading /api/today ----------------------------------------------------------------

  /** Fetch /api/today for `date` and store it. Concurrent calls share one request. */
  load(date: string): Promise<void> {
    const running = this.loads.get(date);
    if (running) return running;
    const p = this.doLoad(date, 0).finally(() => this.loads.delete(date));
    this.loads.set(date, p);
    return p;
  }

  private async doLoad(date: string, round: number): Promise<void> {
    if (this.closed) return;
    if (!this.online()) {
      this.fetchStatus.set(date, 'offline');
      this.bump();
      return;
    }
    if (!this.boots.has(date) && this.fetchStatus.get(date) !== 'loading') {
      this.fetchStatus.set(date, 'loading');
      this.bump();
    }
    const v0 = this.appliedVersion;
    let res: Response;
    try {
      res = await this.fetchFn(`/api/today?date=${encodeURIComponent(date)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
    } catch {
      this.fetchStatus.set(date, 'offline');
      this.bump();
      return;
    }
    if (res.status === 401) {
      this.signedOut = true;
      this.fetchStatus.set(date, 'error');
      this.bump();
      return;
    }
    let body: { ok: boolean; data?: TodayBootstrap } | null = null;
    try {
      body = res.ok ? await res.json() : null;
    } catch {
      body = null;
    }
    if (!body?.ok || !body.data) {
      this.fetchStatus.set(date, 'error');
      this.bump();
      return;
    }
    // A batch was applied (and left the queue) while this was on its way: the answer may be
    // older than it, so ask again rather than show the batch's sets disappearing.
    if (this.appliedVersion !== v0 && round < 3) return this.doLoad(date, round + 1);
    if (this.closed) return;
    const fetchedAt = this.now().toISOString();
    this.boots.set(date, body.data);
    this.bootFetched.set(date, fetchedAt);
    this.fetchStatus.set(date, 'ready');
    const wasSignedOut = this.signedOut;
    this.signedOut = false;
    const record = { date, data: body.data, fetchedAt };
    this.persist((s) => s.putBootstrap(record));
    this.bump();
    if (wasSignedOut) void this.sync();
  }

  /** Whether `date` was fetched from the server on this page (not only read from the cache). */
  loadedFresh(date: string): boolean {
    return this.fetchStatus.get(date) === 'ready';
  }

  /**
   * Ready waits for last night (spec m7-insights §1): ask the server to pull the latest Fitbit
   * days now (POST /api/activity/sync, the route 3a uses on open; it answers the last result
   * instead of syncing again when a run started under 5 minutes ago), then load `date` again
   * when it answered with an active connection. One run at a time; a call while one runs
   * shares it. Offline, or on any failure, it does nothing more (no retry, no loop). Never
   * throws.
   */
  catchUpHealth(date: string): Promise<void> {
    if (this.healthRun) return this.healthRun;
    if (this.closed || !this.online()) return Promise.resolve();
    this.healthRun = (async () => {
      let active = false;
      try {
        const res = await this.fetchFn('/api/activity/sync', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (res.ok) {
          const body = (await res.json()) as { ok?: boolean; data?: { status?: string } } | null;
          active = body?.ok === true && body.data?.status === 'active';
        }
      } catch {
        // No network or an unreadable answer: leave the card as it is.
      }
      if (active && !this.closed) await this.load(date);
    })().finally(() => {
      this.healthRun = null;
    });
    return this.healthRun;
  }

  // ---- sync ------------------------------------------------------------------------------

  /** Send the queue now (single flight; a call during a run makes it go round again). */
  sync(): Promise<void> {
    if (this.syncing) {
      this.again = true;
      return this.syncing;
    }
    this.syncing = (async () => {
      try {
        do {
          this.again = false;
          await this.drain();
        } while (this.again && !this.closed);
      } finally {
        this.syncing = null;
      }
    })();
    return this.syncing;
  }

  /**
   * Sign-out's last chance: wait for a running sync, drop any backoff (a 429's included) and
   * really send the queue, giving up after `timeoutMs`. Returns what is still unsynced.
   */
  async flush(timeoutMs: number): Promise<Unsynced> {
    let t: unknown;
    const attempt = (async () => {
      if (this.syncing) await this.syncing;
      this.retryAt = 0;
      this.hardUntil = 0;
      this.cancelTimer();
      await this.sync();
    })();
    await Promise.race([
      attempt,
      new Promise<void>((r) => {
        t = this.setTimer(r, timeoutMs);
      }),
    ]);
    this.clearTimer(t);
    return this.unsynced();
  }

  /**
   * The queue as IndexedDB holds it now. Other tabs write there too, so a batch is always
   * taken from storage, never from a copy this tab read earlier (which may hold an upsert
   * another tab has since edited or deleted).
   */
  private async reloadQueue(): Promise<void> {
    await this.readStore(false);
  }

  /**
   * Reads the queue and the failed sets (and with `days`, bootstraps newer than memory's) from
   * IndexedDB. What this tab adds, changes or removes while the read is on its way is kept: it
   * is newer than the copy read.
   */
  private async readStore(days: boolean): Promise<void> {
    if (!this.storeOk) return;
    await this.flushWrites();
    const before = { queue: this.queue.slice(), failed: this.failed.slice() };
    let stored: Awaited<ReturnType<OfflineStore['load']>>;
    try {
      stored = await (await this.storePromise).load();
    } catch {
      return; // the database went away: memory is all there is
    }
    const queue = mergeRead(stored.queue, before.queue, this.queue);
    const failed = mergeRead(stored.failed, before.failed, this.failed);
    let changed = !sameMids(queue, this.queue) || !sameMids(failed, this.failed);
    this.queue = queue;
    this.failed = failed;
    for (const b of days ? stored.bootstraps : []) {
      const mine = this.bootFetched.get(b.date);
      if (mine !== undefined && !(Date.parse(b.fetchedAt) > Date.parse(mine))) continue;
      this.boots.set(b.date, b.data);
      this.bootFetched.set(b.date, b.fetchedAt);
      changed = true;
    }
    // The drain reads before each batch: its view may differ in more than the ids.
    if (changed || !days) this.bump();
  }

  private async drain(): Promise<void> {
    await this.ready;
    // One tab of the user sends at a time; the others wait and then find the queue sent.
    const run = async () => {
      try {
        return await this.drainLocked();
      } finally {
        // Removals and dedupes reach storage before the next tab reads it.
        await this.flushWrites();
      }
    };
    const appliedAny = this.locks
      ? await this.locks.request(`trackr-sync-${this.userId}`, run)
      : await run();
    if (appliedAny) {
      this.lastApplied = this.now().getTime();
      for (const fn of this.syncedListeners) fn();
      await Promise.all([...this.watched.keys()].map((d) => this.load(d)));
    }
  }

  /** Sends the queue batch by batch; true when anything was applied (or a workout refused). */
  private async drainLocked(): Promise<boolean> {
    let appliedAny = false;
    let most = MAX_MUTATIONS;
    for (;;) {
      if (this.signedOut || this.closed) return appliedAny;
      const wait = Math.max(this.retryAt, this.hardUntil) - this.now().getTime();
      if (wait > 0) {
        if (this.queue.length) this.schedule(wait);
        return appliedAny;
      }
      if (!this.online()) return appliedAny; // `online` starts it again
      await this.reloadQueue();
      if (this.queue.length === 0) return appliedAny;

      const batch = this.queue.slice(0, most);
      for (const b of batch) this.inFlight.add(b.mid);
      let res: Response;
      try {
        res = await this.fetchFn('/api/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mutations: batch.map((b) => b.mutation) }),
          cache: 'no-store',
          credentials: 'same-origin',
        });
      } catch {
        this.clearInFlight(batch);
        this.failBatch(batch);
        return appliedAny;
      }
      if (res.status === 401) {
        this.clearInFlight(batch);
        this.signedOut = true;
        this.bump();
        return appliedAny;
      }
      let data: SyncResponse | null = null;
      if (res.ok) {
        try {
          const body = (await res.json()) as { ok: boolean; data?: SyncResponse };
          data = body.ok && body.data ? body.data : null;
        } catch {
          data = null;
        }
      }
      this.clearInFlight(batch);
      if (res.status === 413 && batch.length > 1) {
        // Too much at once (a workout with many pauses is sent whole each time): in smaller parts.
        most = Math.ceil(batch.length / 2);
        continue;
      }
      if (!data) {
        this.failBatch(batch, res.status === 429 ? retryAfterMs(res) : null);
        return appliedAny;
      }

      const outcome = await this.handle(batch, data);
      if (outcome.changed) {
        appliedAny = true;
      }
      if (outcome.unreported.length) {
        // The server stopped on its own failure: send the rest again later, in order.
        this.failBatch(outcome.unreported);
        return appliedAny;
      }
      this.failures = 0;
    }
  }

  private clearInFlight(batch: readonly QueueItem[]) {
    for (const b of batch) this.inFlight.delete(b.mid);
  }

  private failBatch(items: readonly QueueItem[], retryAfter: number | null = null) {
    this.failures += 1;
    for (const i of items) i.attempts += 1;
    // Only records still in storage: another tab may have dropped one meanwhile.
    this.persist((s) => s.updateQueue(items));
    const now = this.now().getTime();
    if (retryAfter !== null) {
      this.hardUntil = now + retryAfter;
      this.schedule(retryAfter);
    } else {
      const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (this.failures - 1));
      const delay = Math.round(exp * (0.75 + this.random() * 0.25));
      this.retryAt = now + delay;
      this.schedule(delay);
    }
    this.bump();
  }

  private schedule(ms: number) {
    this.cancelTimer();
    if (this.closed) return;
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.sync();
    }, ms);
  }

  private cancelTimer() {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }

  /** Apply a SyncResponse to the queue, the failed list and the cached bootstraps. */
  private async handle(
    batch: readonly QueueItem[],
    data: SyncResponse,
  ): Promise<{ changed: boolean; unreported: QueueItem[] }> {
    const applied = new Set(data.applied);
    const rejected = new Map(data.rejected.map((r) => [r.id, r.error]));
    const done: QueueItem[] = [];
    const appliedMuts: Mutation[] = [];
    const newFailed: FailedItem[] = [];
    const repoint: { item: QueueItem; index: number }[] = [];
    let unreported: QueueItem[] = [];
    let workoutRefused = false;

    for (let i = 0; i < batch.length; i++) {
      const item = batch[i];
      const m = item.mutation;
      if (applied.has(item.mid)) {
        done.push(item);
        appliedMuts.push(m);
        this.workouts.accepted(m);
        continue;
      }
      const error = rejected.get(item.mid);
      if (error === undefined) {
        unreported = batch.slice(i);
        break;
      }
      done.push(item);
      if (m.type === 'exercise.adopt' && error === 'exercise_exists') {
        this.refusedAdoptions.set(m.id, m.catalogKey);
      } else if (m.type === 'set.upsert') {
        if (error === 'not_found' && this.refusedAdoptions.has(m.set.exerciseId)) {
          repoint.push({ item, index: i });
        } else {
          newFailed.push({ mid: item.mid, mutation: m, error });
        }
      } else if (m.type === 'workout.upsert' || m.type === 'workout.delete') {
        this.workouts.refused(m, error);
        workoutRefused = true;
      }
      // Other rejections (a day or a catalogue key that is gone) have nothing to show.
    }

    // A refused workout too: what shows is read again from the server.
    const changed = appliedMuts.length > 0 || workoutRefused;
    // Together with the fold below: an answer asked for before this must not replace it.
    if (changed) this.appliedVersion += 1;
    this.workouts.settle(appliedMuts);

    // Fold what the server applied into every cached bootstrap, with its PR flags, so the
    // sets stay on screen when they leave the queue even if the reload below fails.
    const flags = serverFlagMap(data.sets);
    for (const [date, boot] of this.boots) {
      const next = applyMutations(boot, appliedMuts, { serverFlags: flags });
      this.boots.set(date, next);
      if (next !== boot) {
        // Applying our own sets does not make the server's numbers newer.
        const record = {
          date,
          data: next,
          fetchedAt: this.bootFetched.get(date) ?? this.now().toISOString(),
        };
        this.persist((s) => s.putBootstrap(record));
      }
    }

    const doneMids = new Set(done.map((d) => d.mid));
    this.queue = this.queue.filter((q) => !doneMids.has(q.mid));
    this.persist((s) => s.deleteQueue([...doneMids]));
    if (newFailed.length) {
      this.failed.push(...newFailed);
      this.persist((s) => s.putFailed(newFailed));
    }
    this.bump();

    if (repoint.length || this.queuedOnRefused()) await this.repoint(batch, repoint);
    return { changed, unreported };
  }

  private queuedOnRefused(): boolean {
    return this.queue.some(
      (q) =>
        q.mutation.type === 'set.upsert' && this.refusedAdoptions.has(q.mutation.set.exerciseId),
    );
  }

  /**
   * Sets that used a refused adoption: find the user's own exercise of that name (reloading
   * /api/today first), point the sets at it, and queue them again ahead of the rest. A set
   * deleted later in the same batch stays deleted. Not found: the set is marked failed and
   * Retry tries again.
   */
  private async repoint(
    batch: readonly QueueItem[],
    rejected: { item: QueueItem; index: number }[],
  ) {
    const dates = new Set<string>(this.watched.keys());
    for (const r of rejected) {
      const m = r.item.mutation as SetUpsertMutation;
      dates.add(m.set.date);
    }
    await Promise.all([...dates].map((d) => this.load(d)));

    const target = new Map<string, string | undefined>();
    for (const [adoptId, key] of this.refusedAdoptions) {
      target.set(adoptId, this.findOwnExercise(key));
    }

    const front: Mutation[] = [];
    const newFailed: FailedItem[] = [];
    for (const { item, index } of rejected) {
      const m = item.mutation as SetUpsertMutation;
      const deletedLater = batch
        .slice(index + 1)
        .some((b) => b.mutation.type === 'set.delete' && b.mutation.id === m.set.id);
      if (deletedLater) continue;
      const own = target.get(m.set.exerciseId);
      if (own) {
        front.push({ type: 'set.upsert', mid: newId(), set: { ...m.set, exerciseId: own } });
      } else {
        const catalogKey = this.refusedAdoptions.get(m.set.exerciseId)!;
        newFailed.push({
          mid: item.mid,
          mutation: m,
          error: 'exercise_exists',
          adopt: { id: m.set.exerciseId, catalogKey },
        });
      }
    }

    // Queued sets that still point at a refused adoption: point them at the user's exercise.
    const changed: QueueItem[] = [];
    this.queue = this.queue.map((q) => {
      if (q.mutation.type !== 'set.upsert' || this.inFlight.has(q.mid)) return q;
      const own = target.get(q.mutation.set.exerciseId);
      if (!own) return q;
      const next: QueueItem = {
        ...q,
        mutation: { ...q.mutation, set: { ...q.mutation.set, exerciseId: own } },
      };
      changed.push(next);
      return next;
    });
    if (changed.length) this.persist((s) => s.updateQueue(changed));

    if (front.length) {
      let seq = (this.queue[0]?.seq ?? this.nextSeq()) - front.length - 1;
      const items = front.map<QueueItem>((m) => ({
        mid: m.mid,
        seq: seq++,
        mutation: m,
        attempts: 0,
      }));
      this.queue = [...items, ...this.queue];
      this.persist((s) => s.putQueue(items));
    }
    if (newFailed.length) {
      this.failed.push(...newFailed);
      this.persist((s) => s.putFailed(newFailed));
    }
    this.bump();
  }

  // ---- teardown --------------------------------------------------------------------------

  /** Stop everything and close the database (sign-out). */
  async close(): Promise<void> {
    this.closed = true;
    this.cancelTimer();
    this.listeners.clear();
    this.syncedListeners.clear();
    this.cache.clear();
    await this.writes;
    try {
      (await this.storePromise).close();
    } catch {
      // never opened
    }
  }
}

type WithMid = { mid: string };

const sameMids = (a: readonly WithMid[], b: readonly WithMid[]) =>
  a.length === b.length && a.every((x, i) => x.mid === b[i].mid);

/**
 * Records `stored`, read while memory went from `before` to `now`: ones removed meanwhile stay
 * removed, changed ones keep the change, and new ones come after.
 */
function mergeRead<T extends WithMid>(
  stored: readonly T[],
  before: readonly T[],
  now: readonly T[],
): T[] {
  const was = new Map(before.map((x) => [x.mid, x]));
  const is = new Map(now.map((x) => [x.mid, x]));
  const read = new Set(stored.map((x) => x.mid));
  return [
    ...stored.flatMap((x) => {
      const mine = is.get(x.mid);
      if (!mine) return was.has(x.mid) ? [] : [x];
      return [mine === was.get(x.mid) ? x : mine];
    }),
    ...now.filter((x) => !read.has(x.mid) && !was.has(x.mid)),
  ];
}

/** Retry-After (seconds) as milliseconds; 60 s when missing or unreadable. */
function retryAfterMs(res: Response): number {
  const v = Number(res.headers.get('retry-after'));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 3600) * 1000 : MAX_BACKOFF_MS;
}
