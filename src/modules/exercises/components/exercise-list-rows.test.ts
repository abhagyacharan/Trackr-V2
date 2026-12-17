import { describe, expect, it } from 'vitest';
import type { ExerciseListItem } from '@/modules/progress/types';
import { exerciseSubline, matchesSearch } from './exercise-list-rows';

const ex = (over: Partial<ExerciseListItem>): ExerciseListItem => ({
  id: 'e1',
  name: 'Bench press',
  kind: 'weights',
  perDumbbell: false,
  muscle: 'chest',
  subgroup: null,
  daysLogged: 11,
  lastLogged: '2026-12-07',
  archived: false,
  ...over,
});

describe('exerciseSubline', () => {
  it('names the muscle, the days logged and the last day', () => {
    expect(exerciseSubline(ex({}), '2026-12-15')).toBe('Chest · 11 days · last Mon 7 Dec');
  });
  it('says 1 day, and a year when the last log is from another year', () => {
    expect(exerciseSubline(ex({ daysLogged: 1, lastLogged: '2025-12-08' }), '2026-12-15')).toBe(
      'Chest · 1 day · last Mon 8 Dec 2025',
    );
  });
  it('says Never logged, and No muscle group without one', () => {
    expect(
      exerciseSubline(ex({ muscle: null, daysLogged: 0, lastLogged: null }), '2026-12-15'),
    ).toBe('No muscle group · Never logged');
  });
  it('keeps archived ones short', () => {
    expect(exerciseSubline(ex({ archived: true }), '2026-12-15')).toBe('Chest · last Mon 7 Dec');
  });
});

describe('matchesSearch', () => {
  it('ignores case and extra spaces, and matches anywhere in the name', () => {
    expect(matchesSearch('Bench press', '  PRESS ')).toBe(true);
    expect(matchesSearch('Bench press', 'bench  p')).toBe(true);
    expect(matchesSearch('Bench press', 'squat')).toBe(false);
  });
  it('matches everything when empty', () => {
    expect(matchesSearch('Bench press', '')).toBe(true);
  });
});
