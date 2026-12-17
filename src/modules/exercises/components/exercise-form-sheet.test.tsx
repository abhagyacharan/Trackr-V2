// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
const actions = vi.hoisted(() => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  setExerciseArchived: vi.fn(),
}));
vi.mock('../actions', () => actions);

import { ExerciseFormSheet, type ExerciseFormValues } from './exercise-form-sheet';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const BASE: ExerciseFormValues = {
  name: 'Viking press',
  kind: 'weights',
  perDumbbell: false,
  muscle: null,
  subgroup: null,
};

function show(initial: Partial<ExerciseFormValues> = {}) {
  const onSaved = vi.fn();
  actions.createExercise.mockResolvedValue({ ok: true, data: { id: 'x', name: 'Viking press' } });
  actions.updateExercise.mockResolvedValue({ ok: true, data: { id: 'x', name: 'Viking press' } });
  render(
    <ExerciseFormSheet
      open
      onOpenChange={() => {}}
      initial={{ ...BASE, ...initial }}
      ownNames={[]}
      onSaved={onSaved}
    />,
  );
  return { onSaved };
}

const group = () => screen.queryByRole('radiogroup', { name: /Subgroup/ });
const muscle = (name: string) =>
  within(screen.getByRole('radiogroup', { name: /Muscle group/ })).getByRole('radio', { name });

describe('1e subgroup', () => {
  it('shows only once a muscle is chosen, with the Other hint', () => {
    show();
    expect(group()).toBeNull();
    fireEvent.click(muscle('Shoulders'));
    const radios = within(group()!).getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual([
      'Presses',
      'Front delt',
      'Side delt',
      'Rear delt',
    ]);
    expect(screen.getByText("Without one it's listed under Other in Shoulders.")).toBeTruthy();
  });

  it('picks one, says where it is listed, and a second tap clears it', () => {
    show({ muscle: 'shoulders' });
    fireEvent.click(screen.getByRole('radio', { name: 'Presses' }));
    expect(screen.getByRole('radio', { name: 'Presses' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByText('Listed under Presses in Shoulders.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Presses' }));
    expect(screen.getByRole('radio', { name: 'Presses' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(screen.getByText("Without one it's listed under Other in Shoulders.")).toBeTruthy();
  });

  it('changing the muscle clears the subgroup', () => {
    show({ muscle: 'shoulders', subgroup: 'presses' });
    fireEvent.click(muscle('Arms'));
    expect(
      within(group()!)
        .getAllByRole('radio')
        .every((r) => r.getAttribute('aria-checked') === 'false'),
    ).toBe(true);
  });

  it('is prefilled from a create and from an edit, and the save sends it', async () => {
    const { onSaved } = show({ muscle: 'shoulders', subgroup: 'presses' });
    expect(screen.getByRole('radio', { name: 'Presses' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save and log' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(actions.createExercise).toHaveBeenCalledWith(
      expect.objectContaining({ muscle: 'shoulders', subgroup: 'presses' }),
    );
  });

  it('an edit sends the changed subgroup, and null once it is cleared', async () => {
    show({ id: 'x', muscle: 'arms', subgroup: 'biceps' });
    fireEvent.click(screen.getByRole('radio', { name: 'Biceps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(actions.updateExercise).toHaveBeenCalled());
    expect(actions.updateExercise).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'x', muscle: 'arms', subgroup: null }),
    );
  });

  it('without a known subgroup the field is hidden and the save leaves it out', async () => {
    show({ id: 'x', muscle: 'arms', subgroup: undefined });
    expect(group()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(actions.updateExercise).toHaveBeenCalled());
    expect(actions.updateExercise.mock.calls[0][0]).not.toHaveProperty('subgroup');
  });
});
