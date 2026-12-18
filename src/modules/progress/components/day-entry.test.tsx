// @vitest-environment jsdom
// 2c Day entry sheet: the 1b log sheet in mode 'day' (spec m2 Q3, LogSheet contract).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseToday } from '@/modules/offline/use-today';
import type { SetDto, TodayBootstrap } from '@/modules/today/types';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));
vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => false }));
const toast = vi.fn();
vi.mock('@/components/ui/sonner', () => ({
  toast: (...a: unknown[]) => toast(...a),
  Toaster: () => null,
}));

const dates: string[] = [];
let today: UseToday;
vi.mock('@/modules/offline/use-today', () => ({
  useToday: (date: string) => {
    dates.push(date);
    return today;
  },
}));

const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { LogSheet } from '@/modules/lifts/components/log-sheet';

const TODAY = '2026-12-13';
const DAY = '2026-12-07';

beforeAll(() => {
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
afterEach(() => cleanup());

const set = (id: string, kg: number, reps: number, pr = false): SetDto => ({
  id,
  exerciseId: 'ex',
  date: DAY,
  weightG: kg * 1000,
  reps,
  prKind: pr ? 'e1rm' : null,
  firstLog: false,
  loggedAt: `${DAY}T10:00:00.000Z`,
});

beforeEach(() => {
  dates.length = 0;
  toast.mockReset();
  haptic.mockReset();
  today = {
    fetchedAt: null,
    data: {
      date: DAY,
      profile: { units: 'kg', timeZone: 'Europe/London', daysPerWeek: 3 },
      exercises: [
        {
          id: 'ex',
          name: 'Bench press',
          kind: 'weights',
          perDumbbell: false,
          muscle: 'chest',
          catalogKey: null,
          lastSession: null,
          bestByReps: {},
          bestE1rmG: null,
          archived: false,
        },
      ],
      todaySets: [set('a', 57.5, 5), set('b', 62.5, 5, true)],
    } as unknown as TodayBootstrap,
    status: 'ready',
    pending: 0,
    pendingIds: new Set(),
    failedIds: new Set(),
    signedOut: false,
    logSet: vi.fn(() => ({ id: 'n', preview: { prKind: null } })) as unknown as UseToday['logSet'],
    deleteSet: vi.fn(),
    undoDelete: vi.fn(),
    chooseDay: vi.fn(),
    tickHabit: vi.fn(),
    retry: vi.fn(),
  };
});

function sheet(props: Partial<React.ComponentProps<typeof LogSheet>> = {}) {
  const onOpenChange = vi.fn();
  render(
    <LogSheet
      open
      onOpenChange={onOpenChange}
      target={{ exerciseId: 'ex' }}
      today={TODAY}
      mode="day"
      date={DAY}
      {...props}
    />,
  );
  return { onOpenChange };
}

describe('LogSheet mode "day" (2c)', () => {
  it('is locked to the day: the title says it and there is no date chip', () => {
    sheet();
    expect(screen.getByRole('dialog', { name: 'Bench press · Mon 7 Dec' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bench press · Mon 7 Dec' })).toBeTruthy();
    expect(screen.queryByLabelText(/^Date:/)).toBeNull();
    expect(dates.every((d) => d === DAY)).toBe(true);
    expect(screen.getByText('Sets on Mon 7 Dec')).toBeTruthy();
  });

  it('edits a set of that day and saves it on that day', () => {
    sheet();
    fireEvent.click(screen.getByRole('button', { name: '57.5 × 5' }));
    expect(screen.getByText('Editing 57.5 × 5')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Reps' }), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }));
    expect(today.logSet).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a', date: DAY, weightG: 57_500, reps: 6 }),
    );
  });

  it('adds a set on that day', () => {
    sheet();
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }));
    expect(today.logSet).toHaveBeenCalledWith(
      expect.objectContaining({ exerciseId: 'ex', date: DAY }),
    );
  });

  it('deletes with Undo', () => {
    sheet();
    fireEvent.click(screen.getByRole('button', { name: '62.5 × 5, PR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(today.deleteSet).toHaveBeenCalledWith('b');
    expect(toast).toHaveBeenCalledWith(
      'Set deleted · 62.5 × 5',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }),
    );
  });

  it('haptics: success on a saved set, pr when the preview beats a record, warning on delete', () => {
    sheet();
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }));
    expect(haptic).toHaveBeenLastCalledWith('success');
    (today.logSet as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      id: 'n',
      preview: { prKind: 'e1rm', firstLog: false },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }));
    expect(haptic).toHaveBeenLastCalledWith('pr');
    // The first day's PR moves with each heavier set: it buzzes as a plain save.
    (today.logSet as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      id: 'f',
      preview: { prKind: 'e1rm', firstLog: true },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }));
    expect(haptic).toHaveBeenLastCalledWith('success');
    expect(haptic).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: '62.5 × 5, PR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(haptic).toHaveBeenLastCalledWith('warning');
  });

  it('haptics: a tick for the + and - buttons, none for typing or an invalid set', () => {
    sheet();
    fireEvent.click(screen.getByRole('button', { name: 'More reps' }));
    expect(haptic).toHaveBeenCalledWith('tick');
    haptic.mockClear();
    fireEvent.change(screen.getByRole('textbox', { name: 'Reps' }), { target: { value: '9' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Weight/ }), { target: { value: '0' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Reps' }), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }));
    expect(haptic).not.toHaveBeenCalled();
  });

  it('Done closes', () => {
    const { onOpenChange } = sheet();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('mode "today" (1b) keeps the date chip and starts on today', () => {
    sheet({ mode: 'today', date: undefined });
    expect(screen.getByRole('dialog', { name: 'Bench press' })).toBeTruthy();
    expect(screen.getByLabelText(/^Date:/)).toBeTruthy();
    expect(dates.at(-1)).toBe(TODAY);
  });
});
