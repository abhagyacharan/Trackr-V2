import { describe, expect, it } from 'vitest';
import {
  ALL_SUBGROUPS,
  CATALOG,
  MUSCLES,
  SUBGROUPS,
  SUBGROUP_LABEL,
  catalogExercise,
  nameKey,
  subgroupFits,
} from './catalog';

// Dumbbell moves whose usual name does not say "dumbbell".
const DUMBBELL_BY_NAME = new Set([
  'arnold-press',
  'lateral-raise',
  'rear-delt-fly',
  'hammer-curl',
  'concentration-curl',
  'zottman-curl',
  'bulgarian-split-squat',
  'farmers-walk',
]);

describe('CATALOG', () => {
  it('has about 150 exercises', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(140);
    expect(CATALOG.length).toBeLessThanOrEqual(170);
  });

  it('has unique, stable lowercase keys', () => {
    const keys = CATALOG.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('has unique name keys and names that fit the exercise table (1..60)', () => {
    const keys = CATALOG.map((e) => nameKey(e.name));
    expect(new Set(keys).size).toBe(keys.length);
    for (const e of CATALOG) {
      expect(e.name.length).toBeGreaterThan(0);
      expect(e.name.length).toBeLessThanOrEqual(60);
      expect(e.name).toBe(e.name.trim());
    }
  });

  it('gives every muscle at least 10 exercises', () => {
    for (const m of MUSCLES) {
      expect(CATALOG.filter((e) => e.muscle === m).length).toBeGreaterThanOrEqual(10);
    }
  });

  it('marks per dumbbell only on dumbbell moves, never on bodyweight ones', () => {
    for (const e of CATALOG.filter((x) => x.perDumbbell)) {
      expect(e.kind).toBe('weights');
      expect(/dumbbell/i.test(e.name) || DUMBBELL_BY_NAME.has(e.key)).toBe(true);
    }
  });

  it('finds an entry by key', () => {
    expect(catalogExercise('bench-press')).toMatchObject({ name: 'Bench press', muscle: 'chest' });
    expect(catalogExercise('pull-up')?.kind).toBe('bodyweight');
    expect(catalogExercise('nope')).toBeUndefined();
  });
});

describe('subgroups', () => {
  it("lists each muscle's subgroups in the spec's order, each once", () => {
    expect(SUBGROUPS).toEqual({
      chest: ['upper', 'middle', 'lower'],
      back: ['lats', 'mid_back', 'traps', 'lower_back'],
      shoulders: ['presses', 'front_delt', 'side_delt', 'rear_delt'],
      arms: ['biceps', 'triceps', 'forearms'],
      legs: ['quads', 'hamstrings', 'glutes', 'single_leg', 'calves'],
      core: ['abs', 'obliques', 'stability'],
    });
    expect(new Set(ALL_SUBGROUPS).size).toBe(ALL_SUBGROUPS.length);
    expect(Object.keys(SUBGROUP_LABEL).sort()).toEqual([...ALL_SUBGROUPS].sort());
    expect(SUBGROUP_LABEL.glutes).toBe('Glutes & hips');
    expect(SUBGROUP_LABEL.mid_back).toBe('Mid back');
  });

  it('gives every entry a subgroup of its own muscle (or Other)', () => {
    for (const e of CATALOG) expect(subgroupFits(e.muscle, e.subgroup), e.key).toBe(true);
  });

  it('leaves exactly six entries under Other', () => {
    expect(
      CATALOG.filter((e) => e.subgroup === null)
        .map((e) => e.key)
        .sort(),
    ).toEqual(
      [
        'dumbbell-pullover',
        'deadlift',
        'sumo-deadlift',
        'rack-pull',
        'muscle-up',
        'trap-bar-deadlift',
      ].sort(),
    );
  });

  it('has at least one entry in every subgroup', () => {
    for (const g of ALL_SUBGROUPS) {
      expect(
        CATALOG.some((e) => e.subgroup === g),
        g,
      ).toBe(true);
    }
  });

  it('assigns by the spec (spot checks)', () => {
    const sub = (key: string) => catalogExercise(key)?.subgroup;
    expect(sub('incline-push-up')).toBe('lower');
    expect(sub('decline-push-up')).toBe('upper');
    expect(sub('bench-press')).toBe('middle');
    expect(sub('chest-dip')).toBe('lower');
    expect(sub('inverted-row')).toBe('mid_back');
    expect(sub('upright-row')).toBe('side_delt');
    expect(sub('face-pull')).toBe('rear_delt');
    expect(sub('hammer-curl')).toBe('forearms');
    expect(sub('close-grip-bench-press')).toBe('triceps');
    expect(sub('pistol-squat')).toBe('quads');
    expect(sub('cossack-squat')).toBe('single_leg');
    expect(sub('nordic-curl')).toBe('hamstrings');
    expect(sub('hip-adduction')).toBe('glutes');
    expect(sub('pallof-press')).toBe('obliques');
    expect(sub('farmers-walk')).toBe('stability');
  });
});

describe('subgroupFits', () => {
  it('accepts null with any muscle, and a subgroup only with its own muscle', () => {
    expect(subgroupFits(null, null)).toBe(true);
    expect(subgroupFits('chest', null)).toBe(true);
    expect(subgroupFits('chest', 'upper')).toBe(true);
    expect(subgroupFits('back', 'upper')).toBe(false);
    expect(subgroupFits(null, 'upper')).toBe(false);
  });
});

describe('nameKey', () => {
  it('trims, collapses inner spaces and lower-cases', () => {
    expect(nameKey('  Bench   Press ')).toBe('bench press');
    expect(nameKey('EZ-bar\tcurl')).toBe('ez-bar curl');
  });
});
