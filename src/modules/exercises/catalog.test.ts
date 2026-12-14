import { describe, expect, it } from 'vitest';
import { CATALOG, MUSCLES, catalogExercise, nameKey } from './catalog';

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

describe('nameKey', () => {
  it('trims, collapses inner spaces and lower-cases', () => {
    expect(nameKey('  Bench   Press ')).toBe('bench press');
    expect(nameKey('EZ-bar\tcurl')).toBe('ez-bar curl');
  });
});
