import { describe, expect, it } from 'vitest';
import { nextTry } from './next-try';
import { computePrs } from './pr';
import { displayToG, MAX_WEIGHT_G } from './units';

const kg = (bests: Record<number, number>) => {
  const r = nextTry(
    Object.fromEntries(Object.entries(bests).map(([reps, w]) => [reps, w * 1000])),
    'weights',
    'kg',
  );
  return r && `${r.weightG / 1000} × ${r.reps}`;
};

describe('nextTry', () => {
  it('under 12 reps: one more rep than the best set', () => {
    expect(kg({ 6: 20, 8: 17.5, 5: 20 })).toBe('20 × 7');
    expect(kg({ 10: 45, 12: 40 })).toBe('45 × 11');
  });

  it('from 12 reps: the next weight with the fewest reps that beat it', () => {
    expect(kg({ 15: 45, 11: 45 })).toBe('47.5 × 10');
    expect(kg({ 12: 100 })).toBe('102.5 × 11');
  });

  it('a light weight, where the step is big: one more rep', () => {
    expect(kg({ 12: 7.5 })).toBe('7.5 × 13');
    expect(kg({ 12: 7.5, 15: 7.5 })).toBe('7.5 × 16');
  });

  it('bodyweight: one more rep, with added weight too', () => {
    expect(nextTry({ 25: 0, 20: 0 }, 'bodyweight', 'kg')).toEqual({ weightG: 0, reps: 26 });
    expect(nextTry({ 25: 0, 12: 10_000 }, 'bodyweight', 'kg')).toEqual({
      weightG: 10_000,
      reps: 13,
    });
  });

  it('lb go up by 5', () => {
    const r = nextTry({ 12: displayToG(100, 'lb') }, 'weights', 'lb');
    expect(r).toEqual({ weightG: displayToG(105, 'lb'), reps: 11 });
  });

  it('nothing without a set, or at the limits', () => {
    expect(nextTry({}, 'weights', 'kg')).toBeNull();
    expect(nextTry({ 100: 0 }, 'bodyweight', 'kg')).toBeNull();
    expect(nextTry({ 12: MAX_WEIGHT_G }, 'weights', 'kg')).toEqual({
      weightG: MAX_WEIGHT_G,
      reps: 13,
    });
  });

  it('is always a PR by the rules the server stores', () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n;
    for (let round = 0; round < 400; round++) {
      const units = round % 2 ? 'kg' : 'lb';
      const sets = Array.from({ length: 1 + rand(8) }, (_, i) => ({
        id: String(i),
        date: '2026-12-01',
        loggedAt: new Date(1_000 * i),
        weightG: rand(6) === 0 ? 0 : displayToG(2.5 * (1 + rand(50)), units),
        reps: 1 + rand(25),
      }));
      const bests: Record<number, number> = {};
      for (const s of sets) bests[s.reps] = Math.max(bests[s.reps] ?? 0, s.weightG);
      const next = nextTry(bests, rand(4) ? 'weights' : 'bodyweight', units);
      expect(next).not.toBeNull();
      const all = computePrs([
        ...sets,
        { id: 'next', date: '2026-12-08', loggedAt: new Date(0), ...next! },
      ]);
      expect(all.find((s) => s.id === 'next')?.prKind, JSON.stringify({ bests, next })).not.toBe(
        null,
      );
    }
  });
});
