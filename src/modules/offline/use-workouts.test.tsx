// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { howItWent } from '@/modules/workouts/summary';
import type { WorkoutDto } from '@/modules/workouts/types';
import { clearOfflineData } from './clear';
import { exercise, setDto, vid } from './fixtures.test-util';
import { OfflineProvider } from './provider';
import { getEngine, takeEngines } from './registry';
import { useToday } from './use-today';
import { useWorkout, useWorkouts, useWorkoutSummary } from './use-workouts';
import { summaryKey } from './workout-book';
import { MAX_SUMMARIES, WorkoutSummaryRead } from './workouts-read';
import { FakeServer } from './workouts.test-util';

// The hooks run on the real clock: the server holds workouts of earlier days.
const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const past = (days: number, over: Partial<WorkoutDto> = {}): WorkoutDto => ({
  id: vid(),
  kind: 'weights',
  date: ago(days * DAY).slice(0, 10),
  startedAt: ago(days * DAY),
  endedAt: ago(days * DAY - 3_600_000),
  pauses: [],
  ...over,
});

let server: FakeServer;
let userId: string;
const bench = exercise();

function setOnLine(value: boolean) {
  server.down = !value;
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <OfflineProvider userId={userId}>{children}</OfflineProvider>
);

const mount = (id?: string) =>
  renderHook(
    () => ({
      now: useWorkout(),
      list: useWorkouts(),
      one: useWorkoutSummary(id ?? 'none'),
      today: useToday(new Date().toISOString().slice(0, 10)),
    }),
    { wrapper },
  );

/** The app closes and opens again: a new engine on the same database. */
async function reload() {
  await getEngine(userId).flushWrites();
  await Promise.all(takeEngines(userId).map((e) => e.close()));
}

beforeEach(() => {
  server = new FakeServer();
  server.boot = { exercises: [bench] };
  userId = vid();
  vi.stubGlobal('fetch', server.fetch);
  setOnLine(true);
});
afterEach(async () => {
  await clearOfflineData(undefined, { force: true });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useWorkout', () => {
  it('starts and finishes at once, syncs, and every caller sees the same', async () => {
    const a = mount();
    const b = renderHook(() => useWorkout(), { wrapper });
    await waitFor(() => expect(a.result.current.now.status).toBe('ready'));
    expect(a.result.current.now.running).toBeNull();
    await act(() => a.result.current.now.start('weights'));
    const { running } = a.result.current.now;
    expect(running?.kind).toBe('weights');
    expect(b.result.current.running).toBe(running);
    expect(a.result.current.now.title).toBe('Weight training');
    await waitFor(() => expect(server.running()?.id).toBe(running!.id));
    await act(() => b.result.current.finish());
    expect(a.result.current.now.running).toBeNull();
    await waitFor(() => expect(server.running()).toBeNull());
    await waitFor(() => expect(a.result.current.list.items).toHaveLength(1));
    a.unmount();
    b.unmount();
  });

  it('opens with no network after a reload, still running', async () => {
    const first = mount();
    await waitFor(() => expect(first.result.current.now.status).toBe('ready'));
    setOnLine(false);
    await act(() => first.result.current.now.start('running'));
    const id = first.result.current.now.running!.id;
    first.unmount();
    await reload();
    const second = mount();
    await waitFor(() => expect(second.result.current.now.running?.id).toBe(id));
    expect(second.result.current.now.status).toBe('offline');
    second.unmount();
  });
});

describe('a workout finished with no network', () => {
  it('has its row and its summary at once, compared with the last one, also after a reload', async () => {
    const last = past(7);
    server.workouts.set(last.id, last);
    server.sets.set(
      'x',
      setDto({
        id: 'x',
        exerciseId: bench.id,
        date: last.date,
        weightG: 50_000,
        loggedAt: ago(7 * DAY - 60_000),
      }),
    );
    const first = mount();
    await waitFor(() => expect(first.result.current.list.items).toHaveLength(1));
    setOnLine(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    await act(() => first.result.current.now.start('weights'));
    act(() => {
      first.result.current.today.logSet({
        exerciseId: bench.id,
        date: first.result.current.now.running!.date,
        weightG: 60_000,
        reps: 5,
      });
    });
    let id = '';
    await act(async () => {
      id = await first.result.current.now.finish();
    });
    expect(first.result.current.list.items.map((w) => w.id)).toEqual([id, last.id]);
    expect(first.result.current.list.items[0]).toMatchObject({ sets: 1, totalG: 300_000 });
    expect(first.result.current.list.status).toBe('offline');
    first.unmount();
    await reload();

    const second = mount(id);
    await waitFor(() => expect(second.result.current.one.data?.sets).toHaveLength(1));
    await waitFor(() => expect(second.result.current.one.data?.previous?.id).toBe(last.id));
    const { data, status } = second.result.current.one;
    expect(status).toBe('offline');
    expect(data?.workout).toMatchObject({ id, title: 'Weight training', totalG: 300_000 });
    expect(data?.heart.state).toBe('waiting');
    expect(howItWent(data!).tone).toBe('better');

    // Back online: it syncs, then the server's own summary shows (its heart state is `none`).
    setOnLine(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(second.result.current.one.data?.heart.state).toBe('none'));
    expect(second.result.current.one.status).toBe('ready');
    expect(server.workouts.get(id)?.endedAt).not.toBeNull();
    second.unmount();
  });

  it('never claims a first one the phone cannot know about', async () => {
    const first = mount();
    await waitFor(() => expect(first.result.current.now.status).toBe('ready'));
    first.unmount();
    await reload();
    setOnLine(false);
    await getEngine(userId).ready;
    getEngine(userId).deleteCache('workouts');
    await getEngine(userId).workouts.start('weights');
    const id = await getEngine(userId).workouts.finish();
    const second = mount(id);
    await waitFor(() => expect(second.result.current.one.data).not.toBeNull());
    expect(second.result.current.one.data?.previousUnknown).toBe(true);
    expect(howItWent(second.result.current.one.data!).tone).toBe('plain');
    second.unmount();
  });
});

describe('useWorkouts', () => {
  it('pages, keeps the first page for offline, and merges edits and deletes', async () => {
    server.pageSize = 2;
    const all = [1, 2, 3].map((d) => past(d));
    for (const w of all) server.workouts.set(w.id, w);
    const first = mount();
    await waitFor(() => expect(first.result.current.list.items).toHaveLength(2));
    expect(first.result.current.list.hasMore).toBe(true);
    act(() => first.result.current.list.loadMore());
    await waitFor(() => expect(first.result.current.list.items).toHaveLength(3));
    expect(first.result.current.list.hasMore).toBe(false);
    first.unmount();
    await reload();

    setOnLine(false);
    const second = mount();
    await waitFor(() => expect(second.result.current.list.items).toHaveLength(2));
    expect(second.result.current.list.status).toBe('offline');
    await act(() => second.result.current.now.remove(all[0].id));
    await act(async () => {
      const end = new Date(Date.parse(all[1].startedAt) + 60_000).toISOString();
      expect(await second.result.current.now.setTimes(all[1].id, all[1].startedAt, end)).toBe(true);
    });
    expect(second.result.current.list.items.map((w) => [w.id, w.activeMs])).toEqual([
      [all[1].id, 60_000],
    ]);
    setOnLine(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(server.workouts.size).toBe(2));
    await waitFor(() => expect(second.result.current.list.status).toBe('ready'));
    // The list may answer before the delete is applied; the read after the batch fills the page.
    await waitFor(() =>
      expect(second.result.current.list.items.map((w) => w.id)).toEqual([all[1].id, all[2].id]),
    );
    second.unmount();
  });

  it('with nothing cached and no network, a failed read is an error', async () => {
    setOnLine(false);
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.list.status).toBe('error'));
    expect(result.current.list.items).toEqual([]);
    unmount();
  });
});

describe('useWorkoutSummary', () => {
  it('not_found for an unknown one, and for one just deleted here', async () => {
    const w = past(1);
    server.workouts.set(w.id, w);
    const gone = mount(vid());
    await waitFor(() => expect(gone.result.current.one.status).toBe('not_found'));
    gone.unmount();

    const { result, unmount } = mount(w.id);
    await waitFor(() => expect(result.current.one.data?.workout.id).toBe(w.id));
    setOnLine(false);
    await act(() => result.current.now.remove(w.id));
    expect(result.current.one).toMatchObject({ data: null, status: 'not_found' });
    unmount();
  });

  it('opens from its copy with no network, with a set deleted here left out', async () => {
    const w = past(1);
    const set = setDto({
      exerciseId: bench.id,
      date: w.date,
      loggedAt: ago(DAY - 60_000),
    });
    server.workouts.set(w.id, w);
    server.sets.set(set.id, set);
    const first = mount(w.id);
    await waitFor(() => expect(first.result.current.one.data?.sets).toHaveLength(1));
    first.unmount();
    await reload();
    setOnLine(false);
    const second = mount(w.id);
    await waitFor(() => expect(second.result.current.one.status).toBe('offline'));
    expect(second.result.current.one.data?.sets).toHaveLength(1);
    act(() => second.result.current.today.deleteSet(set.id));
    expect(second.result.current.one.data).toMatchObject({ sets: [], workout: { sets: 0 } });
    second.unmount();
  });

  it('refresh() asks Google, then reads again; offline it does nothing', async () => {
    const w = past(1);
    server.workouts.set(w.id, w);
    const { result, unmount } = mount(w.id);
    await waitFor(() => expect(result.current.one.data).not.toBeNull());
    const reads = () => server.gets.filter((g) => g === `/api/workouts/${w.id}`).length;
    const before = reads();
    let run: Promise<void> = Promise.resolve();
    act(() => {
      run = result.current.one.refresh();
    });
    expect(result.current.one.refreshing).toBe(true);
    await act(() => run);
    expect(result.current.one.refreshing).toBe(false);
    expect(server.posts).toContain('/api/activity/sync');
    expect(reads()).toBe(before + 1);

    setOnLine(false);
    const posts = server.posts.length;
    await act(() => result.current.one.refresh());
    expect(server.posts).toHaveLength(posts);
    unmount();
  });

  it(`keeps the last ${MAX_SUMMARIES}`, async () => {
    const engine = getEngine(userId);
    await engine.ready;
    const ids: string[] = [];
    for (let i = 0; i < MAX_SUMMARIES + 2; i++) {
      const w = past(i + 1);
      server.workouts.set(w.id, w);
      ids.push(w.id);
      const read = new WorkoutSummaryRead(engine, w.id);
      await read.revalidate();
      await new Promise((r) => setTimeout(r, 2)); // a later fetchedAt
    }
    await engine.flushWrites();
    const kept = await Promise.all(ids.map((id) => engine.readCacheRecord(summaryKey(id))));
    expect(kept.map((r) => r !== undefined)).toEqual(ids.map((_, i) => i >= 2));
  });
});
