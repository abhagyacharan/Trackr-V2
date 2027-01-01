import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Mutation, SyncResponse } from '@/modules/sync/schema';
import type { TodayBootstrap } from '@/modules/today/types';
import { clearOfflineData, clearOtherUsersData, syncBeforeSignOut } from './clear';
import { MAX_BACKOFF_MS, OfflineEngine, type EngineOptions } from './engine';
import { DATE, bootstrap, exercise, setDto, vid } from './fixtures.test-util';
import { getEngine } from './registry';
import { dbName, openStore } from './store';

type Reply = 'network' | { status: number; body?: unknown; headers?: Record<string, string> };

const ok = (data: unknown): Reply => ({ status: 200, body: { ok: true, data } });
const applyAll = (muts: Mutation[]): SyncResponse => ({
  applied: muts.map((m) => m.mid),
  rejected: [],
  sets: [],
});

function harness(opts: { userId?: string; boot?: TodayBootstrap; online?: boolean } = {}) {
  const userId = opts.userId ?? vid();
  const server = {
    boot: opts.boot ?? bootstrap(),
    today: null as null | ((date: string) => Reply),
    sync: (muts: Mutation[]): Reply => ok(applyAll(muts)),
    syncCalls: [] as Mutation[][],
    todayCalls: 0,
  };
  const state = { online: opts.online ?? true, clock: Date.parse(`${DATE}T10:00:00Z`) };
  const timers: { fn: () => void; ms: number }[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    let reply: Reply;
    if (url.startsWith('/api/sync')) {
      const muts = (JSON.parse(String(init?.body)) as { mutations: Mutation[] }).mutations;
      server.syncCalls.push(muts);
      reply = server.sync(muts);
    } else {
      server.todayCalls += 1;
      const date = new URL(url, 'http://x').searchParams.get('date')!;
      reply = server.today ? server.today(date) : ok({ ...server.boot, date });
    }
    if (reply === 'network') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: reply.headers,
    });
  }) as typeof fetch;

  const make = (extra: Partial<EngineOptions> = {}) =>
    new OfflineEngine({
      userId,
      store: openStore(userId),
      fetch: fetchFn,
      online: () => state.online,
      now: () => new Date(state.clock),
      random: () => 1,
      setTimer: (fn, ms) => {
        timers.push({ fn, ms });
        return timers.length;
      },
      clearTimer: () => {},
      ...extra,
    });
  return { userId, server, state, timers, make };
}

/** Load the date and wait for the sync loop to settle. */
async function settle(e: OfflineEngine) {
  await e.ready;
  await e.load(DATE);
  await e.sync();
  await e.flushWrites();
}

const sentTypes = (muts: Mutation[]) => muts.map((m) => m.type);

describe('OfflineEngine queue', () => {
  it('keeps writes in order offline, across a reload, and sends them in order when online', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e1 = h.make();
    await settle(e1); // caches the bootstrap
    h.state.online = false;

    const a = e1.logSet({ exerciseId: ex.id, date: DATE, weightG: 60_000, reps: 5 });
    const b = e1.logSet({ exerciseId: ex.id, date: DATE, weightG: 62_500, reps: 5 });
    e1.chooseDay(DATE, null);
    await settle(e1);
    expect(h.server.syncCalls).toHaveLength(0);
    const v = e1.view(DATE);
    expect(v.status).toBe('offline');
    expect(v.pending).toBe(3);
    expect([...v.pendingIds]).toEqual([a.id, b.id]);
    expect(v.data?.todaySets.map((s) => s.id)).toEqual([a.id, b.id]);
    await e1.close();

    // A new page load: same queue, same order, and the cached bootstrap.
    const e2 = h.make();
    await e2.ready;
    expect(e2.view(DATE).data?.todaySets.map((s) => s.id)).toEqual([a.id, b.id]);
    h.state.online = true;
    await settle(e2);
    expect(h.server.syncCalls).toHaveLength(1);
    expect(sentTypes(h.server.syncCalls[0])).toEqual(['set.upsert', 'set.upsert', 'day.choose']);
    expect(e2.view(DATE).pending).toBe(0);
    await e2.close();
  });

  it('sends at most 100 mutations a batch, in order', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }), online: false });
    const e = h.make();
    await e.ready;
    const ids = Array.from(
      { length: 250 },
      (_, i) => e.logSet({ exerciseId: ex.id, date: DATE, weightG: i * 1000, reps: 5 }).id,
    );
    h.state.online = true;
    await settle(e);
    expect(h.server.syncCalls.map((c) => c.length)).toEqual([100, 100, 50]);
    const sent = h.server.syncCalls.flat().map((m) => (m.type === 'set.upsert' ? m.set.id : ''));
    expect(sent).toEqual(ids);
    await e.close();
  });

  it('dedupes: a second edit of an unsent set replaces the first; a day choice replaces the last', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }), online: false });
    const e = h.make();
    await e.ready;
    const { id } = e.logSet({ exerciseId: ex.id, date: DATE, weightG: 60_000, reps: 5 });
    e.logSet({ id, exerciseId: ex.id, date: DATE, weightG: 65_000, reps: 5 });
    e.chooseDay(DATE, vid());
    e.chooseDay(DATE, null);
    h.state.online = true;
    await settle(e);
    const [batch] = h.server.syncCalls;
    expect(batch).toHaveLength(2);
    expect(batch[0]).toMatchObject({ type: 'set.upsert', set: { id, weightG: 65_000 } });
    expect(batch[1]).toMatchObject({ type: 'day.choose', splitDayId: null });
    await e.close();
  });
});

describe('OfflineEngine failures', () => {
  it('after the server stops mid-batch, resends only the unreported rest, in order, with backoff', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    h.state.online = false;
    const ids = [1, 2, 3, 4].map(
      (w) => e.logSet({ exerciseId: ex.id, date: DATE, weightG: w * 1000, reps: 5 }).id,
    );
    await e.sync();
    // The server applies two, then fails on the third (neither applied nor rejected).
    h.server.sync = (muts) =>
      ok({ applied: muts.slice(0, 2).map((m) => m.mid), rejected: [], sets: [] });
    h.state.online = true;
    await settle(e);
    expect(h.server.syncCalls).toHaveLength(1);
    expect(e.view(DATE).pending).toBe(2);
    expect(e.view(DATE).data?.todaySets.map((s) => s.id)).toEqual(ids); // applied ones stay shown
    expect(h.timers.at(-1)?.ms).toBe(1000);

    // Second failure: a 500. Backoff doubles.
    h.server.sync = () => ({ status: 500, body: { ok: false, error: 'failed' } });
    h.state.clock += h.timers.at(-1)!.ms;
    h.timers.at(-1)!.fn();
    await e.sync();
    expect(h.timers.at(-1)?.ms).toBe(2000);

    h.server.sync = (muts) => ok(applyAll(muts));
    h.state.clock += h.timers.at(-1)!.ms;
    h.timers.at(-1)!.fn();
    await e.sync();
    await e.flushWrites();
    const last = h.server.syncCalls.at(-1)!;
    expect(last.map((m) => (m.type === 'set.upsert' ? m.set.id : ''))).toEqual(ids.slice(2));
    expect(e.view(DATE).pending).toBe(0);
    await e.close();
  });

  it('a batch the server finds too big goes at once in smaller ones, in order', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }), online: false });
    const e = h.make();
    await e.ready;
    const ids = Array.from(
      { length: 10 },
      (_, i) => e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000 + i, reps: 5 }).id,
    );
    await e.sync();
    h.server.sync = (muts) =>
      muts.length > 3 ? { status: 413, body: { ok: false } } : ok(applyAll(muts));
    h.state.online = true;
    await settle(e);
    expect(h.server.syncCalls.map((c) => c.length)).toEqual([10, 5, 3, 3, 3, 1]);
    expect(
      h.server.syncCalls.slice(2).flatMap((c) => c.map((x) => x.type === 'set.upsert' && x.set.id)),
    ).toEqual(ids);
    expect(e.view(DATE).pending).toBe(0);
    await e.close();
  });

  it('waits for Retry-After on 429, caps backoff at a minute, and keeps the queue on 401', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }), online: false });
    const e = h.make();
    await e.ready;
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    h.server.sync = () => ({ status: 429, body: { ok: false }, headers: { 'Retry-After': '30' } });
    h.state.online = true;
    await e.sync();
    expect(h.timers.at(-1)?.ms).toBe(30_000);

    h.server.sync = () => 'network';
    for (let i = 0; i < 10; i++) {
      h.state.clock += 60_000;
      await e.sync();
    }
    expect(h.timers.at(-1)?.ms).toBe(MAX_BACKOFF_MS);

    h.server.sync = () => ({ status: 401, body: { ok: false } });
    h.state.clock += 120_000;
    await e.retry();
    await e.sync();
    const calls = h.server.syncCalls.length;
    expect(e.view(DATE)).toMatchObject({ signedOut: true, status: 'error', pending: 1 });
    await e.sync();
    expect(h.server.syncCalls.length).toBe(calls); // stopped
    await e.close();
  });

  it('moves a rejected set to failed (still shown, marked), and Retry sends it again', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    h.server.sync = (muts) =>
      ok({
        applied: [],
        rejected: muts.map((m) => ({ id: m.mid, error: 'invalid_date' })),
        sets: [],
      });
    const { id } = e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    await settle(e);
    let v = e.view(DATE);
    expect(v.pending).toBe(0);
    expect([...v.failedIds]).toEqual([id]);
    expect(v.data?.todaySets.map((s) => s.id)).toEqual([id]);

    // Survives a reload.
    await e.close();
    const e2 = h.make();
    await e2.ready;
    expect([...e2.view(DATE).failedIds]).toEqual([id]);

    h.server.sync = (muts) => ok(applyAll(muts));
    h.server.boot = bootstrap({
      exercises: [ex],
      todaySets: [setDto({ id, exerciseId: ex.id, weightG: 1000 })],
    });
    await e2.retry();
    await settle(e2);
    v = e2.view(DATE);
    expect(v.failedIds.size).toBe(0);
    expect(h.server.syncCalls.at(-1)).toMatchObject([{ type: 'set.upsert', set: { id } }]);
    await e2.close();
  });
});

describe('OfflineEngine adoptions and PRs', () => {
  it('re-points sets to the user’s own exercise when adopt is refused with exercise_exists', async () => {
    const own = exercise({ name: 'Bench Press' }); // made on another device: not cached here
    const h = harness({ boot: bootstrap() });
    const e = h.make();
    await settle(e);

    h.server.sync = (muts) =>
      ok({
        applied: muts
          .filter((m) => m.type === 'set.upsert' && m.set.exerciseId === own.id)
          .map((m) => m.mid),
        rejected: muts
          .filter((m) => !(m.type === 'set.upsert' && m.set.exerciseId === own.id))
          .map((m) => ({
            id: m.mid,
            error: m.type === 'exercise.adopt' ? 'exercise_exists' : 'not_found',
          })),
        sets: [],
      });
    h.server.boot = bootstrap({ exercises: [own] });

    h.state.online = false;
    const { id, preview } = e.logSet({
      catalogKey: 'bench-press',
      date: DATE,
      weightG: 60_000,
      reps: 5,
    });
    // The first set of a new exercise is its first day's best so far: a PR (spec m5-polish).
    expect(preview).toEqual({ prKind: 'e1rm', firstLog: true });
    expect(e.view(DATE).data?.exercises.map((x) => x.name)).toEqual(['Bench press']);
    h.state.online = true;
    await settle(e);

    expect(h.server.syncCalls).toHaveLength(2);
    expect(sentTypes(h.server.syncCalls[0])).toEqual(['exercise.adopt', 'set.upsert']);
    expect(h.server.syncCalls[1]).toMatchObject([
      { type: 'set.upsert', set: { id, exerciseId: own.id } },
    ]);
    const v = e.view(DATE);
    expect(v.pending).toBe(0);
    expect(v.failedIds.size).toBe(0);
    expect(v.data?.todaySets).toMatchObject([{ id, exerciseId: own.id }]);
    await e.close();
  });

  it('marks the set failed when the existing exercise is not found yet, and Retry re-points it', async () => {
    const own = exercise({ name: 'Bench press' });
    const h = harness({ boot: bootstrap() });
    const e = h.make();
    await settle(e);
    h.server.sync = (muts) =>
      ok({
        applied: [],
        rejected: muts.map((m) => ({
          id: m.mid,
          error: m.type === 'exercise.adopt' ? 'exercise_exists' : 'not_found',
        })),
        sets: [],
      });
    const { id } = e.logSet({ catalogKey: 'bench-press', date: DATE, weightG: 60_000, reps: 5 });
    await settle(e);
    expect([...e.view(DATE).failedIds]).toEqual([id]);
    expect(e.view(DATE).data?.exercises.map((x) => x.name)).toEqual(['Bench press']);

    h.server.boot = bootstrap({ exercises: [own] });
    h.server.sync = (muts) => ok(applyAll(muts));
    await e.retry();
    await settle(e);
    await e.sync();
    expect(h.server.syncCalls.at(-1)).toMatchObject([
      { type: 'set.upsert', set: { id, exerciseId: own.id } },
    ]);
    expect(e.view(DATE).failedIds.size).toBe(0);
    await e.close();
  });

  it("shows the client's PR preview until the server's flags replace it", async () => {
    const ex = exercise({
      lastSession: { date: '2026-12-10', sets: [] },
      bestByReps: { 5: 80_000 },
      bestE1rmG: 93_333,
    });
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    h.state.online = false;
    const { id, preview } = e.logSet({ exerciseId: ex.id, date: DATE, weightG: 85_000, reps: 5 });
    expect(preview).toEqual({ prKind: 'both', firstLog: false });
    expect(e.view(DATE).data?.todaySets[0].prKind).toBe('both');

    // The server says no PR (it knows a heavier set from another device); the reload fails.
    h.server.sync = (muts) =>
      ok({ ...applyAll(muts), sets: [{ id, prKind: null, firstLog: false }] });
    h.server.today = () => 'network';
    h.state.online = true;
    await e.sync();
    await e.flushWrites();
    const v = e.view(DATE);
    expect(v.pending).toBe(0);
    expect(v.data?.todaySets).toMatchObject([{ id, prKind: null }]);
    await e.close();
  });
});

describe('OfflineEngine undo', () => {
  it('undo before sending drops the queued delete and writes the set back', async () => {
    const ex = exercise();
    const s = setDto({ exerciseId: ex.id });
    const h = harness({ boot: bootstrap({ exercises: [ex], todaySets: [s] }) });
    const e = h.make();
    await settle(e);
    h.state.online = false;
    e.deleteSet(s.id);
    expect(e.view(DATE).data?.todaySets).toEqual([]);
    expect(e.view(DATE).pending).toBe(1);
    e.undoDelete(s.id);
    expect(e.view(DATE).data?.todaySets.map((x) => x.id)).toEqual([s.id]);
    h.state.online = true;
    await settle(e);
    // No delete goes out; the write-back is harmless (another tab may have sent the delete).
    expect(h.server.syncCalls.map(sentTypes)).toEqual([['set.upsert']]);
    await e.close();
  });

  it('undo after the delete was sent writes the set back with the same id', async () => {
    const ex = exercise();
    const s = setDto({ exerciseId: ex.id, weightG: 70_000, reps: 6 });
    const h = harness({ boot: bootstrap({ exercises: [ex], todaySets: [s] }) });
    const e = h.make();
    await settle(e);
    h.server.today = () => ok(bootstrap({ exercises: [ex] })); // the server forgot it
    e.deleteSet(s.id);
    await settle(e);
    expect(e.view(DATE).data?.todaySets).toEqual([]);
    e.undoDelete(s.id);
    expect(e.view(DATE).data?.todaySets.map((x) => x.id)).toEqual([s.id]);
    await settle(e);
    expect(h.server.syncCalls.map(sentTypes)).toEqual([['set.delete'], ['set.upsert']]);
    expect(h.server.syncCalls[1][0]).toMatchObject({
      set: { id: s.id, exerciseId: ex.id, weightG: 70_000, reps: 6, loggedAt: s.loggedAt },
    });
    await e.close();
  });
});

describe('clearOfflineData', () => {
  it('keeps everything while sets are unsynced, and deletes only on force', async () => {
    const userId = vid();
    const e = getEngine(userId);
    await e.ready;
    // No network in unit tests: the set stays queued and in the database.
    e.logSet({ catalogKey: 'bench-press', date: DATE, weightG: 1000, reps: 5 });
    await e.flushWrites();
    const names = async () => (await indexedDB.databases()).map((d) => d.name);
    expect(await names()).toContain(dbName(userId));

    expect(await clearOfflineData(userId)).toEqual({ cleared: false, pending: 1, failed: 0 });
    expect(await names()).toContain(dbName(userId));
    expect(getEngine(userId)).toBe(e); // still running

    expect(await clearOfflineData(userId, { force: true })).toMatchObject({ cleared: true });
    expect(await names()).not.toContain(dbName(userId));
    const fresh = await (await openStore(userId)).load();
    expect(fresh.queue).toEqual([]);
    expect(getEngine(userId)).not.toBe(e);
  });

  it('dropFailed deletes rejected sets but never anything still waiting', async () => {
    const userId = vid();
    const e = getEngine(userId);
    await e.ready;
    e.tickHabit(DATE, vid(), true); // no network in unit tests: stays waiting
    await e.flushWrites();
    expect(await clearOfflineData(userId, { dropFailed: true })).toEqual({
      cleared: false,
      pending: 1,
      failed: 0,
    });
    expect((await indexedDB.databases()).map((d) => d.name)).toContain(dbName(userId));
    await clearOfflineData(userId, { force: true });

    // Only a rejected set left (as a previous session left it): dropped.
    const other = vid();
    const store = await openStore(other);
    const ex = exercise();
    const s = setDto({ exerciseId: ex.id });
    const set = {
      id: s.id,
      exerciseId: ex.id,
      date: s.date,
      weightG: s.weightG,
      reps: s.reps,
      loggedAt: s.loggedAt,
    };
    await store.putFailed([
      { mid: vid(), error: 'invalid_date', mutation: { type: 'set.upsert', mid: vid(), set } },
    ]);
    store.close();
    expect(await clearOfflineData(other)).toMatchObject({ cleared: false, failed: 1 });
    expect(await clearOfflineData(other, { dropFailed: true })).toMatchObject({ cleared: true });
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(dbName(other));
  });

  it('clears a user with nothing unsynced, and leaves other users alone', async () => {
    const a = vid();
    const b = vid();
    (await openStore(a)).close();
    (await openStore(b)).close();
    expect(await clearOfflineData(a)).toEqual({ cleared: true, pending: 0, failed: 0 });
    const left = (await indexedDB.databases()).map((d) => d.name);
    expect(left).not.toContain(dbName(a));
    expect(left).toContain(dbName(b));
    await clearOfflineData(b, { force: true });
  });

  it('on sign-in, deletes the databases other users left', async () => {
    const me = vid();
    const other = vid();
    (await openStore(me)).close();
    (await openStore(other)).close();
    await clearOtherUsersData(me);
    const left = (await indexedDB.databases()).map((d) => d.name);
    expect(left).toContain(dbName(me));
    expect(left).not.toContain(dbName(other));
    await clearOfflineData(me, { force: true });
  });
});

describe('OfflineEngine flush (sign-out)', () => {
  it('drops a pending backoff and really sends, then reports nothing unsynced', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    h.server.sync = () => ({ status: 429, body: { ok: false }, headers: { 'Retry-After': '600' } });
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    await e.sync();
    expect(e.view(DATE).pending).toBe(1);

    h.server.sync = (muts) => ok(applyAll(muts));
    const calls = h.server.syncCalls.length;
    expect(await e.flush(3000)).toEqual({ pending: 0, failed: 0 });
    expect(h.server.syncCalls.length).toBe(calls + 1);
    await e.close();
  });

  it('reports what is left when the last sync fails', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    h.server.sync = () => 'network';
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    await e.sync();
    expect(await e.flush(3000)).toEqual({ pending: 1, failed: 0 });
    await e.close();
  });
});

describe('OfflineEngine across tabs', () => {
  it('a set logged while the queue is being read from storage never leaves the screen', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const real = await openStore(h.userId);
    let onRead: (() => void) | null = null;
    const e = h.make({
      store: Promise.resolve({
        ...real,
        async load() {
          const stored = await real.load();
          onRead?.(); // after the read, before the engine takes it over
          return stored;
        },
      }),
    });
    await settle(e);
    const gone = e.logSet({ exerciseId: ex.id, date: DATE, weightG: 50_000, reps: 5 }).id;
    await e.flushWrites();
    h.state.online = false;
    await e.sync();
    let id = '';
    onRead = () => {
      onRead = null;
      id = e.logSet({ exerciseId: ex.id, date: DATE, weightG: 60_000, reps: 5 }).id;
      e.deleteSet(gone);
    };
    await e.refreshFromStore();
    expect(e.view(DATE).data?.todaySets.map((s) => s.id)).toEqual([id]);
    await e.close();
  });

  const upsertsOf = (calls: Mutation[][], id: string) =>
    calls.flat().filter((m) => m.type === 'set.upsert' && m.set.id === id);

  for (const locks of ['web locks', 'no locks'] as const) {
    const opts: Partial<EngineOptions> = locks === 'no locks' ? { locks: null } : {};

    it(`never sends a stale upsert another tab has since edited (${locks})`, async () => {
      const ex = exercise();
      const h = harness({ boot: bootstrap({ exercises: [ex] }) });
      const a = h.make(opts);
      await settle(a);
      h.state.online = false;
      const { id } = a.logSet({ exerciseId: ex.id, date: DATE, weightG: 100_000, reps: 5 });
      await a.flushWrites();

      const b = h.make(opts); // tab B reads "upsert X 100 kg" from storage
      await b.ready;
      expect(b.view(DATE).pendingIds.has(id)).toBe(true);

      a.logSet({ id, exerciseId: ex.id, date: DATE, weightG: 110_000, reps: 5 });
      h.state.online = true;
      await a.sync();
      await b.sync();
      expect(
        upsertsOf(h.server.syncCalls, id).map((m) => m.type === 'set.upsert' && m.set.weightG),
      ).toEqual([110_000]);
      expect(b.view(DATE).pending).toBe(0);
      await a.close();
      await b.close();
    });

    it(`never brings back a set another tab deleted (${locks})`, async () => {
      const ex = exercise();
      const h = harness({ boot: bootstrap({ exercises: [ex] }) });
      const a = h.make(opts);
      await settle(a);
      h.state.online = false;
      const { id } = a.logSet({ exerciseId: ex.id, date: DATE, weightG: 100_000, reps: 5 });
      await a.flushWrites();
      const b = h.make(opts);
      await b.ready;

      a.deleteSet(id);
      h.state.online = true;
      await a.sync();
      await b.sync();
      expect(upsertsOf(h.server.syncCalls, id)).toEqual([]);
      expect(h.server.syncCalls.flat().map((m) => m.type)).toEqual(['set.delete']);
      await a.close();
      await b.close();
    });
  }

  it('two tabs syncing at once send each mutation once (web locks)', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const a = h.make();
    await settle(a);
    h.state.online = false;
    const ids = [1, 2, 3].map(
      (w) => a.logSet({ exerciseId: ex.id, date: DATE, weightG: w, reps: 5 }).id,
    );
    await a.flushWrites();
    const b = h.make();
    await b.ready;
    h.state.online = true;
    await Promise.all([a.sync(), b.sync()]);
    const sent = h.server.syncCalls.flat().map((m) => (m.type === 'set.upsert' ? m.set.id : ''));
    expect(sent).toEqual(ids);
    await a.close();
    await b.close();
  });
});

describe('OfflineEngine habit ticks', () => {
  const habit = (id = vid()) => ({ id, name: 'Water', position: 0, doneToday: false });
  const ticks = (calls: Mutation[][]) =>
    calls.flat().flatMap((m) => (m.type === 'habit.tick' ? [[m.habitId, m.done]] : []));

  it('shows a tick at once offline, across a reload, and sends it when online', async () => {
    const h1 = habit();
    const h = harness({ boot: bootstrap({ habits: [h1] }) });
    const e = h.make();
    await settle(e);
    h.state.online = false;
    e.tickHabit(DATE, h1.id, true);
    expect(e.view(DATE).data?.habits[0].doneToday).toBe(true);
    expect(e.view(DATE).pending).toBe(1);
    expect(e.view(DATE).pendingIds.size).toBe(0); // not a set
    await e.flushWrites();
    await e.close();

    const e2 = h.make();
    await e2.ready;
    expect(e2.view(DATE).data?.habits[0].doneToday).toBe(true);
    h.state.online = true;
    h.server.boot = bootstrap({ habits: [{ ...h1, doneToday: true }] });
    await settle(e2);
    expect(ticks(h.server.syncCalls)).toEqual([[h1.id, true]]);
    expect(e2.view(DATE).pending).toBe(0);
    expect(e2.view(DATE).data?.habits[0].doneToday).toBe(true);
    await e2.close();
  });

  it('a later tick of the same habit and date replaces the unsent one; others keep their order', async () => {
    const a = habit();
    const b = habit();
    const h = harness({ boot: bootstrap({ habits: [a, b] }), online: false });
    const e = h.make();
    await e.ready;
    e.tickHabit(DATE, a.id, true);
    e.tickHabit(DATE, b.id, true);
    e.tickHabit(DATE, a.id, false);
    e.tickHabit(DATE, a.id, true);
    e.tickHabit('2026-12-13', a.id, true); // another date: its own tick
    expect(e.view(DATE).pending).toBe(3);
    h.state.online = true;
    await settle(e);
    expect(h.server.syncCalls).toHaveLength(1);
    expect(h.server.syncCalls[0]).toMatchObject([
      { type: 'habit.tick', habitId: b.id, date: DATE, done: true },
      { type: 'habit.tick', habitId: a.id, date: DATE, done: true },
      { type: 'habit.tick', habitId: a.id, date: '2026-12-13', done: true },
    ]);
    await e.close();
  });

  it('a tick sent while another is in flight is queued after it and both replay in order', async () => {
    const a = habit();
    const h = harness({ boot: bootstrap({ habits: [a] }) });
    const e = h.make();
    await settle(e);
    let tickedDuring = false;
    h.server.sync = (muts) => {
      if (!tickedDuring) {
        tickedDuring = true;
        e.tickHabit(DATE, a.id, false); // the first is in flight: it cannot be dropped
      }
      return ok(applyAll(muts));
    };
    e.tickHabit(DATE, a.id, true);
    await settle(e);
    await e.sync();
    expect(ticks(h.server.syncCalls)).toEqual([
      [a.id, true],
      [a.id, false],
    ]);
    expect(e.view(DATE).pending).toBe(0);
    await e.close();
  });

  it('a rejected tick (habit archived) leaves the queue, is not retried, and the view falls back', async () => {
    const a = habit();
    const h = harness({ boot: bootstrap({ habits: [a] }) });
    const e = h.make();
    await settle(e);
    h.server.sync = (muts) =>
      ok({ applied: [], rejected: muts.map((m) => ({ id: m.mid, error: 'not_found' })), sets: [] });
    h.server.boot = bootstrap({ habits: [] }); // archived on another device
    e.tickHabit(DATE, a.id, true);
    await settle(e);
    const calls = h.server.syncCalls.length;
    expect(calls).toBe(1);
    const v = e.view(DATE);
    expect(v.pending).toBe(0);
    expect(v.failedIds.size).toBe(0);
    expect(v.data?.habits).toEqual([]);
    expect(await e.unsynced()).toEqual({ pending: 0, failed: 0 });
    await e.sync();
    expect(h.server.syncCalls.length).toBe(calls); // no loop
    expect(h.timers).toEqual([]); // and no backoff retry
    await e.close();
  });
});

describe('OfflineEngine week (streak)', () => {
  it('a set logged offline adds its date to the week once', async () => {
    const ex = exercise();
    const h = harness({
      boot: bootstrap({ exercises: [ex], week: { start: DATE, gymDates: [], streakBefore: 1 } }),
    });
    const e = h.make();
    await settle(e);
    h.state.online = false;
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 60_000, reps: 5 });
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 62_500, reps: 5 });
    expect(e.view(DATE).data?.week).toEqual({ start: DATE, gymDates: [DATE], streakBefore: 1 });
    await e.close();
  });
});

describe('OfflineEngine cached reads', () => {
  it('keeps a copy per key in the user database, deletes it, and loses it with the database', async () => {
    const h = harness();
    const e = h.make();
    await e.ready;
    expect(await e.readCache('progress')).toBeUndefined();
    e.writeCache('progress', { a: 1 });
    e.writeCache('lift:x:3m', { b: 2 });
    expect(await e.readCache('progress')).toEqual({ a: 1 });
    await e.flushWrites();
    await e.close();

    const e2 = h.make(); // a new page load reads it from IndexedDB
    expect(await e2.readCache('progress')).toEqual({ a: 1 });
    e2.deleteCache('lift:x:3m');
    await e2.flushWrites();
    await e2.close();
    const e3 = h.make();
    expect(await e3.readCache('lift:x:3m')).toBeUndefined();
    await e3.close();

    // Another user's database does not have it.
    const other = harness().make();
    expect(await other.readCache('progress')).toBeUndefined();
    await other.close();
  });

  it('tells onSynced listeners when a batch applied, not when nothing did', async () => {
    const ex = exercise();
    const h = harness({ boot: bootstrap({ exercises: [ex] }) });
    const e = h.make();
    await settle(e);
    let n = 0;
    const off = e.onSynced(() => (n += 1));
    await e.sync();
    expect(n).toBe(0);
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    await settle(e);
    expect(n).toBe(1);
    off();
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 2000, reps: 5 });
    await settle(e);
    expect(n).toBe(1);
    await e.close();
  });
});

describe('clearOfflineData and the progress cache', () => {
  it('sign-out deletes the cached progress with the rest', async () => {
    const userId = vid();
    const e = getEngine(userId);
    await e.ready;
    e.writeCache('progress', { a: 1 });
    await e.flushWrites();
    expect(await clearOfflineData(userId)).toMatchObject({ cleared: true });
    const fresh = getEngine(userId);
    expect(fresh).not.toBe(e);
    expect(await fresh.readCache('progress')).toBeUndefined();
    await clearOfflineData(userId, { force: true });
  });
});

describe('syncBeforeSignOut', () => {
  it('counts every waiting mutation (ticks and day choices too) and deletes nothing', async () => {
    const userId = vid();
    const e = getEngine(userId);
    await e.ready;
    // No network in unit tests: everything stays queued.
    e.tickHabit(DATE, vid(), true);
    e.chooseDay(DATE, null);
    await e.flushWrites();
    expect(await syncBeforeSignOut(userId)).toEqual({ pending: 2, failed: 0 });
    expect((await indexedDB.databases()).map((d) => d.name)).toContain(dbName(userId));
    expect(getEngine(userId)).toBe(e);
    await clearOfflineData(userId, { force: true });
  });

  it('reads a user with no live engine from their database', async () => {
    const userId = vid();
    const store = await openStore(userId);
    const m: Mutation = { type: 'habit.tick', mid: vid(), habitId: vid(), date: DATE, done: true };
    await store.putQueue([{ mid: m.mid, seq: 1, mutation: m, attempts: 0 }]);
    store.close();
    expect(await syncBeforeSignOut(userId)).toEqual({ pending: 1, failed: 0 });
    await clearOfflineData(userId, { force: true });
  });
});

describe('OfflineEngine fetchedAt (M7)', () => {
  it('view.fetchedAt is when the shown bootstrap was fetched, kept across a reload, null without data', async () => {
    const h = harness({ boot: bootstrap() });
    const e1 = h.make();
    expect(e1.view(DATE).fetchedAt).toBeNull();
    await settle(e1);
    const at = e1.view(DATE).fetchedAt;
    expect(at).toBe(new Date(h.state.clock).toISOString());
    await e1.close();

    h.state.online = false;
    h.state.clock += 3_600_000;
    const e2 = h.make();
    await e2.ready;
    expect(e2.view(DATE).fetchedAt).toBe(at);
    await e2.close();
  });
});
