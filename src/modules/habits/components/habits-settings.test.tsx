// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HabitDto, HabitLists } from '@/modules/progress/types';

const actions = vi.hoisted(() => ({
  createHabit: vi.fn(),
  renameHabit: vi.fn(),
  setHabitArchived: vi.fn(),
  reorderHabits: vi.fn(),
}));
vi.mock('@/modules/habits/actions', () => actions);
vi.mock('@/components/ui/sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));
// The shell pieces are tested elsewhere.
vi.mock('@/modules/split/components/sub-page', () => ({
  SubPage: ({
    children,
    foot,
    lede,
  }: {
    children: React.ReactNode;
    foot?: React.ReactNode;
    lede?: React.ReactNode;
  }) => (
    <div>
      {lede ? <p>{lede}</p> : null}
      {children}
      {foot}
    </div>
  ),
}));
vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));

import { HabitsSettings } from './habits-settings';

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
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

const habit = (name: string, position: number, last7: boolean[]): HabitDto => ({
  id: `00000000-0000-4000-8000-00000000000${position}`,
  name,
  position,
  archived: false,
  last7,
});
const F = false;
const T = true;
const lists = (active: HabitDto[], archived: HabitDto[] = []): HabitLists => ({ active, archived });

describe('HabitsSettings', () => {
  it('lists the active habits with their last 7 days in words', () => {
    render(
      <HabitsSettings
        initial={lists([
          habit('Creatine', 0, [T, T, F, T, T, T, T]),
          habit('Water', 1, [T, F, F, T, F, T, F]),
        ])}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]!).getByText('Creatine')).toBeTruthy();
    expect(within(items[0]!).getByText(/6 of last 7 days/)).toBeTruthy();
    expect(within(items[1]!).getByText(/3 of last 7 days/)).toBeTruthy();
    expect(screen.getByText('2 of 10 active. The first four show on Today.')).toBeTruthy();
  });

  it('with none, a suggestion chip adds that habit at once', async () => {
    actions.createHabit.mockResolvedValue({
      ok: true,
      data: lists([habit('Creatine', 0, [F, F, F, F, F, F, F])]),
    });
    render(<HabitsSettings initial={lists([])} />);
    expect(screen.getByText('Pick a few to start')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Creatine' }));
    await waitFor(() => expect(actions.createHabit).toHaveBeenCalledWith({ name: 'Creatine' }));
    expect(
      await screen.findByText('Creatine', { selector: '[data-slot=item-title]' }),
    ).toBeTruthy();
  });

  it('checks an empty name before sending, and shows the server words for a taken one', async () => {
    render(<HabitsSettings initial={lists([])} />);
    const field = screen.getByRole('textbox', { name: 'New habit' });
    fireEvent.submit(field.closest('form')!);
    expect(await screen.findByText('Give the habit a name, 1 to 30 characters.')).toBeTruthy();
    expect(actions.createHabit).not.toHaveBeenCalled();

    actions.createHabit.mockResolvedValue({ ok: false, error: 'You already have Water.' });
    fireEvent.change(field, { target: { value: 'water' } });
    fireEvent.submit(field.closest('form')!);
    expect(await screen.findByText('You already have Water.')).toBeTruthy();
    expect(field.getAttribute('aria-invalid')).toBe('true');
  });

  it('at ten habits says so and does not offer Add habit', () => {
    const ten = Array.from({ length: 10 }, (_, i) => habit(`H${i}`, i, [F, F, F, F, F, F, F]));
    render(<HabitsSettings initial={lists(ten)} />);
    expect(screen.getByText('10 of 10 active. Archive one to add another.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Add habit' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('archived ones are collapsed, with Restore inside', () => {
    render(
      <HabitsSettings
        initial={lists(
          [habit('Water', 0, [F, F, F, F, F, F, F])],
          [habit('Stretch', 1, [F, F, F, F, F, F, F])],
        )}
      />,
    );
    expect(screen.queryByText('Stretch')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Archived \(1\)/ }));
    expect(screen.getByRole('button', { name: 'Restore Stretch' })).toBeTruthy();
  });

  it('archiving takes the row out and Undo brings it back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const water = habit('Water', 0, [F, F, F, F, F, F, F]);
    actions.setHabitArchived
      .mockResolvedValueOnce({ ok: true, data: lists([], [{ ...water, archived: true }]) })
      .mockResolvedValueOnce({ ok: true, data: lists([water]) });
    render(<HabitsSettings initial={lists([water])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Options for Water' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(actions.setHabitArchived).toHaveBeenCalledWith({ id: water.id, archived: true });
    const { toast } = await import('@/components/ui/sonner');
    const opts = vi.mocked(toast).mock.calls[0]![1] as unknown as {
      action: { onClick: () => void };
    };
    await act(async () => opts.action.onClick());
    expect(actions.setHabitArchived).toHaveBeenLastCalledWith({
      id: water.id,
      archived: false,
      position: 0,
    });
    vi.useRealTimers();
  });
});
