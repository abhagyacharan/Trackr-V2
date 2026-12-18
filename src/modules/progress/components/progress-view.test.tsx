// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseProgress } from '@/modules/offline/use-progress';
import { computeStreak } from '../streak';
import type { LiftSummaryDto, ProgressDto } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let progress: UseProgress;
const retry = vi.fn();
const warmLifts = vi.fn<(ids: readonly string[]) => void>();
vi.mock('@/modules/offline/use-progress', () => ({
  useProgress: () => progress,
  useWarmLifts: () => warmLifts,
}));

const warmPages = vi.fn<(urls: readonly string[]) => void>();
vi.mock('@/modules/offline/register-sw', () => ({
  warmPages: (urls: readonly string[]) => warmPages(urls),
}));

import { ProgressView, WARM_LIFTS, warmUrls } from './progress-view';

const TODAY = '2026-12-13';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  retry.mockReset();
  warmPages.mockReset();
  warmLifts.mockReset();
});
afterEach(() => cleanup());

const lift = (over: Partial<LiftSummaryDto>): LiftSummaryDto => ({
  id: over.name ?? 'x',
  stalledSince: null,
  name: 'x',
  kind: 'weights',
  perDumbbell: false,
  muscle: null,
  metric: 'e1rm',
  best: 100_000,
  change: { delta: 5000 },
  spark: [90_000, 95_000, 100_000],
  lastPrDate: '2026-12-07',
  lastLogged: '2026-12-07',
  prCount: 1,
  ...over,
});

const LIFTS = [
  lift({ id: 'd', name: 'Deadlift', lastLogged: TODAY, lastPrDate: TODAY, prCount: 2 }),
  lift({ id: 'b', name: 'Bench press', change: 'new', prCount: 6 }),
  lift({
    id: 'p',
    name: 'Pull-ups',
    metric: 'reps',
    best: 12,
    change: { delta: -1 },
    kind: 'bodyweight',
    lastLogged: '2026-12-01',
  }),
  lift({ id: 'o', name: 'Arnold press', lastLogged: '2026-06-01', change: null, lastPrDate: null }),
];

function dto(over: Partial<ProgressDto> = {}): ProgressDto {
  return {
    profile: { units: 'kg', timeZone: 'Europe/London' },
    streak: computeStreak({
      gymDates: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-07', '2026-12-10'],
      today: TODAY,
      target: 3,
    }),
    month: { gymDays: 11, prs: 6 },
    habitsWeek: [
      { id: 'h1', name: 'Creatine', last7: [true, true, false, true, true, true, true] },
    ],
    lifts: LIFTS,
    recentCutoff: '2026-09-14',
    ...over,
  };
}

const set = (p: Partial<UseProgress>) => {
  progress = { data: null, status: 'loading', retry, ...p };
};

const liftNames = () =>
  within(screen.getByRole('region', { name: 'Lifts' }))
    .getAllByRole('link')
    .map((a) => a.querySelector('div > div')!.textContent);

describe('2a Progress', () => {
  it('loading: the skeleton, said as loading', () => {
    set({});
    render(<ProgressView />);
    expect(screen.getByRole('status', { name: 'Loading progress' })).toBeTruthy();
  });

  it('error with nothing cached: the card with Try again', () => {
    set({ status: 'error' });
    render(<ProgressView />);
    expect(screen.getByText("Couldn't load Progress")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('a stalled lift carries a Stalled chip in words and since when; others do not', () => {
    const lifts = LIFTS.map((l) => (l.id === 'b' ? { ...l, stalledSince: '2026-11-16' } : l));
    set({ data: dto({ lifts }), status: 'ready' });
    render(<ProgressView />);
    const bench = screen.getByRole('link', { name: /Bench press/ });
    const chip = bench.querySelector('[data-stalled]')!;
    expect(chip.textContent).toBe('Stalled');
    expect(chip.querySelector('svg')).toBeTruthy();
    expect(bench.textContent).toContain('no PR since 16 Nov');
    expect(bench.querySelector('[data-change]')).toBeNull();
    expect(
      screen.getByRole('link', { name: /Deadlift/ }).querySelector('[data-stalled]'),
    ).toBeNull();
  });

  it('filled: streak, month, the last 90 days of lifts newest first, habits', () => {
    set({ data: dto(), status: 'ready' });
    render(<ProgressView />);
    expect(screen.getAllByText(/1-week streak|week streak/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('PRs in December').length).toBeGreaterThan(0);
    expect(liftNames()).toEqual(['Deadlift', 'Bench press', 'Pull-ups']);
    // the row says its change and best in words; down is not red
    const pull = screen.getByRole('link', { name: /Pull-ups/ });
    expect(pull.getAttribute('href')).toBe('/progress/p');
    expect(pull.textContent).toContain('Down 1 rep over 4 weeks');
    expect(pull.textContent).toContain('Most reps 12');
    expect(pull.querySelector('[data-change="down"]')!.className).not.toContain('text-pr');
    expect(screen.getByRole('link', { name: /Deadlift/ }).textContent).toContain('PR today');
    expect(screen.getByRole('link', { name: /Bench press/ }).textContent).toContain('New');
    expect(screen.getAllByText('Creatine: 6 of 7 days this week').length).toBeGreaterThan(0);
  });

  it('sorts by PRs and A–Z in place', () => {
    set({ data: dto(), status: 'ready' });
    render(<ProgressView />);
    fireEvent.click(screen.getByRole('radio', { name: 'PRs' }));
    expect(liftNames()).toEqual(['Bench press', 'Deadlift', 'Pull-ups']);
    fireEvent.click(screen.getByRole('radio', { name: 'A–Z' }));
    expect(liftNames()).toEqual(['Bench press', 'Deadlift', 'Pull-ups']);
    fireEvent.click(screen.getByRole('radio', { name: 'Recent' }));
    expect(liftNames()).toEqual(['Deadlift', 'Bench press', 'Pull-ups']);
  });

  it('Show all N adds the older lifts in place', () => {
    set({ data: dto(), status: 'ready' });
    render(<ProgressView />);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 4 lifts' }));
    expect(liftNames()).toEqual(['Deadlift', 'Bench press', 'Pull-ups', 'Arnold press']);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    const old = screen.getByRole('link', { name: /Arnold press/ });
    expect(old.textContent).toContain('Last 1 Jun');
  });

  it('empty: no streak yet and Log your first lift → Today', () => {
    set({ data: dto({ lifts: [], habitsWeek: [] }), status: 'ready' });
    render(<ProgressView />);
    expect(screen.getAllByText('Log your first lift').length).toBe(1);
    expect(screen.getByRole('link', { name: 'Go to Today' }).getAttribute('href')).toBe('/today');
    expect(screen.queryByRole('radiogroup', { name: 'Sort lifts' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Sort lifts' })).toBeNull();
  });

  it('offline: the cached copy under the offline bar', () => {
    set({ data: dto(), status: 'offline' });
    render(<ProgressView />);
    expect(screen.getByText(/showing saved data/)).toBeTruthy();
    expect(liftNames()).toHaveLength(3);
    expect(warmPages).not.toHaveBeenCalled();
    expect(warmLifts).not.toHaveBeenCalled();
  });

  it('a failed refresh keeps the cached copy and offers Retry', () => {
    set({ data: dto(), status: 'error' });
    render(<ProgressView />);
    expect(screen.getByText("Couldn't refresh Progress")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalled();
  });

  it('online: asks the worker to keep the first lifts’ 2b pages and their data, once', () => {
    set({ data: dto(), status: 'ready' });
    const { rerender } = render(<ProgressView />);
    expect(warmPages).toHaveBeenCalledWith([
      '/progress/d',
      '/progress/b',
      '/progress/p',
      '/progress/o',
    ]);
    expect(warmLifts).toHaveBeenCalledWith(['d', 'b', 'p', 'o']);
    rerender(<ProgressView />);
    expect(warmPages).toHaveBeenCalledTimes(1);
    expect(warmLifts).toHaveBeenCalledTimes(1);
  });

  it('keeps at most 8 pages warm', () => {
    const many = Array.from({ length: 12 }, (_, i) => lift({ id: `l${i}`, name: `L${i}` }));
    expect(warmUrls({ lifts: many })).toHaveLength(WARM_LIFTS);
    expect(WARM_LIFTS).toBe(8);
  });
});
