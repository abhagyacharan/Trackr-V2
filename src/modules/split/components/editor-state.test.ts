import { describe, expect, it } from 'vitest';
import type { SplitEditorDto } from '@/modules/split/types';
import {
  canMove,
  moveById,
  moveItem,
  removeDayIn,
  removeExerciseIn,
  renameDayIn,
  reorderDaysIn,
  reorderExercisesIn,
} from './editor-state';

const ex = (id: string) => ({
  id,
  name: id,
  muscle: null,
  subgroup: null,
  kind: 'weights' as const,
  perDumbbell: false,
  catalogKey: null,
});
const day = (id: string, position: number, exercises: string[] = [], isRest = false) => ({
  id,
  name: id,
  isRest,
  position,
  exercises: exercises.map(ex),
});
const dto: SplitEditorDto = {
  days: [day('a', 0, ['x', 'y', 'z']), day('b', 1), day('r', 2, [], true)],
  custom: [],
};
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe('moveItem / moveById / canMove', () => {
  it('moves an item and clamps the target', () => {
    expect(moveItem([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(moveItem([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
    expect(moveItem([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 7, 0)).toEqual([1, 2, 3]);
  });
  it('does not change its input', () => {
    const list = [1, 2, 3];
    moveItem(list, 0, 2);
    expect(list).toEqual([1, 2, 3]);
  });
  it('moves by one place and stays put at the edges', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(ids(moveById(list, 'b', -1))).toEqual(['b', 'a', 'c']);
    expect(ids(moveById(list, 'b', 1))).toEqual(['a', 'c', 'b']);
    expect(ids(moveById(list, 'a', -1))).toEqual(['a', 'b', 'c']);
    expect(ids(moveById(list, 'nope', 1))).toEqual(['a', 'b', 'c']);
    expect(canMove(list, 'a', -1)).toBe(false);
    expect(canMove(list, 'a', 1)).toBe(true);
    expect(canMove(list, 'c', 1)).toBe(false);
    expect(canMove(list, 'nope', 1)).toBe(false);
  });
});

describe('split editor state changes', () => {
  it('renames one day', () => {
    expect(renameDayIn(dto, 'b', 'Pull').days.map((d) => d.name)).toEqual(['a', 'Pull', 'r']);
  });
  it('removes a day and renumbers positions', () => {
    const next = removeDayIn(dto, 'a');
    expect(ids(next.days)).toEqual(['b', 'r']);
    expect(next.days.map((d) => d.position)).toEqual([0, 1]);
  });
  it('reorders days, ignoring unknown ids and keeping omitted days at the end', () => {
    const next = reorderDaysIn(dto, ['r', 'ghost', 'a']);
    expect(ids(next.days)).toEqual(['r', 'a', 'b']);
    expect(next.days.map((d) => d.position)).toEqual([0, 1, 2]);
  });
  it('removes and reorders exercises of one day only', () => {
    expect(ids(removeExerciseIn(dto, 'a', 'y').days[0]!.exercises)).toEqual(['x', 'z']);
    const next = reorderExercisesIn(dto, 'a', ['z', 'x', 'y']);
    expect(ids(next.days[0]!.exercises)).toEqual(['z', 'x', 'y']);
    expect(next.days[1]).toBe(dto.days[1]);
  });
});
