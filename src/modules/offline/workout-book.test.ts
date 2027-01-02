import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import { activeMs, isPaused } from '@/modules/workouts/clock';
import { MAX_PAUSES } from '@/modules/workouts/schema';
import { syncBeforeSignOut } from './clear';
import type { OfflineEngine } from './engine';
import { bootstrap, DATE, exercise, setDto, vid } from './fixtures.test-util';
import { getEngine } from './registry';
import { openStore } from './store';
import { phone, settle } from './workouts.test-util';

const at = (time: string, date = DATE) => `${date}T${time}:00.000Z`;
const bench = exercise();
const log = (e: OfflineEngine, date = DATE) =>
  e.logSet({ exerciseId: bench.id, date, weightG: 60_000, reps: 5 }).id;
const running = (e: OfflineEngine) => e.workouts.view().running;
const upserts = (muts: readonly Mutation[]) =>
  muts.flatMap((m) => (m.type === 'workout.upsert' ? [m.workout] : []));

/** A phone whose Today is cached, then without a network. */
async function offlinePhone() {
  const p = phone();
  p.server.boot = { exercises: [bench] };
  const e = p.make();
  await settle(e);
  p.state.online = false;
  return { ...p, e };
}

describe('offline and across a reload', () => {
  it('start, pause, resume and finish keep their times, and reach the server in order', async () => {
    const p = await offlinePhone();
    const started = await p.e.workouts.start('weights');
    expect(started).toMatchObject({ kind: 'weights', date: DATE, startedAt: at('18:00') });
    p.clock('18:10:00');
    const setId = log(p.e);
    await p.e.workouts.pause();
    await p.e.workouts.pause(); // twice is once
    await p.e.flushWrites();
    await p.e.close();

    const e2 = p.make();
    await e2.ready;
    expect(running(e2)).toMatchObject({
      id: started.id,
      pauses: [{ from: at('18:10'), to: null }],
    });
    expect(isPaused(running(e2)!)).toBe(true);
    expect(e2.workouts.view().lastSetAt).toBe(at('18:10'));
    p.clock('18:30:00');
    expect(activeMs(running(e2)!, p.state.clock)).toBe(10 * 60_000);
    await e2.workouts.resume();
    p.clock('18:40:00');
    expect(activeMs(running(e2)!, p.state.clock)).toBe(20 * 60_000);
    expect(await e2.workouts.finish()).toBe(started.id);
    expect(running(e2)).toBeNull();
    await e2.flushWrites();
    await e2.close();

    const e3 = p.make();
    await e3.ready;
    expect(running(e3)).toBeNull();
    p.state.online = true;
    await settle(e3);
    expect(p.server.sent.map((m) => m.type)).toEqual([
      'workout.upsert',
      'set.upsert',
      'workout.upsert',
      'workout.upsert',
      'workout.upsert',
    ]);
    expect(p.server.sets.has(setId)).toBe(true);
    expect(p.server.workouts.get(started.id)).toEqual({
      ...started,
      endedAt: at('18:40'),
      pauses: [{ from: at('18:10'), to: at('18:30') }],
    });
    await e3.close();
  });

  it('undo finish brings it back as it was, paused too, also after a reload', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('running');
    p.clock('18:10:00');
    await p.e.workouts.pause();
    p.clock('18:20:00');
    await p.e.workouts.finish();
    await p.e.workouts.undoFinish(id);
    expect(running(p.e)).toMatchObject({ id, pauses: [{ from: at('18:10'), to: null }] });

    await p.e.workouts.finish();
    await p.e.flushWrites();
    await p.e.close();
    const e2 = p.make();
    await e2.workouts.undoFinish(id);
    expect(running(e2)).toMatchObject({ id, pauses: [{ from: at('18:10'), to: null }] });
    await e2.close();
  });

  it('undo finish does nothing once another one runs', async () => {
    const p = await offlinePhone();
    const a = await p.e.workouts.start('running');
    p.clock(10);
    await p.e.workouts.finish();
    const b = await p.e.workouts.start('walking');
    await p.e.workouts.undoFinish(a.id);
    expect(running(p.e)?.id).toBe(b.id);
    await p.e.close();
  });

  it('deletes a running one; its sets stay', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('weights');
    p.clock(1);
    const set = log(p.e);
    await p.e.workouts.remove(id);
    expect(running(p.e)).toBeNull();
    expect(p.e.view(DATE).data?.todaySets.map((s) => s.id)).toEqual([set]);
    p.state.online = true;
    await settle(p.e);
    expect(p.server.workouts.size).toBe(0);
    expect(p.server.sets.size).toBe(1);
    await p.e.close();
  });

  it('a second start ends the first at its last set, sending both', async () => {
    const p = await offlinePhone();
    const a = await p.e.workouts.start('weights');
    p.clock('18:20:00');
    log(p.e);
    p.clock('19:00:00');
    const b = await p.e.workouts.start('running');
    expect(running(p.e)?.id).toBe(b.id);
    p.state.online = true;
    await settle(p.e);
    expect(upserts(p.server.sent).map((w) => [w.id, w.endedAt])).toEqual([
      [a.id, null],
      [a.id, at('18:20')],
      [b.id, null],
    ]);
    expect(p.server.workouts.get(a.id)?.endedAt).toBe(at('18:20'));
    expect(running(p.e)?.id).toBe(b.id);
    await p.e.close();
  });

  it('a start right before a pause: both happen, in order', async () => {
    const p = await offlinePhone();
    void p.e.workouts.start('weights');
    await p.e.workouts.pause();
    expect(isPaused(running(p.e)!)).toBe(true);
    await p.e.close();
  });
});

describe('rename', () => {
  const split = (names: string[]) =>
    names.map((name, position) => ({
      id: vid(),
      name,
      isRest: false,
      position,
      exerciseIds: [],
      lastTrained: null,
    }));

  it('works offline while it runs, survives Finish, Undo and a reload, and reaches the server', async () => {
    const p = phone();
    const [push, pull] = split(['Push', 'Pull']);
    p.server.boot = {
      exercises: [bench],
      splitDays: [push, pull],
      nextUp: { dayId: push.id, isRest: false, trainAnyway: null },
    };
    const e = p.make();
    await settle(e);
    p.state.online = false;
    const { id } = await e.workouts.start('weights');
    expect(e.workouts.view().title).toBe('Push');
    expect(await e.workouts.rename(id, 'Full body', null)).toBe(true);
    expect(e.workouts.view().title).toBe('Full body');
    // The first set does not make the day Push again.
    p.clock('18:10:00');
    log(e);
    expect(e.view(DATE).data).toMatchObject({ chosenDayId: null, nextUp: { dayId: push.id } });

    p.clock('18:40:00');
    await e.workouts.finish();
    await e.workouts.rename(id, 'Back and arms', null);
    await e.workouts.undoFinish(id);
    expect(running(e)).toMatchObject({ endedAt: null, name: 'Back and arms' });
    await e.workouts.finish();
    await e.workouts.rename(id, 'Pull', pull.id);
    expect(e.view(DATE).data).toMatchObject({ chosenDayId: pull.id });
    expect(e.workouts.rows().rows[0]).toMatchObject({ id, title: 'Pull' });
    await e.flushWrites();
    await e.close();

    const e2 = p.make();
    await e2.ready;
    expect(e2.workouts.rows().rows[0]).toMatchObject({ id, title: 'Pull' });
    p.state.online = true;
    await settle(e2);
    expect(p.server.workouts.get(id)).toMatchObject({ name: 'Pull', endedAt: at('18:40') });
    expect(upserts(p.server.sent).map((w) => w.splitDayId)).toEqual([
      undefined,
      null,
      undefined,
      null,
      undefined,
      undefined,
      pull.id,
    ]);
    // New times keep the name.
    await e2.workouts.setTimes(id, at('17:50'), at('18:40'));
    await settle(e2);
    expect(p.server.workouts.get(id)).toMatchObject({ name: 'Pull', startedAt: at('17:50') });
    await e2.close();
  });

  it('leaves the split day to another session of the date, and an unknown one alone', async () => {
    const p = await offlinePhone();
    const a = await p.e.workouts.start('weights');
    p.clock('18:20:00');
    await p.e.workouts.finish();
    expect(p.e.workouts.sharesDay(a)).toBe(false);
    p.clock('19:00:00');
    const b = await p.e.workouts.start('weights');
    expect(p.e.workouts.sharesDay(a)).toBe(true);
    await p.e.workouts.rename(a.id, 'Full body', null);
    expect(upserts(p.e.overlay()).at(-1)).not.toHaveProperty('splitDayId');
    // The first one has its own name now, so the day is the second one's.
    expect(p.e.workouts.sharesDay(b)).toBe(false);
    expect(await p.e.workouts.rename(vid(), 'Arms')).toBe(false);
    await p.e.close();
  });
});

describe('setTimes', () => {
  it('changes a finished one; refuses nonsense, an unknown id, and a start in the future', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('running');
    p.clock('19:00:00');
    await p.e.workouts.finish();
    expect(await p.e.workouts.setTimes(id, at('17:30'), at('18:45'))).toBe(true);
    expect(await p.e.workouts.setTimes(id, at('18:45'), at('18:45'))).toBe(false);
    expect(await p.e.workouts.setTimes(id, 'x', at('18:45'))).toBe(false);
    expect(await p.e.workouts.setTimes(vid(), at('17:30'), at('18:45'))).toBe(false);
    p.state.online = true;
    await settle(p.e);
    expect(p.server.workouts.get(id)).toMatchObject({
      startedAt: at('17:30'),
      endedAt: at('18:45'),
    });
    // synced, so no longer in the queue: still known. A future start becomes now, 24 h at most.
    expect(await p.e.workouts.setTimes(id, at('20:00'), at('23:00', '2026-12-20'))).toBe(true);
    await settle(p.e);
    expect(p.server.workouts.get(id)).toMatchObject({
      startedAt: at('19:00'),
      endedAt: at('19:00', '2026-12-15'),
    });
    await p.e.close();
  });
});

describe('a clock that went back, and limits', () => {
  it('never loses a finish: it ends at the last moment known', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('weights');
    p.clock('18:20:00');
    log(p.e);
    p.clock('18:30:00');
    await p.e.workouts.pause();
    p.clock('17:00:00');
    await p.e.workouts.resume();
    await p.e.workouts.finish();
    p.state.online = true;
    await settle(p.e);
    expect(p.server.workouts.get(id)).toMatchObject({ endedAt: at('18:20'), pauses: [] });
    expect(p.e.workouts.view().refused).toBeNull();
    await p.e.close();
  });

  it('with nothing in it, it ends just after its start', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('running');
    p.clock('17:00:00');
    await p.e.workouts.finish();
    p.state.online = true;
    await settle(p.e);
    expect(p.server.workouts.get(id)?.endedAt).toBe(`${DATE}T18:00:00.001Z`);
    await p.e.close();
  });

  it('caps a finish at 24 hours, and ends at a given time', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('weights');
    p.clock(40 * 60);
    await p.e.workouts.finish();
    expect(p.e.workouts.changes(() => true).changed.get(id)?.endedAt).toBe(
      at('18:00', '2026-12-15'),
    );
    await p.e.workouts.undoFinish(id);
    await p.e.workouts.finish(at('19:08'));
    expect(p.e.workouts.changes(() => true).changed.get(id)?.endedAt).toBe(at('19:08'));
    await p.e.close();
  });

  it('starting after the clock went back ends the other one at its last moment', async () => {
    const p = await offlinePhone();
    const a = await p.e.workouts.start('weights');
    p.clock('18:25:00');
    log(p.e);
    p.clock('17:50:00');
    const b = await p.e.workouts.start('running');
    p.state.online = true;
    await settle(p.e);
    expect(p.server.workouts.get(a.id)?.endedAt).toBe(at('18:25'));
    expect(p.server.running()?.id).toBe(b.id);
    await p.e.close();
  });

  it('stops adding pauses at the limit rather than have the workout refused', async () => {
    const p = phone();
    const sec = (n: number) => new Date(Date.parse(at('18:00')) + n * 1000).toISOString();
    const pauses = Array.from({ length: MAX_PAUSES }, (_, i) => ({
      from: sec(i * 2 + 1),
      to: sec(i * 2 + 2),
    }));
    const id = vid();
    const w = { id, kind: 'running' as const, date: DATE, startedAt: at('18:00'), pauses };
    p.server.workouts.set(id, { ...w, endedAt: null });
    const e = p.make();
    await settle(e);
    p.clock(30);
    await e.workouts.pause();
    expect(isPaused(running(e)!)).toBe(false);
    await e.workouts.finish();
    await settle(e);
    expect(p.server.workouts.get(id)?.endedAt).toBe(at('18:30'));
    await e.close();
  });
});

describe('midnight', () => {
  it('keeps running into the next day; sets after midnight count; the freshest copy decides', async () => {
    const p = await offlinePhone();
    p.state.online = true;
    p.clock('23:30:00');
    const { id } = await p.e.workouts.start('weights');
    await settle(p.e);
    const next = '2026-12-15';
    p.clock(40);
    await settle(p.e, next);
    log(p.e, next);
    await settle(p.e, next);
    expect(running(p.e)).toMatchObject({ id, date: DATE });
    expect(p.e.workouts.view().lastSetAt).toBe(at('00:10', next));

    // Ended elsewhere: the new day's copy says so, yesterday's still has it running.
    p.server.workouts.set(id, { ...p.server.workouts.get(id)!, endedAt: at('00:20', next) });
    p.clock(20);
    await p.e.load(next);
    expect(p.e.cachedDays().map((d) => d.workout?.id ?? null)).toEqual([null, id]);
    expect(running(p.e)).toBeNull();
    await p.e.close();
  });
});

describe('a refused change', () => {
  it('leaves the queue, is remembered, and the view falls back to the server', async () => {
    const p = await offlinePhone();
    p.server.reject = (m) => (m.type === 'workout.upsert' ? 'invalid_date' : null);
    const { id } = await p.e.workouts.start('weights');
    const set = log(p.e);
    expect(running(p.e)?.id).toBe(id);
    p.state.online = true;
    await settle(p.e);
    expect(p.e.unsyncedNow()).toEqual({ pending: 0, failed: 0 });
    expect(p.server.sets.has(set)).toBe(true); // what came after it went on
    expect(running(p.e)).toBeNull();
    const refused = { id, kind: 'weights', startedAt: at('18:00'), error: 'invalid_date' };
    expect(p.e.workouts.view().refused).toEqual(refused);
    await p.e.flushWrites();
    await p.e.close();

    const e2 = p.make();
    await e2.ready;
    expect(e2.workouts.view().refused).toEqual(refused);
    e2.workouts.dismissRefused();
    expect(e2.workouts.view().refused).toBeNull();
    await e2.close();
  });

  it('a later change to the same workout that applies clears it', async () => {
    const p = await offlinePhone();
    let first = true;
    p.server.reject = () => (first ? ((first = false), 'invalid_date') : null);
    await p.e.workouts.start('weights');
    p.clock(6);
    await p.e.workouts.pause();
    p.state.online = true;
    await settle(p.e);
    expect(p.e.workouts.view().refused).toBeNull();
    expect(isPaused(running(p.e)!)).toBe(true);
    await p.e.close();
  });

  it('reads the server again after a refusal', async () => {
    const p = await offlinePhone();
    p.server.reject = () => 'invalid';
    const stop = p.e.watch(DATE, 60_000);
    await p.e.workouts.start('weights');
    const before = p.server.gets.length;
    p.state.online = true;
    await p.e.sync();
    expect(p.server.gets.length).toBeGreaterThan(before);
    stop();
    await p.e.close();
  });
});

describe('other tabs, other devices, sign-out', () => {
  it('a finish queued in one tab is not undone by a pause in another', async () => {
    const p = await offlinePhone();
    const { id } = await p.e.workouts.start('weights');
    await p.e.flushWrites();
    const tab2 = p.make();
    await tab2.ready;
    expect(running(tab2)?.id).toBe(id);
    p.clock(10);
    await p.e.workouts.finish();
    await p.e.flushWrites();
    await tab2.workouts.pause();
    expect(running(tab2)).toBeNull();
    expect(await p.e.unsynced()).toEqual({ pending: 2, failed: 0 });
    await p.e.close();
    await tab2.close();
  });

  it('learns from /api/today that another device took over', async () => {
    const p = await offlinePhone();
    p.state.online = true;
    const a = await p.e.workouts.start('weights');
    await settle(p.e);
    const other = { ...a, id: vid(), startedAt: at('19:00') };
    p.server.workouts.set(a.id, { ...a, endedAt: at('19:00') });
    p.server.workouts.set(other.id, other);
    p.clock('19:05:00');
    await p.e.load(DATE);
    expect(running(p.e)?.id).toBe(other.id);
    await p.e.close();
  });

  it('queued workout writes count at sign-out', async () => {
    const userId = vid();
    const e = getEngine(userId); // no network in unit tests: stays waiting
    await e.ready;
    await e.workouts.start('running');
    expect(await syncBeforeSignOut(userId)).toEqual({ pending: 1, failed: 0 });
  });
});

describe('small things', () => {
  it('Keep going is kept per workout across a reload', async () => {
    const p = await offlinePhone();
    await p.e.workouts.start('running');
    p.clock(240);
    p.e.workouts.keepGoing();
    expect(p.e.workouts.view().keptAt).toBe(at('22:00'));
    await p.e.flushWrites();
    await p.e.close();
    const e2 = p.make();
    await e2.ready;
    expect(e2.workouts.view().keptAt).toBe(at('22:00'));
    p.clock(1);
    await e2.workouts.start('walking');
    expect(e2.workouts.view().keptAt).toBeNull();
    await e2.close();
  });

  it('the view is the same object until something in it changes', async () => {
    const p = await offlinePhone();
    await p.e.workouts.start('weights');
    const v = p.e.workouts.view();
    p.e.tickHabit(DATE, vid(), true);
    expect(p.e.workouts.view()).toBe(v);
    log(p.e);
    expect(p.e.workouts.view()).not.toBe(v);
    await p.e.close();
  });

  it('is named by the planned split day at once, then by the recorded one', async () => {
    const p = phone();
    const push = {
      id: vid(),
      name: 'Push',
      isRest: false,
      position: 0,
      exerciseIds: [],
      lastTrained: null,
    };
    p.server.boot = {
      exercises: [bench],
      splitDays: [push],
      nextUp: { dayId: push.id, isRest: false, trainAnyway: null },
    };
    const e = p.make();
    await settle(e);
    p.state.online = false;
    await e.workouts.start('weights');
    expect(e.workouts.view().title).toBe('Push');
    log(e);
    expect(e.workouts.view().title).toBe('Push');
    await e.close();
  });

  it('finish with nothing running rejects; pause and resume do nothing', async () => {
    const p = await offlinePhone();
    await p.e.workouts.pause();
    await p.e.workouts.resume();
    await expect(p.e.workouts.finish()).rejects.toThrow();
    expect(p.e.unsyncedNow().pending).toBe(0);
    await p.e.close();
  });

  it('a bootstrap cached before M8 reads as nothing running, and a start works on it', async () => {
    const p = phone();
    const old: Partial<ReturnType<typeof bootstrap>> = bootstrap({
      todaySets: [setDto({ exerciseId: bench.id })],
    });
    delete old.workout;
    const store = await openStore(p.userId);
    await store.putBootstrap({
      date: DATE,
      data: old as ReturnType<typeof bootstrap>,
      fetchedAt: 'x',
    });
    store.close();
    p.state.online = false;
    const e = p.make();
    await e.ready;
    expect(e.view(DATE).data?.workout).toBeNull();
    expect(running(e)).toBeNull();
    const { id } = await e.workouts.start('weights');
    expect(e.view(DATE).data?.workout?.id).toBe(id);
    await e.close();
  });
});
