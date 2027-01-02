// The reads of M8 kept for offline (spec m8-workouts wp2): the list (GET /api/workouts, 3a and
// 3e) and one summary (GET /api/workouts/[id], 3d). Both open from the last copy on the device
// and revalidate as 2a does (CachedRead); on top of the server's answer goes what changed here
// since it was asked for: queued changes and ones applied later (workout-book.ts).
// Not React: use-workouts.ts reads getView, which also follows the engine's queue.
import {
  localRow,
  localSummary,
  mergeRows,
  setsTouch,
  type LocalSummary,
} from '@/modules/workouts/local';
import type { WorkoutDto, WorkoutPage, WorkoutRow, WorkoutSummary } from '@/modules/workouts/types';
import type { OfflineEngine } from './engine';
import { CachedRead, getJson, type Fetched, type ReadStatus } from './progress-read';
import { summaryKey, WORKOUTS_KEY, type KnownWorkout } from './workout-book';

/** Summaries kept on the device. */
export const MAX_SUMMARIES = 20;
/** A cached list younger than this is not fetched again just to know the last session. */
const WARM_MS = 60 * 60 * 1000;

const dtoOf = ({ id, kind, name, date, startedAt, endedAt, pauses }: WorkoutDto): WorkoutDto => ({
  id,
  kind,
  ...(name === undefined ? {} : { name }),
  date,
  startedAt,
  endedAt,
  pauses,
});

/** A CachedRead that knows which local changes its answer does not have yet. */
abstract class WorkoutRead<T extends object> extends CachedRead<T> {
  /** The engine's appliedMark when each answer was asked for. */
  private readonly askedAt = new WeakMap<object, number>();
  private missingAt = -1;
  /** The last request got no answer from the network. */
  protected noNetwork = false;

  protected answered<A extends object>(data: A, mark: number): A {
    this.askedAt.set(data, mark);
    return data;
  }

  protected markOf(data: T): number {
    return this.askedAt.get(data) ?? 0;
  }

  /** GET once the queue is known (a workout only queued is not "not found"). */
  protected async ask<A extends object>(path: string): Promise<Fetched<A>> {
    await this.engine.ready;
    const mark = this.engine.appliedMark;
    const r = await getJson<A>(this.engine, path);
    this.noNetwork = r.kind === 'network';
    if (r.kind === 'ok') this.answered(r.data, mark);
    else if (r.kind === 'not_found') this.missingAt = Math.max(this.missingAt, mark);
    return r;
  }

  /** Applied after the shown answer was asked for. */
  protected isNewer = (k: KnownWorkout): boolean => {
    const { data, status, fetchedAt } = this.snapshot;
    if (status === 'not_found') return k.mark > this.missingAt;
    if (!data) return true;
    const mark = this.askedAt.get(data);
    return mark !== undefined ? k.mark > mark : k.at > Date.parse(fetchedAt ?? '');
  };

  protected offline(): boolean {
    return !this.engine.isOnline() || this.noNetwork || this.snapshot.status === 'offline';
  }

  override start(): () => void {
    void this.engine.workouts.loadSide();
    return super.start();
  }
}

/** Builds a view once per engine change and snapshot, so React sees a stable object. */
class Memo<V> {
  private last: { revision: number; snap: unknown; extra: unknown; view: V } | null = null;
  get(revision: number, snap: unknown, extra: unknown, make: () => V): V {
    const l = this.last;
    if (l && l.revision === revision && l.snap === snap && l.extra === extra) return l.view;
    this.last = { revision, snap, extra, view: make() };
    return this.last.view;
  }
}

export type WorkoutListView = {
  items: WorkoutRow[];
  status: ReadStatus;
  hasMore: boolean;
  loadingMore: boolean;
};

/** 3a and 3e: finished workouts, newest first, 20 a page (the first is kept). */
export class WorkoutListRead extends WorkoutRead<WorkoutPage> {
  private pages = 1;
  private readonly memo = new Memo<WorkoutListView>();

  constructor(engine: OfflineEngine) {
    super(engine, WORKOUTS_KEY);
  }

  private async page(before?: string): Promise<Fetched<WorkoutPage>> {
    const q = before === undefined ? '' : `?${new URLSearchParams({ before })}`;
    const r = await this.ask<WorkoutPage>(`/api/workouts${q}`);
    // The list has no 404 of its own.
    return r.kind === 'not_found' ? { kind: 'error' } : r;
  }

  private joined(shown: WorkoutPage, page: WorkoutPage): WorkoutPage {
    const have = new Set(shown.items.map((w) => w.id));
    const data = {
      items: [...shown.items, ...page.items.filter((w) => !have.has(w.id))],
      next: page.next,
    };
    return this.answered(data, Math.min(this.markOf(shown), this.markOf(page)));
  }

  protected async fetchFresh(): Promise<Fetched<{ data: WorkoutPage; cache: WorkoutPage }>> {
    const first = await this.page();
    if (first.kind !== 'ok') return first;
    let data = first.data;
    let pages = 1;
    // The pages already shown, again.
    while (pages < this.pages && data.next) {
      const more = await this.page(data.next);
      if (more.kind !== 'ok') break; // keep what came; loadMore can try the rest
      data = this.joined(data, more.data);
      pages += 1;
    }
    this.pages = pages;
    return { kind: 'ok', data: { data, cache: first.data } };
  }

  /** The next page, appended in memory. */
  async loadMore(): Promise<void> {
    const shown = this.snapshot.data;
    if (!shown?.next || this.snapshot.loadingMore) return;
    const { gen, req } = this;
    this.set({ loadingMore: true });
    const r = await this.page(shown.next);
    if (gen !== this.gen) return;
    // A revalidation started meanwhile brings its own pages; on a failure the list stays.
    const fits = r.kind === 'ok' && req === this.req && this.snapshot.data === shown;
    if (fits) this.pages += 1;
    this.set({ loadingMore: false, ...(fits ? { data: this.joined(shown, r.data) } : {}) });
  }

  getView = (): WorkoutListView =>
    this.memo.get(this.engine.revision, this.snapshot, this.engine.isOnline(), () => {
      const { data, status, loadingMore } = this.snapshot;
      const book = this.engine.workouts;
      const { running, changed } = book.changes(this.isNewer);
      const src = book.source();
      const now = this.engine.time().getTime();
      const more = data?.next != null;
      const items = mergeRows(data?.items ?? [], more, changed, running?.id ?? null, (w, baseRow) =>
        localRow(w, { ...src, baseRow }, now),
      );
      // Nothing cached, but something finished here: that shows, with no network.
      const local = status === 'error' && !data && items.length > 0 && this.offline();
      return { items, status: local ? 'offline' : status, hasMore: more, loadingMore };
    });
}

export type WorkoutSummaryView = {
  data: LocalSummary | null;
  status: ReadStatus;
  /** refresh() is on its way. */
  refreshing: boolean;
};

/** 3d: one workout's summary; the last 20 are kept. */
export class WorkoutSummaryRead extends WorkoutRead<WorkoutSummary> {
  private readonly memo = new Memo<WorkoutSummaryView>();
  private refreshing: Promise<void> | null = null;

  constructor(
    engine: OfflineEngine,
    readonly id: string,
    private readonly post: typeof fetch = (...a) => globalThis.fetch(...a),
  ) {
    super(engine, summaryKey(id));
  }

  protected async fetchFresh(): Promise<Fetched<{ data: WorkoutSummary; cache: WorkoutSummary }>> {
    await this.engine.ready;
    // The server does not have this state yet: the sync that brings it there reads again.
    if (this.engine.workouts.isQueued(this.id)) {
      this.noNetwork = !this.engine.isOnline();
      return { kind: this.noNetwork ? 'network' : 'error' };
    }
    const r = await this.ask<WorkoutSummary>(`/api/workouts/${encodeURIComponent(this.id)}`);
    return r.kind === 'ok' ? { kind: 'ok', data: { data: r.data, cache: r.data } } : r;
  }

  override async revalidate(): Promise<void> {
    await super.revalidate();
    this.engine.trimCache(summaryKey(''), MAX_SUMMARIES);
  }

  /**
   * Check now: ask Google for the latest (POST /api/activity/sync, at most one run per 5 minutes
   * on the server), then read the summary again. Offline it does nothing. Never throws.
   */
  refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    if (!this.engine.isOnline()) return Promise.resolve();
    this.refreshing = (async () => {
      try {
        await this.post('/api/activity/sync', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
        });
      } catch {
        // No network: the read below says so.
      }
      await this.revalidate();
    })().finally(() => {
      this.refreshing = null;
      this.set({});
    });
    this.set({});
    return this.refreshing;
  }

  getView = (): WorkoutSummaryView =>
    this.memo.get(this.engine.revision, this.snapshot, this.engine.isOnline(), () => ({
      ...this.compose(),
      refreshing: this.refreshing !== null,
    }));

  private compose(): Omit<WorkoutSummaryView, 'refreshing'> {
    const { data: base, status } = this.snapshot;
    const book = this.engine.workouts;
    const { running, changed } = book.changes(this.isNewer);
    const w = changed.get(this.id);
    if (w === null) return { data: null, status: 'not_found' };
    const here: ReadStatus = this.offline() ? 'offline' : 'ready';
    if (w) return { data: this.local(w, base), status: here };
    if (base) {
      return setsTouch(base, this.engine.overlay())
        ? { data: this.local(dtoOf(base.workout), base), status }
        : { data: base, status };
    }
    if (status === 'not_found' || !this.offline()) return { data: null, status };
    // No network and never opened here: from the list's row, when all its sets are known.
    if (running?.id === this.id) return { data: this.local(running, null), status: here };
    const row = book.rows().rows.find((r) => r.id === this.id);
    const data = row ? this.local(dtoOf(row), null) : null;
    return data && data.sets.length === row!.sets ? { data, status: here } : { data: null, status };
  }

  private local(w: WorkoutDto, base: WorkoutSummary | null): LocalSummary {
    const book = this.engine.workouts;
    const { rows, complete } = book.rows(base?.previous ? [base.previous] : []);
    return localSummary(
      w,
      { ...book.source(), rows, rowsComplete: complete, base },
      this.engine.time().getTime(),
    );
  }
}

/**
 * Keep the first page of the list on the device, so the summary of the workout being started can
 * compare with the last one even if the network goes before it ends. Online only; a fresh copy is
 * left alone. Never throws.
 */
export async function warmWorkouts(engine: OfflineEngine): Promise<void> {
  const rec = await engine.readCacheRecord(WORKOUTS_KEY);
  if (rec && engine.isFresh(rec, WARM_MS)) return;
  const r = await getJson<WorkoutPage>(engine, '/api/workouts');
  if (r.kind === 'ok') engine.writeCache(WORKOUTS_KEY, r.data);
}
