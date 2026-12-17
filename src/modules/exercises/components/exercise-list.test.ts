import { describe, expect, it } from 'vitest';
import { exercise, setDto } from '@/modules/offline/fixtures.test-util';
import type { CatalogExercise } from '../catalog';
import {
  entrySub,
  filterEntries,
  groupBySubgroup,
  hasExactName,
  mergeExercises,
  recentEntries,
  subgroupHeading,
  type PickEntry,
} from './exercise-list';

const cat = (key: string, name: string, over: Partial<CatalogExercise> = {}): CatalogExercise => ({
  key,
  name,
  kind: 'weights',
  perDumbbell: false,
  muscle: 'chest',
  subgroup: null,
  ...over,
});

const CAT = [
  cat('bench-press', 'Bench press'),
  cat('push-up', 'Push-up', { kind: 'bodyweight' }),
  cat('barbell-row', 'Barbell row', { muscle: 'back' }),
  cat('deadlift', 'Deadlift', { muscle: 'back' }),
];

describe('mergeExercises', () => {
  it('merges A–Z; a user row hides the catalogue row of the same name', () => {
    const mine = exercise({ name: 'bench  Press', catalogKey: null, muscle: null });
    const viking = exercise({ name: 'Viking press', muscle: 'shoulders' });
    const list = mergeExercises([mine, viking], [], CAT);
    expect(list.map((e) => e.key)).toEqual([
      'c:barbell-row',
      `u:${mine.id}`,
      'c:deadlift',
      'c:push-up',
      `u:${viking.id}`,
    ]);
    expect(list[1]).toMatchObject({ exerciseId: mine.id, catalogKey: null, name: 'bench  Press' });
    expect(list[0]).toMatchObject({ exerciseId: null, catalogKey: 'barbell-row', muscle: 'back' });
  });

  it('hides archived user exercises and shows the catalogue row instead', () => {
    const archived = exercise({ name: 'Bench press', catalogKey: 'bench-press', archived: true });
    const list = mergeExercises([archived], [], CAT);
    expect(list.find((e) => e.name === 'Bench press')?.key).toBe('c:bench-press');
    expect(list.some((e) => e.exerciseId === archived.id)).toBe(false);
  });

  it("counts today's sets and keeps the last date", () => {
    const ex = exercise({ lastSession: { date: '2026-12-07', sets: [] } });
    const sets = [
      setDto({ exerciseId: ex.id, loggedAt: '2026-12-14T10:00:00Z' }),
      setDto({ exerciseId: ex.id, loggedAt: '2026-12-14T10:05:00Z' }),
    ];
    const [entry] = mergeExercises([ex], sets, []);
    expect(entry).toMatchObject({
      todayCount: 2,
      todayAt: '2026-12-14T10:05:00Z',
      lastDate: '2026-12-07',
    });
  });
});

describe('recentEntries', () => {
  const e = (name: string, over: Partial<PickEntry> = {}): PickEntry => ({
    key: `u:${name}`,
    exerciseId: name,
    catalogKey: null,
    name,
    kind: 'weights',
    perDumbbell: false,
    muscle: null,
    subgroup: null,
    lastDate: null,
    todayCount: 0,
    todayAt: null,
    ...over,
  });

  it("lists the last 5 logged that are not in today's day, newest first", () => {
    const list = [
      e('A', { lastDate: '2026-12-01' }),
      e('B', { lastDate: '2026-12-10' }),
      e('C', { todayCount: 1, todayAt: '2026-12-14T09:00:00Z' }),
      e('D', { todayCount: 2, todayAt: '2026-12-14T10:00:00Z', lastDate: '2026-11-01' }),
      e('E', { lastDate: '2026-12-12' }),
      e('F', { lastDate: '2026-12-05' }),
      e('G', { lastDate: '2026-12-13' }),
      e('Never'),
      { ...e('Cat'), exerciseId: null, catalogKey: 'x' },
    ];
    expect(recentEntries(list, new Set(['G'])).map((x) => x.name)).toEqual([
      'D',
      'C',
      'E',
      'B',
      'F',
    ]);
    expect(recentEntries([e('Never')], new Set())).toEqual([]);
  });
});

describe('filterEntries and hasExactName', () => {
  const list = mergeExercises([], [], CAT);

  it('filters by muscle and by any part of the name, together', () => {
    expect(filterEntries(list, { muscle: 'back', query: '' }).map((x) => x.name)).toEqual([
      'Barbell row',
      'Deadlift',
    ]);
    expect(filterEntries(list, { muscle: null, query: 'ROW' }).map((x) => x.name)).toEqual([
      'Barbell row',
    ]);
    expect(filterEntries(list, { muscle: 'chest', query: 'row' })).toEqual([]);
    expect(filterEntries(list, { muscle: null, query: '  ' })).toHaveLength(4);
  });

  it('knows an exact name, whatever the case and spaces', () => {
    expect(hasExactName(list, ' bench   PRESS ')).toBe(true);
    expect(hasExactName(list, 'bench')).toBe(false);
    expect(hasExactName(list, '')).toBe(false);
  });
});

describe('entrySub', () => {
  const base = mergeExercises([], [], CAT);
  it('names the muscle, bodyweight, and when it was last logged', () => {
    expect(entrySub(base.find((x) => x.name === 'Push-up')!)).toBe(
      'Chest · several muscles · bodyweight',
    );
    expect(entrySub({ ...base[0], lastDate: '2026-11-30' }, '2026-12-14')).toBe(
      'Back · several muscles · last Mon 30 Nov',
    );
    expect(entrySub({ ...base[0], todayCount: 4 })).toBe('Back · several muscles · today, 4 sets');
    expect(entrySub({ ...base[0], todayCount: 1 })).toBe('Back · several muscles · today, 1 set');
    expect(entrySub({ ...base[0], muscle: null })).toBe('Weights');
  });

  it('names the subgroup in lower case; a user exercise without one has just the muscle', () => {
    const e = base[0];
    expect(entrySub({ ...e, subgroup: 'upper' })).toBe('Back · upper');
    expect(entrySub({ ...e, subgroup: 'lower_back' })).toBe('Back · lower back');
    expect(entrySub({ ...e, catalogKey: null, subgroup: null })).toBe('Back');
  });
});

describe('subgroups', () => {
  const sub = mergeExercises(
    [exercise({ name: 'Viking press', muscle: 'chest', subgroup: 'lower', catalogKey: null })],
    [],
    [
      cat('a', 'Incline press', { subgroup: 'upper' }),
      cat('b', 'Bench', { subgroup: 'middle' }),
      cat('c', 'Pullover'),
      cat('d', 'Decline press', { subgroup: 'lower' }),
      cat('e', 'Row', { muscle: 'back', subgroup: 'lats' }),
    ],
  );

  it('carries the subgroup from the catalogue and from the user own exercise', () => {
    expect(sub.find((x) => x.name === 'Viking press')?.subgroup).toBe('lower');
    expect(sub.find((x) => x.name === 'Bench')?.subgroup).toBe('middle');
  });

  it('filters by subgroup, Other (no subgroup) and All, and ignores it without a muscle', () => {
    const names = (subgroup: Parameters<typeof filterEntries>[1]['subgroup']) =>
      filterEntries(sub, { muscle: 'chest', subgroup, query: '' }).map((x) => x.name);
    expect(names('lower')).toEqual(['Decline press', 'Viking press']);
    expect(names('other')).toEqual(['Pullover']);
    expect(names(null)).toHaveLength(5);
    expect(filterEntries(sub, { muscle: null, subgroup: 'upper', query: '' })).toHaveLength(6);
  });

  it('groups a muscle in SUBGROUPS order, Other last, leaving empty groups out', () => {
    const groups = groupBySubgroup('chest', sub);
    expect(groups.map((g) => [g.subgroup, g.label, g.entries.length])).toEqual([
      ['upper', 'Upper', 1],
      ['middle', 'Middle', 1],
      ['lower', 'Lower', 2],
      ['other', 'Other', 1],
    ]);
    expect(
      groupBySubgroup(
        'chest',
        sub.filter((x) => x.subgroup !== null),
      ).at(-1)?.subgroup,
    ).toBe('lower');
    expect(groupBySubgroup('core', sub)).toEqual([]);
  });

  it('heads a single subgroup list "Upper chest" for chest, the plain label elsewhere', () => {
    expect(subgroupHeading('chest', 'upper')).toBe('Upper chest');
    expect(subgroupHeading('back', 'lats')).toBe('Lats');
    expect(subgroupHeading('back', 'other')).toBe('Other');
  });
});
