// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseLift } from '@/modules/offline/use-progress';
import type { SetDto } from '@/modules/today/types';
import type { LiftDto } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({ notFound: () => notFound() }));

let lift: UseLift;
const calls: { id: string; range: string }[] = [];
vi.mock('@/modules/offline/use-progress', () => ({
  useLift: (id: string, range: string) => {
    calls.push({ id, range });
    return lift;
  },
}));

// The sheets are tested on their own: here only how 2b opens them.
type SheetProps = { open: boolean; mode?: string; date?: string; target?: unknown };
let logProps: SheetProps | null = null;
let logSeen: SheetProps[] = [];
let formProps: (SheetProps & { initial: { id?: string; name: string } }) | null = null;
vi.mock('@/modules/lifts/components/log-sheet', () => ({
  LogSheet: (p: SheetProps) => {
    logProps = p;
    logSeen.push(p);
    return null;
  },
}));
vi.mock('@/modules/exercises/components/exercise-form-sheet', () => ({
  ExerciseFormSheet: (p: SheetProps & { initial: { id?: string; name: string } }) => {
    formProps = p;
    return null;
  },
}));

import { LiftView, linePoints } from './lift-view';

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
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  logProps = null;
  logSeen = [];
  formProps = null;
  calls.length = 0;
  notFound.mockClear();
});
afterEach(() => cleanup());

let n = 0;
const set = (date: string, kg: number, reps: number, pr = false): SetDto => ({
  id: `s${++n}`,
  exerciseId: 'ex',
  date,
  weightG: kg * 1000,
  reps,
  prKind: pr ? 'e1rm' : null,
  firstLog: false,
  loggedAt: `${date}T10:00:00.000Z`,
});

const HEADER = {
  id: 'ex',
  name: 'Bench press',
  kind: 'weights' as const,
  perDumbbell: false,
  muscle: 'chest' as const,
};

function bench(): LiftDto {
  const a = set('2026-12-12', 60, 5);
  const b = set(TODAY, 50, 8);
  const c = set(TODAY, 62.5, 5, true);
  return {
    profile: { units: 'kg' },
    exercise: { ...HEADER, subgroup: null },
    metric: 'e1rm',
    range: '3m',
    points: [
      { date: '2026-12-12', value: 70_000, pr: false },
      { date: TODAY, value: 72_917, pr: true },
    ],
    best: { value: 72_917, date: TODAY },
    bestByReps: [
      { reps: 5, weightG: 62_500, date: TODAY, repsDone: 5 },
      { reps: 8, weightG: 50_000, date: TODAY, repsDone: 8 },
    ],
    history: [
      { date: TODAY, sets: [b, c], bestSetId: c.id },
      { date: '2026-12-12', sets: [a], bestSetId: a.id },
    ],
    nextCursor: null,
    insights: { stall: null, sleep: null },
  };
}

const state = (p: Partial<UseLift>) => {
  lift = {
    fetchedAt: null,
    data: null,
    status: 'loading',
    loadMore: vi.fn(),
    loadingMore: false,
    retry: vi.fn(),
    ...p,
  };
};

const view = () =>
  render(<LiftView header={HEADER} initialDate={TODAY} timeZone="Europe/London" />);

describe('2b Lift', () => {
  it('loading: the name in the header and the skeleton', () => {
    state({});
    view();
    expect(screen.getAllByRole('heading', { level: 1, name: 'Bench press' }).length).toBe(2);
    expect(screen.getByRole('status', { name: 'Loading the lift' })).toBeTruthy();
    expect(calls[0]).toEqual({ id: 'ex', range: '3m' });
  });

  it('filled: best, a two-point chart, best by reps and history with PR and best marks', () => {
    state({ data: bench(), status: 'ready' });
    const { container } = view();
    expect(screen.getAllByText('Best estimated 1RM · 62.5 × 5 · PR today').length).toBe(2);
    expect(container.querySelector('svg[data-chart]')!.getAttribute('data-points')).toBe('2');
    const reps = screen.getByRole('region', { name: 'Best by reps' });
    expect(within(reps).getByText('5 reps: 62.5 kg on 13 Dec, latest PR')).toBeTruthy();
    const history = screen.getByRole('region', { name: 'History' });
    const days = within(history).getAllByRole('button');
    expect(days).toHaveLength(2);
    expect(days[0].textContent).toContain('Sun 13 Dec');
    expect(days[0].textContent).toContain('62.5 × 5, PR, best set');
    expect(days[1].textContent).toContain('60 × 5, best set');
    expect(within(history).getByText('2 days')).toBeTruthy();
  });

  it('a history day opens 2c: the log sheet locked to that day', async () => {
    state({ data: bench(), status: 'ready' });
    view();
    const history = screen.getByRole('region', { name: 'History' });
    fireEvent.click(within(history).getAllByRole('button')[1]);
    await waitFor(() =>
      expect(logProps).toMatchObject({ open: true, mode: 'day', date: '2026-12-12' }),
    );
  });

  it('Log opens 1b for this lift; the pencil opens 1e to edit it', async () => {
    state({ data: bench(), status: 'ready' });
    view();
    fireEvent.click(screen.getAllByRole('button', { name: 'Log Bench press' })[0]);
    await waitFor(() =>
      expect(logProps).toMatchObject({
        open: true,
        mode: 'today',
        target: { exerciseId: 'ex' },
      }),
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Edit/ })[0]);
    await waitFor(() =>
      expect(formProps).toMatchObject({ open: true, initial: { id: 'ex', name: 'Bench press' } }),
    );
  });

  it('the sheet mounts closed on each opening, then opens (so it slides up)', async () => {
    state({ data: bench(), status: 'ready' });
    view();
    logSeen = [];
    fireEvent.click(screen.getAllByRole('button', { name: 'Log Bench press' })[0]);
    // the first render of the new opening is closed
    expect(logSeen[0]?.open).toBe(false);
    await waitFor(() => expect(logSeen.at(-1)?.open).toBe(true));
  });

  it('the range changes the read', () => {
    state({ data: bench(), status: 'ready' });
    view();
    fireEvent.click(screen.getByRole('radio', { name: '1Y' }));
    expect(calls.at(-1)).toEqual({ id: 'ex', range: '1y' });
  });

  it('one day only: no chart, "The chart needs two days"', () => {
    const one = bench();
    one.points = [one.points[1]];
    one.history = [one.history[0]];
    state({ data: one, status: 'ready' });
    const { container } = view();
    expect(screen.getByText('The chart needs two days')).toBeTruthy();
    expect(container.querySelector('svg[data-chart]')).toBeNull();
  });

  it('bodyweight by reps: most reps, one best-by-reps cell', () => {
    const s1 = set('2026-12-12', 0, 10);
    const s2 = set(TODAY, 0, 12, true);
    state({
      status: 'ready',
      data: {
        ...bench(),
        exercise: { ...HEADER, name: 'Pull-ups', kind: 'bodyweight', subgroup: null },
        metric: 'reps',
        points: [
          { date: '2026-12-12', value: 10, pr: false },
          { date: TODAY, value: 12, pr: true },
        ],
        best: { value: 12, date: TODAY },
        bestByReps: [],
        history: [
          { date: TODAY, sets: [s2], bestSetId: s2.id },
          { date: '2026-12-12', sets: [s1], bestSetId: s1.id },
        ],
      },
    });
    view();
    expect(screen.getAllByText('Most reps · PR today').length).toBe(2);
    const reps = screen.getByRole('region', { name: 'Best by reps' });
    expect(within(reps).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getAllByText('12 reps').length).toBeGreaterThan(0);
  });

  it('Show more loads the next page', () => {
    const more = vi.fn();
    state({ data: { ...bench(), nextCursor: '2026-12-12' }, status: 'ready', loadMore: more });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(more).toHaveBeenCalled();
  });

  it('offline: the cached lift under the offline bar', () => {
    state({ data: bench(), status: 'offline' });
    view();
    expect(screen.getAllByText(/showing saved data/).length).toBeGreaterThan(0);
  });

  it('error with nothing cached: the card with Try again', () => {
    const retry = vi.fn();
    state({ status: 'error', retry });
    view();
    expect(screen.getByText("Couldn't load Bench press")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('not found: the 404 (9a)', () => {
    state({ status: 'not_found' });
    expect(() => view()).toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });

  it('gives each chart point its day and best set', () => {
    const pts = linePoints(bench(), TODAY);
    expect(pts).toEqual([
      { date: '2026-12-12', value: 70, pr: false, label: '12 Dec', detail: '60 × 5' },
      { date: TODAY, value: 72.9, pr: true, label: '13 Dec', detail: '62.5 × 5' },
    ]);
  });
});
