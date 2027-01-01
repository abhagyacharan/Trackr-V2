// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseWorkout, UseWorkouts } from '@/modules/offline/use-workouts';
import type { WorkoutRow } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

let list: UseWorkouts;
let workout: Partial<UseWorkout>;
vi.mock('@/modules/offline/use-workouts', () => ({
  useWorkouts: () => list,
  useWorkout: () => workout,
}));
vi.mock('@/modules/offline/use-today', () => ({
  useToday: () => ({
    data: { profile: { units: 'kg', timeZone: 'UTC' }, splitDays: [], nextUp: {} },
  }),
}));

import { HistoryView } from './history-view';
import { formatLength } from './workout-row';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T19:00:00Z'));
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  workout = { running: null, status: 'ready' };
  list = {
    items: [],
    status: 'ready',
    hasMore: false,
    loadingMore: false,
    loadMore: vi.fn(),
    retry: vi.fn(),
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const row = (id: string, date: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id,
  kind: 'weights',
  date,
  startedAt: `${date}T17:31:00.000Z`,
  endedAt: `${date}T18:35:00.000Z`,
  pauses: [],
  title: 'Push',
  activeMs: 64 * 60_000,
  sets: 19,
  totalG: 3_605_000,
  prs: 0,
  avgBpm: null,
  ...over,
});
const link = (id: string) => document.querySelector(`[data-workout="${id}"]`)!;

describe('HistoryView', () => {
  it('rows by month: weights say sets and kg and PRs, other kinds their average', () => {
    list.items = [
      row('a', '2026-12-13', { prs: 1 }),
      row('b', '2026-12-11', {
        kind: 'running',
        title: 'Running',
        activeMs: 32 * 60_000,
        sets: 0,
        totalG: 0,
        avgBpm: 148,
      }),
      row('c', '2026-11-30', { sets: 0, totalG: 0 }),
      row('d', '2025-12-01', { kind: 'walking', title: 'Walking', sets: 0 }),
      row('e', '2025-11-01', { sets: 1, totalG: 0, prs: 2 }),
    ];
    render(<HistoryView />);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'December',
      'November',
      'December 2025',
      'November 2025',
    ]);
    expect(link('a').getAttribute('href')).toBe('/activity/a');
    expect(link('a').textContent).toBe('PushToday, 17:311 h 0419 sets · 3,605 kg · 1 PR');
    expect(link('b').textContent).toBe('RunningFri 11 Dec, 17:3132 minavg 148 bpm');
    expect(link('c').textContent).toContain('No sets');
    expect(link('d').textContent).not.toContain('bpm');
    expect(link('e').textContent).toContain('1 set · 2 PRs');
  });

  it('lengths', () => {
    expect(formatLength(32 * 60_000)).toBe('32 min');
    expect(formatLength(64 * 60_000)).toBe('1 h 04');
    expect(formatLength(10_000)).toBe('0 min');
  });

  it('none yet: Start opens the sheet; no button while one runs', async () => {
    render(<HistoryView />);
    expect(screen.getByText('No activities yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start activity' }));
    await act(async () => {});
    expect(screen.getByRole('radiogroup', { name: 'Activity' })).toBeTruthy();
    cleanup();
    workout = { running: { id: 'r' } as UseWorkout['running'] };
    render(<HistoryView />);
    expect(screen.queryByRole('button', { name: 'Start activity' })).toBeNull();
  });

  it('loading: shapes; error: Try again', () => {
    list.status = 'loading';
    const { rerender } = render(<HistoryView />);
    expect(screen.getByRole('status', { name: 'Loading activities' })).toBeTruthy();
    list = { ...list, status: 'error' };
    rerender(<HistoryView />);
    expect(screen.getByText("Couldn't load your activities")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(list.retry).toHaveBeenCalledOnce();
  });

  it('offline: the bar over the saved list, and Load more waits', () => {
    list = { ...list, status: 'offline', hasMore: true, items: [row('a', '2026-12-13')] };
    render(<HistoryView />);
    expect(screen.getAllByText(/showing saved data/).length).toBeGreaterThan(0);
    const more = screen.getByRole('button', { name: 'Load more' }) as HTMLButtonElement;
    expect(more.disabled).toBe(true);
  });

  it('loads more by the button, and by scrolling to the end', () => {
    let seen!: (entries: { isIntersecting: boolean }[]) => void;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof seen) {
          seen = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    list = { ...list, hasMore: true, items: [row('a', '2026-12-13')] };
    render(<HistoryView />);
    expect(
      within(screen.getByRole('list', { name: 'December' })).getAllByRole('link'),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    act(() => seen([{ isIntersecting: false }]));
    expect(list.loadMore).toHaveBeenCalledTimes(1);
    act(() => seen([{ isIntersecting: true }]));
    expect(list.loadMore).toHaveBeenCalledTimes(2);
  });
});
