// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster, toast } from '@/components/ui/sonner';
import { clearOfflineData } from '@/modules/offline/clear';
import { exercise, setDto, vid } from '@/modules/offline/fixtures.test-util';
import { OfflineProvider } from '@/modules/offline/provider';
import { getEngine, takeEngines } from '@/modules/offline/registry';
import { FakeServer } from '@/modules/offline/workouts.test-util';
import type { WorkoutDto } from '../types';

vi.mock('next/navigation', () => import('./running-nav.test-util'));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// Counted: a tick of the clock must not render the lifts again.
let rowRenders = 0;
vi.mock('@/modules/today/components/exercise-row', async (original) => {
  const real = await original<typeof import('@/modules/today/components/exercise-row')>();
  return {
    ExerciseRow: (p: React.ComponentProps<typeof real.ExerciseRow>) => {
      rowRenders += 1;
      return <real.ExerciseRow {...p} />;
    },
  };
});

import { server as nextServer, went } from './running-nav.test-util';
import { WorkoutScreen } from './running-screen';

const DAY = '2026-12-14';
const T = (time: string, day = DAY) => `${day}T${time}.000Z`;
const press = exercise({ name: 'Incline dumbbell press', perDumbbell: true });
const bench = exercise({ name: 'Bench press' });
const push = {
  id: vid(),
  name: 'Push',
  isRest: false,
  position: 0,
  exerciseIds: [press.id, bench.id],
  lastTrained: null,
};

let server: FakeServer;
let userId: string;

/** The time jumps (a locked phone, a long background), then the page is in front again. */
function at(time: string, day = DAY) {
  act(() => {
    vi.setSystemTime(new Date(T(time, day)));
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
function setOnLine(value: boolean) {
  server.down = !value;
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
  act(() => void window.dispatchEvent(new Event(value ? 'online' : 'offline')));
}
const running = (over: Partial<WorkoutDto> = {}): WorkoutDto => {
  const w: WorkoutDto = {
    id: vid(),
    kind: 'weights',
    date: DAY,
    startedAt: T('18:00:00'),
    endedAt: null,
    pauses: [],
    ...over,
  };
  server.workouts.set(w.id, w);
  return w;
};
const logged = (time: string, over: object = {}) => {
  const s = setDto({
    exerciseId: press.id,
    weightG: 20_000,
    reps: 6,
    date: DAY,
    loggedAt: T(time),
    ...over,
  });
  server.sets.set(s.id, s);
  return s;
};

const show = () =>
  render(
    <OfflineProvider userId={userId}>
      <WorkoutScreen initialDate={DAY} timeZone="Europe/London" />
      <Toaster />
    </OfflineProvider>,
  );
/** The app closes and opens again: a new engine on the same database. */
async function reload() {
  cleanup();
  await getEngine(userId).flushWrites();
  await Promise.all(takeEngines(userId).map((e) => e.close()));
}
const clock = (name: RegExp) =>
  screen.getAllByRole('timer', { name, hidden: true })[0].dataset.clock;
/** The phone's and the panel's are the same button. */
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0];
const press_ = async (name: string | RegExp) => {
  await act(async () => void fireEvent.click(button(name)));
};
/** Opens More (by keyboard, as Radix listens for it) and picks an item. */
async function pick(item: string) {
  fireEvent.keyDown(button('More'), { key: 'Enter' });
  const row = await screen.findByRole('menuitem', { name: item });
  await act(async () => void fireEvent.click(row));
}
/** Finish, then yes to the question it asks. */
async function finish() {
  await press_('Finish');
  const sheet = await screen.findByRole('dialog', { name: 'Finish this activity?' });
  await act(
    async () =>
      void fireEvent.click(within(sheet).getByRole('button', { name: 'Finish activity' })),
  );
}
const upserts = () => server.sent.flatMap((m) => (m.type === 'workout.upsert' ? [m.workout] : []));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(T('18:38:12')));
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
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.history.replaceState(null, '', '/activity/now');
  nextServer.pathname = '/activity/now';
  went.length = 0;
  rowRenders = 0;
  server = new FakeServer();
  server.boot = {
    exercises: [press, bench],
    splitDays: [push],
    nextUp: { dayId: push.id, isRest: false, trainAnyway: null },
  };
  userId = vid();
  vi.stubGlobal('fetch', server.fetch);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
});
afterEach(async () => {
  toast.dismiss();
  cleanup();
  await clearOfflineData(undefined, { force: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('3c the clocks', () => {
  it('before the first set: the time so far, and Log first set', async () => {
    running();
    show();
    expect(screen.getByRole('status', { name: 'Loading your activity' })).toBeTruthy();
    expect(screen.queryByText('Nothing is running')).toBeNull();
    await screen.findAllByText('Your rest clock starts with the first set');
    expect(clock(/^Time/)).toBe('38:12');
    expect(screen.getAllByRole('heading', { level: 1, name: 'Push' })).toHaveLength(2);
    expect(button('Log first set')).toBeTruthy();
    expect(screen.getAllByText('sets')[0].textContent).toBe('0sets');
  });

  it('between sets: the time since the last set, what it was, and the facts', async () => {
    running();
    logged('18:10:00', { weightG: 17_500, reps: 8 });
    logged('18:36:48');
    show();
    await screen.findAllByText(/Incline dumbbell press 20 × 6/);
    expect(clock(/^Since your last set/)).toBe('1:24');
    expect(clock(/^Time/)).toBe('38:12');
    // both dumbbells: 2 × (17.5 × 8 + 20 × 6)
    expect(screen.getAllByText('520').length).toBeGreaterThan(0);
    expect(button('Log next set')).toBeTruthy();
  });

  it('is right at once after a long background, and after the page is mounted again', async () => {
    running();
    logged('18:36:48');
    show();
    await screen.findAllByText(/since your last set/);
    at('19:04:12');
    expect(clock(/^Time/)).toBe('1:04:12');
    expect(clock(/^Since/)).toBe('27:24');
    await reload();
    vi.setSystemTime(new Date(T('19:10:00')));
    show();
    await screen.findAllByText(/since your last set/);
    expect(clock(/^Time/)).toBe('1:10:00');
    expect(clock(/^Since/)).toBe('33:12');
  });

  it('ticks by itself and renders only the clock', async () => {
    running();
    show();
    await screen.findAllByText('Your rest clock starts with the first set');
    await waitFor(() => expect(getEngine(userId).view(DAY).status).toBe('ready'));
    // The reads behind the page (list, sync) may still draw the rows once: count after they rest.
    let before = -1;
    while (before !== rowRenders) {
      before = rowRenders;
      await act(() => new Promise((r) => setTimeout(r, 250)));
    }
    vi.setSystemTime(new Date(T('18:38:15')));
    await waitFor(() => expect(clock(/^Time/)).toBe('38:15'));
    expect(rowRenders).toBe(before);
  });

  it('pauses and resumes: the clock waits meanwhile', async () => {
    running({ kind: 'running' });
    show();
    await screen.findAllByText('started 18:00');
    await press_('Pause');
    await screen.findAllByText('Paused');
    at('18:50:00');
    expect(clock(/^Time/)).toBe('38:12');
    await press_('Resume');
    await screen.findAllByRole('button', { name: 'Pause' });
    at('18:51:00');
    expect(clock(/^Time/)).toBe('39:12');
    await waitFor(() =>
      expect(upserts().at(-1)?.pauses).toEqual([{ from: T('18:38:12'), to: T('18:50:00') }]),
    );
  });

  it('a run has no lifts, no Log and Finish is the yellow one', async () => {
    running({ kind: 'running' });
    show();
    await screen.findAllByText('started 18:00');
    expect(screen.queryByRole('button', { name: /^Log/ })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Lifts' })).toBeNull();
    expect(button('Finish').dataset.variant).toBe('primary');
    expect(screen.getByText('Running is being timed')).toBeTruthy();
  });
});

describe('3c logging', () => {
  it('Log next set opens the log sheet for the last lift; a row opens its own', async () => {
    running();
    logged('18:36:48', { exerciseId: bench.id, weightG: 60_000, reps: 5 });
    show();
    await screen.findAllByText(/Bench press 60 × 5/);
    await press_('Log next set');
    const sheet = await screen.findByRole('dialog', { name: 'Bench press' });
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' })),
    );
    expect(clock(/^Since/)).toBe('0:00');
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Close' })),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const row = within(screen.getByRole('list', { name: 'Lifts' })).getAllByRole('button')[0];
    await act(async () => void fireEvent.click(row));
    await screen.findByRole('dialog', { name: 'Incline dumbbell press' });
  });

  it('a day with no lifts says so, and Log first set offers every exercise', async () => {
    server.boot = { exercises: [press] };
    running();
    show();
    await screen.findByText('No lifts planned for today');
    await press_('Log first set');
    await screen.findByRole('dialog', { name: 'Log an exercise' });
  });
});

describe('3c nothing running', () => {
  it('says so, with the way to start', async () => {
    show();
    await screen.findByText('Nothing is running');
    expect(screen.getByRole('link', { name: 'Go to Activity' }).getAttribute('href')).toBe(
      '/activity',
    );
  });

  it('with no network and nothing saved, says it could not load', async () => {
    setOnLine(false);
    show();
    await screen.findByText("Couldn't load your activity", undefined, { timeout: 3000 });
    expect(screen.queryByText('Nothing is running')).toBeNull();
  });
});

describe('Finish and Undo', () => {
  it('asks first: Keep going changes nothing, and it ends at the yes, not at the first tap', async () => {
    const w = running();
    logged('18:30:00');
    logged('18:36:48');
    show();
    await screen.findAllByText(/since your last set/);
    await press_('Finish');
    const sheet = await screen.findByRole('dialog', { name: 'Finish this activity?' });
    expect(sheet.textContent).toContain('38:12');
    expect(sheet.textContent).toContain('2 sets');
    expect(server.sent).toEqual([]);
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Keep going' })),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.workouts.get(w.id)?.endedAt).toBeNull();

    await press_('Finish');
    const again = await screen.findByRole('dialog', { name: 'Finish this activity?' });
    at('18:50:00');
    expect(again.textContent).toContain('50:00');
    await act(
      async () =>
        void fireEvent.click(within(again).getByRole('button', { name: 'Finish activity' })),
    );
    await waitFor(() => expect(server.workouts.get(w.id)?.endedAt).toBe(T('18:50:00')));
  });

  it('a run is asked about by its time alone, and one question waits for the other', async () => {
    running({ kind: 'running' });
    show();
    await screen.findAllByText('started 18:00');
    await press_('Finish');
    const sheet = await screen.findByRole('dialog', { name: 'Finish this activity?' });
    expect(sheet.textContent).not.toContain('set');
    at('22:20:00');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('shows the summary in place, never an empty screen between, and Undo goes back', async () => {
    server.boot = { ...server.boot, chosenDayId: push.id }; // its first set recorded the day
    const w = running();
    logged('18:36:48');
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(document.body.textContent ?? ''));
    show();
    await screen.findAllByText(/since your last set/);
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    await finish();
    await screen.findAllByText('Your first timed Push', undefined, { timeout: 5_000 });
    watch.disconnect();
    expect(seen.join()).not.toContain('Nothing is running');
    expect(window.location.pathname).toBe(`/activity/${w.id}`);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(went).toEqual([]); // the server was not asked for a page
    expect(await screen.findByText('Push finished')).toBeTruthy();
    await waitFor(() => expect(server.workouts.get(w.id)?.endedAt).toBe(T('18:38:12')));

    await press_('Undo');
    await waitFor(() => expect(window.location.pathname).toBe('/activity/now'));
    await screen.findAllByText(/since your last set/);
    at('18:40:12');
    expect(clock(/^Time/)).toBe('40:12');
    await waitFor(() => expect(server.running()?.id).toBe(w.id));
  });

  it('works with no network: started, finished and read without the server', async () => {
    show();
    await screen.findByText('Nothing is running');
    setOnLine(false);
    await act(() =>
      getEngine(userId)
        .workouts.start('weights')
        .then(() => undefined),
    );
    await screen.findAllByText('Your rest clock starts with the first set');
    expect(screen.getAllByText(/Offline/).length).toBe(2);
    at('19:10:12');
    await finish();
    await screen.findAllByText(/32 minutes of weight training/);
    expect(server.workouts.size).toBe(0);
    const { pathname } = window.location;

    // A cold start at that address, still offline: the shared page reads the id from it.
    await reload();
    nextServer.pathname = '/activity/summary';
    show();
    await screen.findAllByText(/32 minutes of weight training/);
    expect(window.location.pathname).toBe(pathname);
    expect(screen.getAllByText('Arrives after your Fitbit syncs')).toHaveLength(1);
    expect((button('Check now') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Delete on 3c', () => {
  it('asks first, says the sets stay, then leaves for Activity', async () => {
    const w = running();
    logged('18:30:00');
    logged('18:36:48');
    show();
    await screen.findAllByText(/since your last set/);
    await pick('Delete activity');
    let sheet = await screen.findByRole('dialog', { name: 'Delete this activity?' });
    expect(sheet.textContent).toContain('The time goes. The 2 sets you logged stay in your log.');
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Keep going' })),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.workouts.has(w.id)).toBe(true);

    await pick('Delete activity');
    sheet = await screen.findByRole('dialog', { name: 'Delete this activity?' });
    await act(
      async () =>
        void fireEvent.click(within(sheet).getByRole('button', { name: 'Delete activity' })),
    );
    await waitFor(() => expect(went).toEqual(['/activity']));
    expect(screen.queryByText('Nothing is running')).toBeNull();
    await waitFor(() => expect(server.workouts.has(w.id)).toBe(false));
    expect(server.sets.size).toBe(2);
  });
});

describe('Rename on 3c', () => {
  it('names the running one at once, keeps the clock, and the finish says the new name', async () => {
    const w = running();
    logged('18:30:00');
    show();
    await screen.findAllByText(/since your last set/);
    await pick('Rename');
    const sheet = await screen.findByRole('dialog', { name: 'Rename' });
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('radio', { name: 'Full body' })),
    );
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Save name' })),
    );
    await screen.findAllByRole('heading', { name: 'Full body' });
    await waitFor(() =>
      expect(server.workouts.get(w.id)).toMatchObject({ name: 'Full body', endedAt: null }),
    );
    expect(screen.getAllByText(/since your last set/).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await finish();
    await screen.findByText('Full body finished');
  });
});

describe('Still going?', () => {
  it('after 4 hours offers the last set as the end', async () => {
    const w = running();
    logged('18:20:00');
    show();
    await screen.findAllByText(/since your last set/);
    expect(screen.queryByRole('dialog')).toBeNull();
    at('22:20:00');
    const sheet = await screen.findByRole('dialog', { name: 'Still going?' });
    expect(sheet.textContent).toContain('Push has run for 4 hours. Your last set was at 18:20.');
    await act(
      async () =>
        void fireEvent.click(within(sheet).getByRole('button', { name: 'End it at 18:20' })),
    );
    await waitFor(() => expect(server.workouts.get(w.id)?.endedAt).toBe(T('18:20:00')));
    expect(window.location.pathname).toBe(`/activity/${w.id}`);
  });

  it('offers only an end it can have: a set over 24 hours in is not one', async () => {
    const w = running();
    logged('18:20:00');
    show();
    await screen.findAllByText(/since your last set/);
    at('18:30:00', '2026-12-16');
    act(() => {
      getEngine(userId).logSet({
        exerciseId: press.id,
        weightG: 20_000,
        reps: 6,
        date: '2026-12-16',
      });
    });
    at('22:30:00', '2026-12-16');
    const sheet = await screen.findByRole('dialog', { name: 'Still going?' });
    expect(sheet.textContent).toContain('Your last set was at 18:20 on Monday.');
    await act(
      async () =>
        void fireEvent.click(
          within(sheet).getByRole('button', { name: 'End it at 18:20 on Monday' }),
        ),
    );
    await waitFor(() => expect(server.workouts.get(w.id)?.endedAt).toBe(T('18:20:00')));
  });

  it('Keep going asks again only 4 hours later', async () => {
    running({ kind: 'cycling' });
    show();
    await screen.findAllByText('started 18:00');
    at('22:00:00');
    const sheet = await screen.findByRole('dialog', { name: 'Still going?' });
    expect(sheet.textContent).toContain('Cycling has run for 4 hours.');
    expect(within(sheet).getByRole('button', { name: 'End it now' })).toBeTruthy();
    await act(
      async () => void fireEvent.click(within(sheet).getByRole('button', { name: 'Keep going' })),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    at('23:30:00');
    expect(screen.queryByRole('dialog')).toBeNull();
    at('02:00:00', '2026-12-15');
    await screen.findByRole('dialog', { name: 'Still going?' });
  });
});

describe('after midnight', () => {
  it('still lists the lifts of the day it started, with the new day’s sets', async () => {
    running({ startedAt: T('23:30:00') });
    vi.setSystemTime(new Date(T('23:50:00')));
    show();
    await screen.findAllByText('Your rest clock starts with the first set');
    at('00:10:00', '2026-12-15');
    act(() => {
      getEngine(userId).logSet({
        exerciseId: press.id,
        weightG: 20_000,
        reps: 6,
        date: '2026-12-15',
      });
    });
    expect(clock(/^Time/)).toBe('40:00');
    await screen.findAllByText(/Incline dumbbell press 20 × 6/);
    const list = screen.getByRole('list', { name: 'Lifts' });
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    expect(list.textContent).toContain('1 set today');
    expect(screen.getAllByRole('heading', { level: 1, name: 'Push' })).toHaveLength(2);
  });
});

describe('the shared summary page', () => {
  const page = () => (
    <OfflineProvider userId={userId}>
      <WorkoutScreen initialDate={DAY} timeZone="Europe/London" />
    </OfflineProvider>
  );

  it('rendered for no activity, becomes the one its address names with no mismatch', async () => {
    const w = running({ endedAt: T('18:32:00'), kind: 'running' });
    nextServer.pathname = '/activity/summary';
    window.history.replaceState(null, '', `/activity/${w.id}`);
    const box = document.createElement('div');
    document.body.append(box);
    const engineless = window;
    vi.stubGlobal('window', undefined); // as on the server: no engine
    const html = renderToString(page());
    vi.stubGlobal('window', engineless);
    expect(html).toContain('Loading summary');
    expect(html).not.toContain(w.id);
    box.innerHTML = html;
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(box, page(), { onRecoverableError: (e) => errors.push(e) });
    });
    await waitFor(() => expect(box.textContent).toContain('32 minutes of running'));
    expect(errors).toEqual([]);
    act(() => root.unmount());
    box.remove();
  });

  it('/activity/now takes over the server page cleanly when the phone already read its copy', async () => {
    window.history.replaceState(null, '', '/activity/now');
    const html = renderToString(page());
    const engine = getEngine(userId);
    const stop = engine.watch(DAY);
    await waitFor(() => expect(engine.cachedDays()).toHaveLength(1));
    const box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = html;
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(box, page(), { onRecoverableError: (e) => errors.push(e) });
    });
    await waitFor(() => expect(box.textContent).toContain('Nothing is running'));
    expect(errors).toEqual([]);
    act(() => root.unmount());
    stop();
    box.remove();
  });

  it('at its own address it is not a page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.history.replaceState(null, '', '/activity/summary');
    class Catch extends React.Component<{ children: React.ReactNode }, { error: string }> {
      state = { error: '' };
      static getDerivedStateFromError = (e: Error) => ({ error: e.message });
      render = () => this.state.error || this.props.children;
    }
    render(<Catch>{page()}</Catch>);
    await screen.findByText('NEXT_NOT_FOUND');
  });
});
