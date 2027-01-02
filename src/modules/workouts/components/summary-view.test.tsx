// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { exercise, setDto, vid } from '@/modules/offline/fixtures.test-util';
import type { UseWorkout, UseWorkoutSummary } from '@/modules/offline/use-workouts';
import type { SplitDayDto } from '@/modules/today/types';
import type { LocalSummary } from '../local';
import type { HeartState, WorkoutHeart, WorkoutRow } from '../types';

vi.mock('next/navigation', () => import('./running-nav.test-util'));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
let read: UseWorkoutSummary;
let workout: UseWorkout;
vi.mock('@/modules/offline/use-workouts', () => ({
  useWorkoutSummary: () => read,
  useWorkout: () => workout,
}));
let units: 'kg' | 'lb' = 'kg';
let splitDays: Pick<SplitDayDto, 'id' | 'name' | 'isRest' | 'lastTrained'>[] = [];
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/sonner', () => ({ toast }));
vi.mock('@/modules/offline/use-today', () => ({
  useToday: () => ({ data: { profile: { units }, splitDays }, status: 'ready' }),
}));

import { went } from './running-nav.test-util';
import { SummaryView } from './summary-view';

const DAY = '2026-12-13';
const T = (time: string) => `${DAY}T${time}:00.000Z`;
const ID = vid();
const press = exercise({
  name: 'Incline dumbbell press',
  perDumbbell: true,
  lastSession: {
    date: '2026-11-30',
    sets: [setDto({ exerciseId: 'x', weightG: 17_500, reps: 8 })],
  },
});
const pushUps = exercise({ name: 'Push-ups', kind: 'bodyweight' });
const SETS = [
  setDto({ exerciseId: pushUps.id, weightG: 0, reps: 25, date: DAY, loggedAt: T('17:33') }),
  setDto({
    exerciseId: press.id,
    weightG: 20_000,
    reps: 6,
    date: DAY,
    loggedAt: T('17:45'),
    prKind: 'reps',
  }),
  setDto({ exerciseId: press.id, weightG: 20_000, reps: 5, date: DAY, loggedAt: T('18:00') }),
];
const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id: ID,
  kind: 'weights',
  date: DAY,
  startedAt: T('17:31'),
  endedAt: T('18:35'),
  pauses: [],
  title: 'Push',
  activeMs: 64 * 60_000,
  sets: 3,
  totalG: 440_000,
  prs: 1,
  avgBpm: null,
  ...over,
});
/** 100 bpm, with 130 around each set; `null` steps where asked. */
const series = (over: Record<number, number | null> = {}) =>
  Array.from({ length: 257 }, (_, i) => {
    if (i in over) return over[i];
    return SETS.some((s) => i === (Date.parse(s.loggedAt) - Date.parse(T('17:31'))) / 15_000)
      ? 130
      : 100;
  });
const heart = (state: HeartState, over: Partial<WorkoutHeart> = {}): WorkoutHeart => ({
  state,
  avg: null,
  max: null,
  caloriesKcal: null,
  stepS: 15,
  series: [],
  ...over,
});
const FULL = heart('full', { avg: 104, max: 130, series: series() });
const summary = (over: Partial<LocalSummary> = {}): LocalSummary => ({
  workout: row(),
  previous: row({ id: vid(), date: '2026-11-30', totalG: 400_000, activeMs: 68 * 60_000 }),
  ready: null,
  sets: SETS,
  exercises: [press, pushUps],
  heart: FULL,
  ...over,
});
const RUN = row({
  kind: 'running',
  title: 'Running',
  startedAt: T('07:10'),
  endedAt: T('07:42'),
  activeMs: 32 * 60_000,
  sets: 0,
  totalG: 0,
  prs: 0,
});
const run = (h: WorkoutHeart) =>
  summary({ workout: RUN, previous: null, sets: [], exercises: [], heart: h });

const show = (data: LocalSummary | null, over: Partial<UseWorkoutSummary> = {}) => {
  read = { ...read, data, ...over };
  return render(<SummaryView id={ID} initialDate={DAY} timeZone="Europe/London" />);
};
const heartCard = () => screen.getByRole('region', { name: 'Heart rate' });
const chosen = () => screen.getByTestId('chosen-set').textContent;
const click = (el: Element) => act(async () => void fireEvent.click(el));
/** Opens the menu (by keyboard, as Radix listens for it) and picks an item. */
async function pick(item: string) {
  fireEvent.keyDown(screen.getAllByRole('button', { name: 'More' })[0], { key: 'Enter' });
  await click(await screen.findByRole('menuitem', { name: item }));
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.hasPointerCapture ??= () => false;
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(T('19:00')));
  window.history.replaceState(null, '', `/activity/${ID}`);
  went.length = 0;
  units = 'kg';
  splitDays = [];
  toast.mockClear();
  read = {
    data: null,
    status: 'ready',
    refresh: vi.fn(async () => undefined),
    refreshing: false,
    retry: vi.fn(),
  };
  workout = {
    running: null,
    title: null,
    lastSetAt: null,
    endAt: null,
    keptAt: null,
    refused: null,
    status: 'ready',
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    finish: vi.fn(),
    undoFinish: vi.fn(),
    setTimes: vi.fn(async () => true),
    rename: vi.fn(async () => true),
    sharesDay: () => false,
    remove: vi.fn(async () => undefined),
    keepGoing: vi.fn(),
    dismissRefused: vi.fn(),
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('3d with heart rate', () => {
  it('shows how it went, the totals, the numbers and the lifts next to last time', () => {
    show(summary());
    expect(screen.getAllByText('Stronger than your last Push').length).toBe(2);
    expect(screen.getAllByText('Sun 13 Dec · 17:31 to 18:35').length).toBe(2);
    expect(screen.getByTestId('totals').textContent).toBe('1:04 hours3 sets440 kg in total1 PR');
    expect(heartCard().textContent).toContain('104bpmaverage130bpmhighest30bpmfell a minute');
    const [first, second] = within(screen.getByRole('region', { name: 'Lifts' })).getAllByRole(
      'listitem',
    );
    expect(first.textContent).toContain('25 reps');
    expect(first.textContent).toContain('1 set · first log');
    expect(second.textContent).toContain('20 × 6');
    expect(second.textContent).toContain('2 sets · last 17.5 × 8, Mon 30 Nov');
    expect(second.textContent).toContain('Up to 130 bpm, fell 30 in a minute');
    expect(screen.getByText('13 m 30 average rest')).toBeTruthy();
  });

  it('starts on the PR set; buttons and arrow keys choose another, said politely', async () => {
    show(summary());
    expect(chosen()).toBe('Incline dumbbell press, 20 × 6 · PR 130 bpm, fell 30 in a minute');
    expect(screen.getByTestId('chosen-set').getAttribute('aria-live')).toBe('polite');
    await click(screen.getByRole('button', { name: 'Next set' }));
    expect(chosen()).toBe('Incline dumbbell press, 20 × 5 130 bpm, fell 30 in a minute');
    const next = screen.getByRole('button', { name: 'Next set' });
    expect(next.getAttribute('aria-disabled')).toBe('true');
    await click(next);
    const chart = screen.getByRole('group', { name: /^Heart rate over the session/ });
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(chosen()).toContain('Push-ups, 25 reps');
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(chosen()).toContain('20 × 6 · PR');
    expect(chart.getAttribute('aria-label')).toContain('average 104, highest 130, with 3 sets');
  });

  it('says plainly that a heart rate did not fall, or was not read', () => {
    const at = (Date.parse(T('17:45')) - Date.parse(T('17:31'))) / 15_000;
    const { unmount } = show(summary({ heart: { ...FULL, series: series({ [at + 4]: 140 }) } }));
    expect(chosen()).toContain('130 bpm, did not fall in the minute after');
    expect(heartCard().textContent).not.toContain('-');
    unmount();
    const gap = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [at - 4 + i, null]));
    show(summary({ heart: { ...FULL, series: series(gap) } }));
    expect(chosen()).toContain('No heart rate around this set');
  });
});

describe('3d next to last time', () => {
  it('says what to try next, from the best ever', () => {
    show(summary({ bests: { [press.id]: { 8: 22_500, 6: 20_000 }, [pushUps.id]: { 25: 0 } } }));
    const lifts = screen.getByRole('region', { name: 'Lifts' });
    expect(
      within(lifts)
        .getAllByText(/^next, try/)
        .map((e) => e.textContent),
    ).toEqual(['next, try 26 reps', 'next, try 22.5 × 9']);
  });

  it('counts sets per muscle, with last time’s', () => {
    show(
      summary({
        workout: row({ muscles: { chest: 2, arms: 5, none: 1 } }),
        previous: row({ id: vid(), date: '2026-11-30', muscles: { chest: 3 } }),
      }),
    );
    const card = screen.getByRole('region', { name: 'Sets per muscle' });
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((e) => e.textContent),
    ).toEqual(['Arms5sets', 'Chest2sets last 3', 'Other1set']);
  });

  it('a first session: new lifts, and nothing in red', () => {
    const sets = SETS.map((s) => ({ ...s, firstLog: true, prKind: 'e1rm' as const }));
    const { container } = show(summary({ workout: row({ prs: 0 }), previous: null, sets }));
    expect(screen.getByTestId('totals').textContent).toBe(
      '1:04 hours3 sets440 kg in total2 new lifts',
    );
    expect(screen.queryByText('PR')).toBeNull();
    expect(container.querySelector('.fill-pr-fill, .bg-pr-fill, .text-pr')).toBeNull();
  });

  it('names steady cardio after the sets, on the chart and under it', () => {
    const line = [...Array<number>(125).fill(110), ...Array<number>(60).fill(146)];
    show(summary({ heart: { ...FULL, series: [...line, ...Array<number>(71).fill(95)] } }));
    expect(screen.getByTestId('heart-parts').textContent).toBe(
      'Sets27 min · 110 bpm averageSteady cardio15 min · 146 bpm',
    );
    expect(heartCard().querySelectorAll('[data-part]')).toHaveLength(2);
    expect(screen.getByRole('group', { name: /then 15 minutes of steady cardio/ })).toBeTruthy();
    expect(screen.getAllByText('15 minutes of steady cardio')).toHaveLength(2);
    cleanup();
    show(summary());
    expect(screen.queryByTestId('heart-parts')).toBeNull();
    expect(heartCard().querySelector('[data-part]')).toBeNull();
  });
});

describe('3d Rename', () => {
  const day = (name: string, lastTrained: string | null = null) => ({
    id: name,
    name,
    isRest: false,
    lastTrained,
  });
  const open = async (data = summary()) => {
    splitDays = [day('Push', DAY), day('Pull'), day('Legs')];
    show(data);
    await pick('Rename');
    return screen.findByRole('dialog', { name: 'Rename' });
  };
  const note = () => screen.getByTestId('rename-note').textContent;
  const checked = (sheet: HTMLElement) =>
    within(sheet)
      .getAllByRole('radio')
      .filter((r) => r.getAttribute('aria-checked') === 'true')
      .map((r) => r.textContent);

  it('offers the split and Full body, says what each does, and saves', async () => {
    const sheet = await open();
    expect(sheet.textContent).toContain('Push, Sunday 13 December');
    expect(checked(sheet)).toEqual(['Push']);
    expect(note()).toBe('From your split. Pull is next.');
    await click(within(sheet).getByRole('radio', { name: 'Full body' }));
    expect(note()).toContain('Push stays next in your split.');
    await click(within(sheet).getByRole('radio', { name: 'Full body' })); // again: still chosen
    expect(checked(sheet)).toEqual(['Full body']);
    await click(within(sheet).getByRole('button', { name: 'Save name' }));
    expect(workout.rename).toHaveBeenCalledExactlyOnceWith(ID, 'Full body', null);
    expect(toast).toHaveBeenCalledWith('Renamed to Full body. Push is next');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('your own words win over the chips, and clearing them brings the chip back', async () => {
    const sheet = await open();
    const field = within(sheet).getByLabelText('Or your own name') as HTMLInputElement;
    expect(field.maxLength).toBe(40);
    fireEvent.change(field, { target: { value: '  Back  and arms ' } });
    expect(checked(sheet)).toEqual([]);
    expect(note()).toContain('your other Back and arms sessions');
    fireEvent.change(field, { target: { value: '' } });
    expect(checked(sheet)).toEqual(['Push']);
    fireEvent.change(field, { target: { value: 'pull' } });
    await click(within(sheet).getByRole('button', { name: 'Save name' }));
    expect(workout.rename).toHaveBeenCalledWith(ID, 'Pull', 'Pull');
  });

  it('another kind has only the field; the same name just closes; a failure is said', async () => {
    const walk = row({ ...RUN, kind: 'walking', title: 'Treadmill', name: 'Treadmill' });
    let sheet = await open(summary({ workout: walk, sets: [], exercises: [] }));
    expect(within(sheet).queryByRole('radio')).toBeNull();
    expect((within(sheet).getByLabelText('Name') as HTMLInputElement).value).toBe('Treadmill');
    await click(within(sheet).getByRole('button', { name: 'Save name' }));
    expect(workout.rename).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    workout = { ...workout, rename: vi.fn(async () => false) };
    await pick('Rename');
    sheet = await screen.findByRole('dialog', { name: 'Rename' });
    fireEvent.change(within(sheet).getByLabelText('Name'), { target: { value: '' } });
    await click(within(sheet).getByRole('button', { name: 'Save name' }));
    expect(workout.rename).toHaveBeenCalledWith(ID, null, undefined);
    expect(sheet.textContent).toContain("Couldn't save this name. Try again.");
  });
});

describe('3d other heart states', () => {
  it('sparse: average and highest only, and why', () => {
    show(summary({ heart: heart('sparse', { avg: 110, max: 141 }) }));
    expect(heartCard().textContent).toContain('110bpmaverage141bpmhighest');
    expect(heartCard().textContent).toContain('too few readings to place them on your sets');
    expect(heartCard().querySelector('svg[data-chart]')).toBeNull();
    expect(screen.queryByText(/Up to/)).toBeNull();
  });

  it('waiting: Check now asks, and says when nothing came', async () => {
    show(summary({ heart: heart('waiting') }));
    await click(screen.getByRole('button', { name: 'Check now' }));
    expect(read.refresh).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Nothing new yet/)).toBeTruthy();
  });

  it('waiting, then it arrives: the numbers take its place', () => {
    const view = show(summary({ heart: heart('waiting') }));
    read = { ...read, data: summary() };
    view.rerender(<SummaryView id={ID} initialDate={DAY} timeZone="Europe/London" />);
    expect(screen.queryByText(/Arrives after/)).toBeNull();
    expect(heartCard().querySelector('.animate-fade-in svg[data-chart]')).toBeTruthy();
  });

  it.each([
    ['missing', 'No heart rate for this time', null],
    ['expired', 'Fitbit needs reconnecting', 'Reconnect Fitbit'],
    ['none', 'See your heart rate on each set', 'Connect Fitbit'],
    ['denied', "Heart rate isn't allowed yet", 'Allow on Google'],
  ] as const)('%s', (state, title, link) => {
    show(summary({ heart: heart(state) }));
    expect(screen.getByText(title)).toBeTruthy();
    const links = within(heartCard()).queryAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual(
      link ? [[link, '/api/google/connect']] : [],
    );
  });

  it('offline: saved data, and nothing that needs the network', () => {
    show(summary({ heart: heart('waiting') }), { status: 'offline' });
    expect(screen.getAllByText(/showing saved data/)).toHaveLength(2);
    expect((screen.getByRole('button', { name: 'Check now' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    cleanup();
    show(summary({ heart: heart('none') }), { status: 'offline' });
    expect(within(heartCard()).queryByRole('link')).toBeNull();
  });
});

describe('3d other activities', () => {
  it('a run: length, active calories, no totals and no lifts', () => {
    show(run(heart('full', { avg: 142, max: 160, caloriesKcal: 1384, series: series() })));
    expect(screen.getAllByText('Your first timed run').length).toBe(2);
    expect(heartCard().textContent).toContain('1,384kcalactive calories');
    expect(screen.queryByTestId('totals')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Lifts' })).toBeNull();
    expect(screen.queryByTestId('chosen-set')).toBeNull();
    expect(screen.getByRole('img', { name: /^Heart rate during the activity/ })).toBeTruthy();
  });

  it('without calories the card has two numbers', () => {
    show(run(heart('full', { avg: 142, max: 160, series: series() })));
    expect(heartCard().querySelectorAll('.text-act')).toHaveLength(2);
    expect(heartCard().textContent).not.toMatch(/calories|kcal|null/);
  });
});

describe('3d loading, errors and addresses', () => {
  it('loading, error with Try again, stale with Retry', async () => {
    const view = show(null, { status: 'loading' });
    expect(screen.getByRole('status', { name: 'Loading summary' })).toBeTruthy();
    view.unmount();
    show(null, { status: 'error' });
    await click(screen.getByRole('button', { name: 'Try again' }));
    expect(read.retry).toHaveBeenCalledOnce();
    cleanup();
    show(summary(), { status: 'error' });
    expect(screen.getByText("Couldn't refresh this activity")).toBeTruthy();
  });

  it('not found is 9a', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => show(null, { status: 'not_found' })).toThrow('NEXT_NOT_FOUND');
    vi.restoreAllMocks();
  });

  it('one that runs (Undo) goes back to training', async () => {
    workout = { ...workout, running: { ...row(), endedAt: null } };
    show(summary());
    await waitFor(() => expect(window.location.pathname).toBe('/activity/now'));
  });

  it('shows lb for a profile in lb', () => {
    units = 'lb';
    show(summary());
    expect(screen.getByTestId('totals').textContent).toContain('970 lb in total');
  });
});

describe('3d menu', () => {
  it('Edit times: an error, then saved in the profile’s time zone', async () => {
    show(summary());
    await pick('Edit times');
    const sheet = await screen.findByRole('dialog', { name: 'Edit times' });
    expect(sheet.textContent).toContain('Sunday 13 December');
    const end = within(sheet).getByLabelText('Finished') as HTMLInputElement;
    expect((within(sheet).getByLabelText('Started') as HTMLInputElement).value).toBe('17:31');
    expect(end.value).toBe('18:35');
    fireEvent.change(end, { target: { value: '17:12' } });
    await click(within(sheet).getByRole('button', { name: 'Save times' }));
    expect(within(sheet).getByRole('alert').textContent).toBe(
      'The finish has to be after the start.',
    );
    expect(end.getAttribute('aria-invalid')).toBe('true');
    expect(workout.setTimes).not.toHaveBeenCalled();

    fireEvent.change(end, { target: { value: '18:20' } });
    expect(within(sheet).queryByRole('alert')).toBeNull();
    await click(within(sheet).getByRole('button', { name: 'Save times' }));
    expect(workout.setTimes).toHaveBeenCalledWith(ID, T('17:31'), T('18:20'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Edit times stays open when nothing could be changed, and names both days over midnight', async () => {
    workout.setTimes = vi.fn(async () => false);
    vi.setSystemTime(new Date('2026-12-14T09:00:00Z'));
    show(summary({ workout: row({ startedAt: T('23:30'), endedAt: '2026-12-14T00:20:00.000Z' }) }));
    await pick('Edit times');
    const sheet = await screen.findByRole('dialog', { name: 'Edit times' });
    expect(sheet.textContent).toContain('Sunday 13 December to Monday 14 December');
    fireEvent.change(within(sheet).getByLabelText('Finished'), { target: { value: '00:45' } });
    await click(within(sheet).getByRole('button', { name: 'Save times' }));
    expect(workout.setTimes).toHaveBeenCalledWith(ID, T('23:30'), '2026-12-14T00:45:00.000Z');
    expect(within(sheet).getByRole('alert').textContent).toContain("Couldn't save these times");
  });

  it('Delete asks, keeps the sets, and leaves without a 404 in between', async () => {
    const view = show(summary());
    await pick('Delete activity');
    const sheet = await screen.findByRole('dialog', { name: 'Delete this activity?' });
    expect(sheet.textContent).toContain(
      'Its time and heart rate go. Your 3 sets stay in your log.',
    );
    await click(within(sheet).getByRole('button', { name: 'Delete activity' }));
    expect(workout.remove).toHaveBeenCalledWith(ID);
    await waitFor(() => expect(went).toEqual(['/activity']));
    read = { ...read, data: null, status: 'not_found' };
    view.rerender(<SummaryView id={ID} initialDate={DAY} timeZone="Europe/London" />);
    expect(screen.getAllByText('Stronger than your last Push').length).toBe(2);
  });
});
