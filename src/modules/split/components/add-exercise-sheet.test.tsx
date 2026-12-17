// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));
const createExercise = vi.hoisted(() => vi.fn());
vi.mock('@/modules/exercises/actions', () => ({ createExercise }));

import { AddExerciseSheet } from './add-exercise-sheet';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show() {
  const onAdd = vi.fn();
  render(
    <AddExerciseSheet
      open
      onOpenChange={() => {}}
      dayName="Push"
      inDay={[]}
      custom={[
        {
          id: 'mine',
          name: 'Viking press',
          muscle: 'shoulders',
          subgroup: 'presses',
          kind: 'weights',
          perDumbbell: false,
          catalogKey: null,
        },
      ]}
      onAdd={onAdd}
    />,
  );
  return { onAdd };
}

const headings = () =>
  Array.from(document.querySelectorAll('[cmdk-group-heading]')).map((h) => h.textContent);

describe('4c add sheet subgroups', () => {
  it('has the subgroup row only with a muscle, grouped under counts, and resets on a muscle change', () => {
    show();
    expect(screen.queryByRole('group', { name: /subgroup$/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Chest' }));
    const row = screen.getByRole('group', { name: 'Chest subgroup' });
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['All', 'Upper', 'Middle', 'Lower', 'Other']);
    expect(headings()).toEqual(['Upper · 7', 'Middle · 10', 'Lower · 5', 'Other · 1']);
    fireEvent.click(within(row).getByRole('button', { name: 'Upper' }));
    expect(headings()).toEqual(['Upper chest · 7']);
    fireEvent.click(screen.getByRole('radio', { name: 'Back' }));
    const back = screen.getByRole('group', { name: 'Back subgroup' });
    expect(within(back).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('a search hides the row and searches the whole muscle', () => {
    show();
    fireEvent.click(screen.getByRole('radio', { name: 'Chest' }));
    fireEvent.click(screen.getByRole('button', { name: 'Upper' }));
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'dumbbell fly' },
    });
    expect(screen.queryByRole('group', { name: /subgroup$/ })).toBeNull();
    expect(screen.getByText('Dumbbell fly')).toBeTruthy();
  });

  it('sub lines carry the subgroup, and a pick gives a select haptic', () => {
    const { onAdd } = show();
    fireEvent.click(screen.getByRole('radio', { name: 'Shoulders' }));
    const viking = screen.getByText('Viking press').closest('[cmdk-item]') as HTMLElement;
    expect(within(viking).getByText('Shoulders · presses · weights')).toBeTruthy();
    fireEvent.click(screen.getByText('Viking press'));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('select');
    expect(onAdd).toHaveBeenCalledWith({ exerciseId: 'mine' });
  });
});
