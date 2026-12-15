import { describe, expect, it } from 'vitest';
import { exercise, setDto } from '@/modules/offline/fixtures.test-util';
import { checkSet, maxWeight, prefill, unitLabel, weightStep } from './log-form';

describe('unitLabel, weightStep, maxWeight', () => {
  it('labels the unit the sheet logs in', () => {
    expect(unitLabel({ kind: 'weights', perDumbbell: false }, 'kg')).toBe('kg');
    expect(unitLabel({ kind: 'weights', perDumbbell: true }, 'kg')).toBe('kg each');
    expect(unitLabel({ kind: 'weights', perDumbbell: true }, 'lb')).toBe('lb each');
    expect(unitLabel({ kind: 'bodyweight', perDumbbell: false }, 'kg')).toBe('reps + added kg');
  });

  it('steps 2.5 kg or 5 lb, up to 1000 kg', () => {
    expect(weightStep('kg')).toBe(2.5);
    expect(weightStep('lb')).toBe(5);
    expect(maxWeight('kg')).toBe(1000);
    expect(maxWeight('lb')).toBe(2204.5);
  });
});

describe('prefill', () => {
  const last = exercise({
    lastSession: {
      date: '2026-12-07',
      sets: [
        setDto({ exerciseId: 'x', weightG: 15_000, reps: 10 }),
        setDto({ exerciseId: 'x', weightG: 17_500, reps: 8 }),
        setDto({ exerciseId: 'x', weightG: 10_000, reps: 12 }),
      ],
    },
  });

  it("uses today's last set first", () => {
    const today = [
      setDto({ exerciseId: last.id, weightG: 7_500, reps: 12 }),
      setDto({ exerciseId: last.id, weightG: 20_000, reps: 6 }),
    ];
    expect(prefill(last, today, 'kg')).toEqual({ weight: 20, reps: 6 });
  });

  it("then last session's best set", () => {
    expect(prefill(last, [], 'kg')).toEqual({ weight: 17.5, reps: 8 });
    expect(prefill(last, [], 'lb')).toEqual({ weight: 38.5, reps: 8 });
  });

  it('is empty on a first log; bodyweight starts at 0 added', () => {
    expect(prefill(exercise(), [], 'kg')).toEqual({ weight: null, reps: null });
    expect(prefill(null, [], 'kg')).toEqual({ weight: null, reps: null });
    expect(prefill(exercise({ kind: 'bodyweight' }), [], 'kg')).toEqual({ weight: 0, reps: null });
  });
});

describe('checkSet', () => {
  it('turns a valid set into integer grams', () => {
    expect(checkSet({ kind: 'weights', weight: 62.5, reps: 5, units: 'kg' })).toEqual({
      ok: true,
      weightG: 62_500,
      reps: 5,
    });
    expect(checkSet({ kind: 'weights', weight: 135, reps: 5, units: 'lb' })).toEqual({
      ok: true,
      weightG: 61_235,
      reps: 5,
    });
    expect(checkSet({ kind: 'weights', weight: 2204.5, reps: 1, units: 'lb' })).toEqual({
      ok: true,
      weightG: 999_944,
      reps: 1,
    });
  });

  it('snaps a typed weight to what is shown: 0.25 kg, 0.5 lb', () => {
    expect(checkSet({ kind: 'weights', weight: 82.3, reps: 5, units: 'kg' })).toMatchObject({
      weightG: 82_250,
    });
    expect(checkSet({ kind: 'weights', weight: 82.4, reps: 5, units: 'kg' })).toMatchObject({
      weightG: 82_500,
    });
    expect(checkSet({ kind: 'weights', weight: 135.2, reps: 5, units: 'lb' })).toMatchObject({
      weightG: 61_235,
    });
  });

  it('treats an empty added weight as 0 for bodyweight', () => {
    expect(checkSet({ kind: 'bodyweight', weight: null, reps: 25, units: 'kg' })).toEqual({
      ok: true,
      weightG: 0,
      reps: 25,
    });
  });

  it('says what is wrong under each field', () => {
    expect(checkSet({ kind: 'weights', weight: 20, reps: 0, units: 'kg' })).toEqual({
      ok: false,
      errors: { reps: 'Reps must be 1 or more.' },
    });
    expect(checkSet({ kind: 'weights', weight: null, reps: null, units: 'kg' })).toEqual({
      ok: false,
      errors: { weight: 'Enter a weight in kg.', reps: 'Enter the reps.' },
    });
    expect(checkSet({ kind: 'weights', weight: 1000.25, reps: 101, units: 'kg' })).toEqual({
      ok: false,
      errors: { weight: 'Weight must be 1000 kg or less.', reps: 'Reps must be 100 or fewer.' },
    });
    expect(checkSet({ kind: 'weights', weight: -2.5, reps: 5.5, units: 'kg' })).toEqual({
      ok: false,
      errors: { weight: "Weight can't be below 0.", reps: 'Reps must be a whole number.' },
    });
    expect(checkSet({ kind: 'bodyweight', weight: 2205, reps: 5, units: 'lb' }).ok).toBe(false);
  });
});
