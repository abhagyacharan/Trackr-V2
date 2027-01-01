// A small server for the workout tests (not a test file itself): it checks each mutation with
// the real schema, keeps workouts and sets, and answers /api/today, /api/workouts and
// /api/workouts/[id] as the app's routes do.
import { MutationSchema, type Mutation, type SyncResponse } from '@/modules/sync/schema';
import type { SetDto, TodayBootstrap } from '@/modules/today/types';
import { localRow, localSummary, reduceWorkouts } from '@/modules/workouts/local';
import type { WorkoutDto, WorkoutRow } from '@/modules/workouts/types';
import { OfflineEngine, type EngineOptions } from './engine';
import { bootstrap, DATE, vid } from './fixtures.test-util';
import { openStore } from './store';

const TZ = 'Europe/London';

export class FakeServer {
  workouts = new Map<string, WorkoutDto>();
  sets = new Map<string, SetDto>();
  boot: Partial<TodayBootstrap> = {};
  /** Every mutation received, in order. */
  sent: Mutation[] = [];
  gets: string[] = [];
  posts: string[] = [];
  /** Reject instead of applying. */
  reject: ((m: Mutation) => string | null) | null = null;
  pageSize = 20;
  down = false;

  running(): WorkoutDto | null {
    return [...this.workouts.values()].find((w) => w.endedAt === null) ?? null;
  }

  today(date: string): TodayBootstrap {
    return bootstrap({
      ...this.boot,
      date,
      todaySets: [...this.sets.values()].filter((s) => s.date === date),
      workout: this.running(),
    });
  }

  private source() {
    const dates = new Set([DATE, ...[...this.sets.values()].map((s) => s.date)]);
    for (const w of this.workouts.values()) dates.add(w.date);
    return { boots: [...dates].map((d) => this.today(d)), mutations: [], heartGranted: null };
  }

  rows(): WorkoutRow[] {
    return [...this.workouts.values()]
      .filter((w) => w.endedAt !== null)
      .map((w) => localRow(w, this.source(), 0))
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  }

  private sync(items: unknown[]): SyncResponse {
    const out: SyncResponse = { applied: [], rejected: [], sets: [] };
    for (const item of items) {
      const mid = (item as Mutation).mid;
      const parsed = MutationSchema.safeParse(item);
      const refused = parsed.success ? (this.reject?.(parsed.data) ?? null) : 'invalid';
      if (!parsed.success || refused) {
        out.rejected.push({ id: mid, error: refused ?? 'invalid' });
        continue;
      }
      const m = parsed.data;
      this.sent.push(m);
      if (m.type === 'set.upsert') {
        this.sets.set(m.set.id, { ...m.set, prKind: null, firstLog: false });
      } else if (m.type === 'set.delete') this.sets.delete(m.id);
      const { changed } = reduceWorkouts(this.running(), [m], {
        timeZone: TZ,
        sets: [...this.sets.values()],
      });
      for (const [id, w] of changed) {
        if (w) this.workouts.set(id, w);
        else this.workouts.delete(id);
      }
      out.applied.push(mid);
    }
    return out;
  }

  fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    if (this.down) throw new TypeError('Failed to fetch');
    const ok = (data: unknown) => Response.json({ ok: true, data });
    if (init?.method === 'POST') {
      this.posts.push(url.pathname);
      if (url.pathname !== '/api/sync') return ok({ status: 'active' });
      return ok(this.sync((JSON.parse(String(init.body)) as { mutations: unknown[] }).mutations));
    }
    this.gets.push(url.pathname + url.search);
    if (url.pathname === '/api/today') return ok(this.today(url.searchParams.get('date')!));
    if (url.pathname === '/api/workouts') {
      const before = url.searchParams.get('before');
      const older = this.rows().filter((w) => before === null || w.startedAt < before);
      const items = older.slice(0, this.pageSize);
      return ok({ items, next: older.length > items.length ? items.at(-1)!.startedAt : null });
    }
    const w = this.workouts.get(url.pathname.split('/').at(-1)!);
    if (!w) return Response.json({ ok: false, error: 'not_found' }, { status: 404 });
    return ok(
      localSummary(w, { ...this.source(), rows: this.rows(), rowsComplete: true }, Date.now()),
    );
  }) as typeof fetch;
}

/** One phone against a FakeServer: a clock that only moves when told, and a network switch. */
export function phone(server = new FakeServer(), userId = vid()) {
  const state = { online: true, clock: Date.parse(`${DATE}T18:00:00Z`) };
  const make = (extra: Partial<EngineOptions> = {}) =>
    new OfflineEngine({
      userId,
      store: openStore(userId),
      fetch: server.fetch,
      online: () => state.online,
      now: () => new Date(state.clock),
      random: () => 1,
      setTimer: () => 0,
      clearTimer: () => {},
      locks: null,
      ...extra,
    });
  return {
    server,
    userId,
    state,
    make,
    /** Moves the clock to a time on DATE ("18:38:12"), or by minutes. */
    clock(to: string | number) {
      state.clock =
        typeof to === 'number' ? state.clock + to * 60_000 : Date.parse(`${DATE}T${to}Z`);
    },
  };
}

/** Load the date and let the queue settle. */
export async function settle(e: OfflineEngine, date = DATE) {
  await e.ready;
  await e.load(date);
  await e.sync();
  await e.flushWrites();
}
