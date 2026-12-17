// 3a's read kept for offline (spec m3-activity §3): GET /api/activity opens from the last
// answer kept in the user's offline database (key `activity` in the `progress` store), then
// revalidates (on mount, on `online`, after a sync batch applied), as 2a does (CachedRead).
//
// On top of the read, `sync()`: POST /api/activity/sync (the server asks Google for the latest
// days), then GET /api/activity again whatever the answer was, so the screen shows the
// server's view of the connection (synced time, last error, expired). One run at a time; a
// call while one runs shares it. Offline it does nothing.
//
// A copy cached before M6 has no `grants` and days without sleep and heart fields: the view
// reads it as not granted, every value null (normaliseActivity).
import type { ActivityDayDto, ActivityDto, HealthGrants } from '@/modules/activity/types';
import type { OfflineEngine } from './engine';
import { CachedRead, getJson, type Fetched, type ReadStatus } from './progress-read';

export const ACTIVITY_KEY = 'activity';

export type ActivitySnapshot = {
  data: ActivityDto | null;
  status: ReadStatus;
  /** A POST /api/activity/sync (and the read after it) is on its way. */
  syncing: boolean;
};

const NO_HEALTH = {
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  restingHr: null,
  hrvMs: null,
} as const;

function grantsOf(g: Partial<HealthGrants> | null | undefined): HealthGrants {
  return { sleep: g?.sleep === true, heart: g?.heart === true };
}

/**
 * An ActivityDto as M6 reads it, whatever version of the app cached it: missing grants are
 * not granted, missing sleep and heart values are null. A complete one comes back as it is.
 */
export function normaliseActivity(d: ActivityDto): ActivityDto {
  const raw = d as Partial<ActivityDto> & ActivityDto;
  const complete =
    raw.grants != null &&
    raw.connection?.grants != null &&
    raw.avg7 != null &&
    'sleepMin' in raw.avg7 &&
    raw.days.every((day) => 'sleepMin' in day && 'restingHr' in day);
  if (complete) return d;
  const grants = grantsOf(raw.grants ?? raw.connection?.grants);
  return {
    ...d,
    connection: { ...d.connection, grants: grantsOf(raw.connection?.grants ?? raw.grants) },
    grants,
    days: d.days.map(
      (day): ActivityDayDto =>
        ({ ...NO_HEALTH, ...(day as Partial<ActivityDayDto>) }) as ActivityDayDto,
    ),
    avg7: {
      ...d.avg7,
      sleepMin: d.avg7?.sleepMin ?? null,
      restingHr: d.avg7?.restingHr ?? null,
      hrvMs: d.avg7?.hrvMs ?? null,
    },
  };
}

type PostFn = (path: string, init: RequestInit) => Promise<Response>;

const defaultPost: PostFn = (path, init) => globalThis.fetch(path, init);

/** 3a: GET /api/activity, plus sync(). */
export class ActivityRead extends CachedRead<ActivityDto> {
  private syncing = false;
  private run: Promise<void> | null = null;
  private view: ActivitySnapshot | null = null;
  private viewOf: { snap: unknown; syncing: boolean } | null = null;

  constructor(
    engine: OfflineEngine,
    private readonly post: PostFn = defaultPost,
  ) {
    super(engine, ACTIVITY_KEY);
  }

  protected async fetchFresh(): Promise<Fetched<{ data: ActivityDto; cache: ActivityDto }>> {
    const r = await getJson<ActivityDto>(this.engine, '/api/activity');
    // /api/activity has no 404 of its own.
    if (r.kind === 'not_found') return { kind: 'error' };
    return r.kind === 'ok' ? { kind: 'ok', data: { data: r.data, cache: r.data } } : r;
  }

  /** The read and whether a sync runs, as one stable object per change (for React). */
  getView = (): ActivitySnapshot => {
    const snap = this.snapshot;
    if (!this.view || this.viewOf?.snap !== snap || this.viewOf.syncing !== this.syncing) {
      this.view = {
        data: snap.data ? normaliseActivity(snap.data) : null,
        status: snap.status,
        syncing: this.syncing,
      };
      this.viewOf = { snap, syncing: this.syncing };
    }
    return this.view;
  };

  /** POST /api/activity/sync, then read again. Never throws. */
  sync(): Promise<void> {
    if (this.run) return this.run;
    if (!this.engine.isOnline()) return Promise.resolve();
    this.syncing = true;
    this.set({});
    this.run = (async () => {
      try {
        await this.post('/api/activity/sync', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
        });
      } catch {
        // No network: the read below says so (offline, with the cached copy).
      }
      await this.revalidate();
    })().finally(() => {
      this.syncing = false;
      this.run = null;
      this.set({});
    });
    return this.run;
  }
}
