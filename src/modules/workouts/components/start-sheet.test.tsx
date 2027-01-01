// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TodayBootstrap } from '@/modules/today/types';
import { WORKOUT_KINDS } from '../types';

const router = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const start = vi.fn<(kind: string) => Promise<unknown>>();
vi.mock('@/modules/offline/use-workouts', () => ({ useWorkout: () => ({ start }) }));
let boot: Partial<TodayBootstrap> | null;
vi.mock('@/modules/offline/use-today', () => ({ useToday: () => ({ data: boot }) }));
const toastError = vi.fn();
vi.mock('@/components/ui/sonner', () => ({ toast: { error: (m: string) => toastError(m) } }));

import { StartSheet } from './start-sheet';

beforeAll(() => {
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

const split = (dayId: string): Partial<TodayBootstrap> => ({
  profile: { units: 'kg', timeZone: 'UTC', daysPerWeek: 3 },
  splitDays: [
    { id: 'push', name: 'Push', isRest: false },
    { id: 'rest', name: 'Rest', isRest: true },
  ] as TodayBootstrap['splitDays'],
  nextUp: { dayId, isRest: dayId === 'rest', trainAnyway: null },
});

beforeEach(() => {
  boot = split('push');
  start.mockReset();
  start.mockResolvedValue({});
  router.push.mockReset();
  toastError.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const onOpenChange = vi.fn();
const show = () => render(<StartSheet open onOpenChange={onOpenChange} />);
const startButton = () => screen.getByRole('button', { name: /^Start/ });

describe('StartSheet', () => {
  it('seven kinds, weight training chosen, saying the split day', () => {
    show();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual([
      'Weight trainingPush · Day 1 of 2',
      'Running',
      'Walking',
      'Cycling',
      'Swimming',
      'Badminton',
      'Other',
    ]);
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
  });

  it.each([
    ['a rest day', split('rest')],
    ['no split', { ...split('push'), splitDays: [], nextUp: { dayId: null } } as never],
    ['nothing loaded', null],
  ])('%s: any lifts you log', (_, data) => {
    boot = data;
    show();
    expect(screen.getByText('Any lifts you log')).toBeTruthy();
  });

  it.each(WORKOUT_KINDS.map((kind, i) => [kind, i] as const))(
    'starts %s and opens it',
    async (kind, i) => {
      show();
      fireEvent.click(screen.getAllByRole('radio')[i]);
      await act(async () => void fireEvent.click(startButton()));
      expect(start).toHaveBeenCalledExactlyOnceWith(kind);
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(router.push).toHaveBeenCalledWith('/activity/now');
    },
  );

  it('a double tap starts one', async () => {
    let done!: () => void;
    start.mockReturnValue(new Promise<void>((r) => (done = r)));
    show();
    act(() => {
      startButton().click();
      startButton().click();
    });
    await act(async () => done());
    expect(start).toHaveBeenCalledOnce();
    expect(router.push).toHaveBeenCalledOnce();
  });

  it('works offline: the start is saved on the phone, no request is awaited', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    show();
    await act(async () => void fireEvent.click(startButton()));
    expect(start).toHaveBeenCalledWith('weights');
    expect(router.push).toHaveBeenCalledWith('/activity/now');
  });

  it('a start that fails says so and can be tried again', async () => {
    start.mockRejectedValueOnce(new Error('no store'));
    show();
    await act(async () => void fireEvent.click(startButton()));
    expect(toastError).toHaveBeenCalledOnce();
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(startButton()));
    expect(router.push).toHaveBeenCalledOnce();
  });
});
