// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootstrap } from '@/modules/offline/fixtures.test-util';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => false }));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { AddExerciseSheet } from './add-exercise-sheet';

beforeAll(() => {
  // cmdk measures and scrolls
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  cleanup();
  haptic.mockReset();
});

function show(over: Partial<React.ComponentProps<typeof AddExerciseSheet>> = {}) {
  const onPick = vi.fn();
  const onCreate = vi.fn();
  render(
    <AddExerciseSheet
      open
      onOpenChange={() => {}}
      data={bootstrap()}
      loading={false}
      today="2026-12-14"
      onPick={onPick}
      onCreate={onCreate}
      {...over}
    />,
  );
  return { onPick, onCreate };
}

const chip = (name: string) => screen.getByRole('radio', { name });
const subRow = () => screen.queryByRole('group', { name: /subgroup$/ });
const headings = () =>
  Array.from(document.querySelectorAll('[cmdk-group-heading]')).map((h) => h.textContent);

describe('1d subgroup chips', () => {
  it('has no subgroup row until a muscle chip is on', () => {
    show();
    expect(subRow()).toBeNull();
    fireEvent.click(chip('Chest'));
    const row = screen.getByRole('group', { name: 'Chest subgroup' });
    const names = within(row)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['All', 'Upper', 'Middle', 'Lower', 'Other']);
    expect(within(row).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('All lists the muscle under subgroup headings, Other last and only if it has entries', () => {
    show();
    fireEvent.click(chip('Chest'));
    expect(headings()).toEqual(['Upper · 7', 'Middle · 10', 'Lower · 5', 'Other · 1']);
    fireEvent.click(chip('Core'));
    expect(headings().every((h) => !h?.startsWith('Chest'))).toBe(true);
  });

  it('a subgroup chip shows just that list under its own heading', () => {
    show();
    fireEvent.click(chip('Chest'));
    fireEvent.click(screen.getByRole('button', { name: 'Upper' }));
    expect(headings()).toEqual(['Upper chest · 7']);
    expect(screen.getByRole('button', { name: 'Upper' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Incline bench press')).toBeTruthy();
    expect(screen.queryByText('Bench press')).toBeNull();
  });

  it('changing the muscle resets the subgroup to All', () => {
    show();
    fireEvent.click(chip('Chest'));
    fireEvent.click(screen.getByRole('button', { name: 'Upper' }));
    fireEvent.click(chip('Back'));
    const row = screen.getByRole('group', { name: 'Back subgroup' });
    expect(within(row).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(chip('Chest'));
    expect(headings()[0]).toBe('Upper · 7');
    expect(screen.queryByRole('button', { name: 'Other' })).not.toBeNull();
  });

  it('a search hides the subgroup row and looks through the whole muscle', () => {
    show();
    fireEvent.click(chip('Chest'));
    fireEvent.click(screen.getByRole('button', { name: 'Upper' }));
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'dumbbell fly' },
    });
    expect(subRow()).toBeNull();
    // "Dumbbell fly" is a Middle exercise: found although Upper was on
    expect(screen.getByText('Dumbbell fly')).toBeTruthy();
  });

  it('sub lines name the subgroup, or "several muscles" for an Other catalogue entry', () => {
    show();
    fireEvent.click(chip('Chest'));
    const row = (name: string) => screen.getByText(name).closest('[cmdk-item]') as HTMLElement;
    expect(within(row('Bench press')).getByText('Chest · middle')).toBeTruthy();
    expect(within(row('Push-up')).getByText('Chest · middle · bodyweight')).toBeTruthy();
    expect(within(row('Dumbbell pullover')).getByText('Chest · several muscles')).toBeTruthy();
  });

  it('gives a select haptic when a row is picked, not when a chip is', () => {
    const { onPick } = show();
    fireEvent.click(chip('Chest'));
    fireEvent.click(screen.getByRole('button', { name: 'Upper' }));
    expect(haptic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Incline bench press'));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('select');
    expect(onPick).toHaveBeenCalled();
  });

  it('Create from a search keeps the subgroup chip that was on', () => {
    const { onCreate } = show();
    fireEvent.click(chip('Chest'));
    fireEvent.click(screen.getByRole('button', { name: 'Lower' }));
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'Viking press' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create/ }));
    expect(onCreate).toHaveBeenCalledWith('Viking press', 'chest', 'lower');
  });
});
