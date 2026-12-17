// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HabitTodayDto } from '@/modules/progress/types';

// The sheet itself is tested elsewhere: here only whether it is open, and what is in it.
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

const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { HabitsArea } from './habits-area';

afterEach(() => cleanup());

const habit = (i: number, doneToday = false): HabitTodayDto => ({
  id: `h${i}`,
  name: `Habit ${i}`,
  position: i,
  doneToday,
});
const list = (n: number) => Array.from({ length: n }, (_, i) => habit(i, i === 1));

describe('HabitsArea', () => {
  it('with no habits says so and leads to 4d', () => {
    render(<HabitsArea habits={[]} pending={0} onTick={() => undefined} />);
    expect(screen.getByText('No habits yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add a habit' }).getAttribute('href')).toBe(
      '/settings/habits',
    );
  });

  it('shows up to four checkbox tiles with their state, and no Show all', () => {
    render(<HabitsArea habits={list(3)} pending={0} onTick={() => undefined} />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('ticking a tile gives a select haptic', () => {
    haptic.mockReset();
    render(<HabitsArea habits={list(2)} pending={0} onTick={() => undefined} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Habit 0' }));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('select');
  });

  it('ticking a tile reports the new state', () => {
    const onTick = vi.fn();
    render(<HabitsArea habits={list(2)} pending={0} onTick={onTick} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Habit 0' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Habit 1' }));
    expect(onTick).toHaveBeenNthCalledWith(1, 'h0', true);
    expect(onTick).toHaveBeenNthCalledWith(2, 'h1', false);
  });

  it('past four shows the first four, and Show all N lists every habit with Edit habits', () => {
    render(<HabitsArea habits={list(6)} pending={0} onTick={() => undefined} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 6' }));
    const sheet = screen.getByRole('dialog', { name: 'Habits' });
    expect(within(sheet).getAllByRole('checkbox')).toHaveLength(6);
    expect(within(sheet).getByRole('link', { name: 'Edit habits' }).getAttribute('href')).toBe(
      '/settings/habits',
    );
  });

  it('a tick made with no signal says it is saved on this phone until it syncs', () => {
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const habits = list(2);
    const { rerender } = render(
      <HabitsArea habits={habits} pending={0} onTick={() => undefined} />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Habit 0' }));
    rerender(
      <HabitsArea habits={[habit(0, true), habits[1]!]} pending={1} onTick={() => undefined} />,
    );
    expect(screen.getByRole('checkbox', { name: 'Habit 0, saved on this phone' })).toBeTruthy();
    rerender(
      <HabitsArea habits={[habit(0, true), habits[1]!]} pending={0} onTick={() => undefined} />,
    );
    expect(screen.getByRole('checkbox', { name: 'Habit 0' })).toBeTruthy();
    online.mockRestore();
  });
});
