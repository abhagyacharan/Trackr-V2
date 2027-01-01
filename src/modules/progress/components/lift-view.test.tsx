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

  it('several records in a day: only the newest keeps the PR badge', () => {
    const one = bench();
    const sets = [set(TODAY, 60, 5, true), set(TODAY, 62.5, 5, true), set(TODAY, 50, 5)];
    one.history = [{ date: TODAY, sets, bestSetId: sets[1]!.id }];
    state({ status: 'ready', data: one });
    const { container } = view();
    const badges = [...container.querySelectorAll('[data-day] [data-pr]')];
    expect(badges.map((b) => b.textContent)).toEqual(['62.5 × 5, PR, best set']);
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

  describe('M7 insights', () => {
    const STALL = {
      lastPr: { date: '2026-11-16', value: 43_750 },
      window: { from: '2026-11-23', to: '2026-12-13' },
      prev: { from: '2026-11-02', to: '2026-11-22' },
      changed: [
        { key: 'sleep' as const, before: 425, now: 380 },
        { key: 'sessions' as const, before: 2, now: 1.3 },
        { key: 'rhr' as const, before: 56, now: 60 },
      ],
      same: ['hrv' as const, 'steps' as const, 'reps' as const],
      fitbit: true,
      basedOn: { days: 42, liftDays: 10, nights: 41 },
    };
    const SHOWN = {
      state: 'shown' as const,
      splitMin: 450,
      longer: { pct: 4.2, days: 7 },
      shorter: { pct: -1.1, days: 7 },
      clear: true,
      basedOn: 14,
    };
    const withInsights = (insights: LiftDto['insights']) => ({ ...bench(), insights });

    it('nothing is drawn for null insights', () => {
      state({ data: bench(), status: 'ready' });
      view();
      expect(screen.queryByTestId('stall-note')).toBeNull();
      expect(screen.queryByTestId('sleep-lift')).toBeNull();
    });

    it('stalled with Fitbit: heading, last PR, windows, rows with units, same line, advice', () => {
      state({ data: withInsights({ stall: STALL, sleep: null }), status: 'ready' });
      view();
      const note = screen.getByRole('region', { name: 'No PR in 3 weeks' });
      expect(within(note).getByRole('heading', { name: 'No PR in 3 weeks' })).toBeTruthy();
      expect(within(note).getByText('Last PR Mon 16 Nov · 43.8 kg')).toBeTruthy();
      expect(within(note).getByText('2–22 Nov')).toBeTruthy();
      expect(within(note).getByText('23 Nov–13 Dec')).toBeTruthy();
      expect(within(note).getByText('7 h 05')).toBeTruthy();
      expect(within(note).getByText('6 h 20')).toBeTruthy();
      expect(within(note).getByText('Bench press sessions a week')).toBeTruthy();
      expect(within(note).getByText('1.3')).toBeTruthy();
      expect(within(note).getByText('56 bpm')).toBeTruthy();
      expect(within(note).getByText('60 bpm')).toBeTruthy();
      expect(
        within(note).getByText('About the same: HRV, steps and reps of your top set.'),
      ).toBeTruthy();
      expect(
        within(note).getByText('A change of rep range or a lighter week often helps.'),
      ).toBeTruthy();
      expect(
        within(note).getByText('Based on 42 days: 10 Bench press days and 41 nights.'),
      ).toBeTruthy();
      expect(within(note).queryByRole('link')).toBeNull();
    });

    it('stalled, nothing changed, everything checked: the lede and the Checked line', () => {
      const same = ['sleep', 'sessions', 'reps', 'rhr', 'hrv', 'steps'] as const;
      const stall = { ...STALL, changed: [], same: [...same] };
      state({ data: withInsights({ stall, sleep: null }), status: 'ready' });
      view();
      const note = screen.getByTestId('stall-note');
      expect(note.textContent).toContain('Nothing in your sleep or training changed much.');
      expect(note.textContent).toContain('A change of rep range or a lighter week often helps.');
      expect(within(note).queryByText(/About the same/)).toBeNull();
      expect(
        within(note).getByText(
          'Checked: sleep, resting heart rate, HRV, steps, sessions a week and reps of your top set, last 3 weeks against the 3 before. Based on 42 days: 10 Bench press days and 41 nights.',
        ),
      ).toBeTruthy();
    });

    it('stalled, nothing changed, Fitbit but sleep not checked: no claim about sleep', () => {
      // fewer than 7 nights in a window: the sleep row was not compared
      const stall = {
        ...STALL,
        changed: [],
        same: ['sessions' as const, 'reps' as const, 'steps' as const],
      };
      state({ data: withInsights({ stall, sleep: null }), status: 'ready' });
      view();
      const note = screen.getByTestId('stall-note');
      expect(note.textContent).toContain('Nothing in your training changed much.');
      expect(note.textContent).not.toMatch(/your sleep/);
      expect(note.textContent).toContain(
        'Checked: steps, sessions a week and reps of your top set, last 3 weeks against the 3 before.',
      );
      expect(note.textContent).not.toMatch(/Checked:[^.]*sleep/);
    });

    it('stalled with changes: no Checked line (the rows and About the same say it)', () => {
      state({ data: withInsights({ stall: STALL, sleep: null }), status: 'ready' });
      view();
      expect(screen.getByTestId('stall-note').textContent).not.toContain('Checked:');
    });

    it('stalled without Fitbit: training rows only and a link to the Google settings', () => {
      const stall = {
        ...STALL,
        fitbit: false,
        changed: [{ key: 'sessions' as const, before: 2, now: 1.3 }],
        same: ['reps' as const],
        basedOn: { days: 42, liftDays: 10, nights: 0 },
      };
      state({ data: withInsights({ stall, sleep: null }), status: 'ready' });
      view();
      const note = screen.getByTestId('stall-note');
      expect(within(note).queryByText('Sleep, a night')).toBeNull();
      const link = within(note).getByRole('link', {
        name: 'Connect Fitbit to see sleep and heart next to this',
      });
      expect(link.getAttribute('href')).toBe('/settings/google');
      expect(within(note).getByText('Based on 42 days: 10 Bench press days.')).toBeTruthy();
    });

    it('sleep shown: the sentence, both bars with values in text, the basis', () => {
      state({ data: withInsights({ stall: null, sleep: SHOWN }), status: 'ready' });
      view();
      const box = screen.getByRole('region', { name: 'Sleep and this lift' });
      expect(box.textContent).toContain(
        'After your longer nights (7 h 30+) your top sets were 4.2 % above trend; after shorter ones, 1.1 % below.',
      );
      expect(within(box).getByText('+4.2 %')).toBeTruthy();
      expect(within(box).getByText('\u22121.1 %')).toBeTruthy();
      expect(within(box).getByText('Based on 14 training days.', { exact: false })).toBeTruthy();
      expect(box.textContent).not.toContain('No clear difference');
    });

    it('sleep with no clear difference: said first', () => {
      const sleep = {
        ...SHOWN,
        clear: false,
        longer: { pct: 1, days: 8 },
        shorter: { pct: 0, days: 8 },
      };
      state({ data: withInsights({ stall: null, sleep }), status: 'ready' });
      view();
      const box = screen.getByTestId('sleep-lift');
      const lede = within(box).getByText('No clear difference.').parentElement!;
      expect(lede.textContent!.startsWith('No clear difference.')).toBe(true);
      expect(box.textContent).toContain('after shorter ones, on trend');
    });

    it('sleep need: under 12 days, and 12 or more with a lopsided split', () => {
      state({
        data: withInsights({ stall: null, sleep: { state: 'need', have: 5, need: 12 } }),
        status: 'ready',
      });
      view();
      expect(screen.getByText('Needs 12 training days with sleep data (5 so far)')).toBeTruthy();
      expect(screen.getByRole('img', { name: '5 of 12 training days' })).toBeTruthy();
      cleanup();
      state({
        data: withInsights({ stall: null, sleep: { state: 'need', have: 13, need: 12 } }),
        status: 'ready',
      });
      view();
      expect(
        screen.getByText(
          'Not enough longer and shorter nights yet to compare (13 training days so far)',
        ),
      ).toBeTruthy();
    });

    it('sits between the chart and Best by reps', () => {
      state({ data: withInsights({ stall: STALL, sleep: SHOWN }), status: 'ready' });
      const { container } = view();
      const chart = container.querySelector('svg[data-chart]')!;
      const stall = screen.getByTestId('stall-note');
      const sleep = screen.getByTestId('sleep-lift');
      const reps = screen.getByRole('region', { name: 'Best by reps' });
      const before = (a: Node, b: Node) =>
        !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(before(chart, stall)).toBe(true);
      expect(before(stall, sleep)).toBe(true);
      expect(before(sleep, reps)).toBe(true);
    });

    it('offline: both blocks say as of the cached time', () => {
      state({
        data: withInsights({ stall: STALL, sleep: SHOWN }),
        status: 'offline',
        fetchedAt: '2026-12-13T07:40:00.000Z',
      });
      view();
      expect(screen.getAllByText(/as of 07:40/)).toHaveLength(2);
    });

    it('online: no as of', () => {
      state({
        data: withInsights({ stall: STALL, sleep: SHOWN }),
        status: 'ready',
        fetchedAt: '2026-12-13T07:40:00.000Z',
      });
      view();
      expect(screen.queryByText(/as of/)).toBeNull();
    });
  });

  it('gives each chart point its day and best set', () => {
    const pts = linePoints(bench(), TODAY);
    expect(pts).toEqual([
      { date: '2026-12-12', value: 70, pr: false, label: '12 Dec', detail: '60 × 5' },
      { date: TODAY, value: 72.9, pr: true, label: '13 Dec', detail: '62.5 × 5' },
    ]);
  });
});
