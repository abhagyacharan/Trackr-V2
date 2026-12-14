import { describe, expect, it } from 'vitest';
import { computePrs, e1rmG, type PrInputSet } from './pr';

let n = 0;
const set = (date: string, weightKg: number, reps: number, at?: string): PrInputSet => {
  n += 1;
  return {
    id: `id-${String(n).padStart(4, '0')}`,
    date,
    loggedAt: at ?? `${date}T10:${String(n % 60).padStart(2, '0')}:00Z`,
    weightG: Math.round(weightKg * 1000),
    reps,
  };
};
const kinds = (sets: PrInputSet[]) => computePrs(sets).map((r) => r.prKind);

describe('e1rmG', () => {
  it('is Epley in whole grams, null over 12 reps', () => {
    expect(e1rmG(100_000, 1)).toBe(103_333);
    expect(e1rmG(100_000, 5)).toBe(116_667);
    expect(e1rmG(60_000, 12)).toBe(84_000);
    expect(e1rmG(60_000, 13)).toBeNull();
  });
});

describe('computePrs', () => {
  it('returns nothing for no sets', () => {
    expect(computePrs([])).toEqual([]);
  });

  it('marks every set of the first day first log, with no PRs', () => {
    const r = computePrs([set('2026-12-01', 60, 5), set('2026-12-01', 80, 5)]);
    expect(r.map((x) => x.firstLog)).toEqual([true, true]);
    expect(r.map((x) => x.prKind)).toEqual([null, null]);
    expect(r[1].e1rmG).toBe(e1rmG(80_000, 5));
  });

  it('gives a reps PR (and an e1RM PR) for a heavier set at the same rep count', () => {
    const r = computePrs([set('2026-12-01', 80, 5), set('2026-12-03', 82.5, 5)]);
    expect(r[1]).toMatchObject({ firstLog: false, prKind: 'both' });
  });

  it('sets the best at a new rep count silently, but can still be an e1RM PR', () => {
    // 80 × 5 (e1RM 93.3). 75 × 8: new rep count, e1RM 95 beats 93.3 → e1rm only.
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 75, 8)])).toEqual([null, 'e1rm']);
    // 60 × 3: new rep count, lower e1RM → nothing.
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 60, 3)])).toEqual([null, null]);
  });

  it('gives a reps PR without an e1RM PR when another rep count has the best estimate', () => {
    // 100 × 3 e1RM 110; 70 × 8 then 72.5 × 8: reps PR at 8 (e1RM 91.8 < 110).
    expect(
      kinds([set('2026-12-01', 100, 3), set('2026-12-02', 70, 8), set('2026-12-04', 72.5, 8)]),
    ).toEqual([null, null, 'reps']);
  });

  it('gives no e1RM PR over 12 reps, but a reps PR still counts', () => {
    const r = computePrs([set('2026-12-01', 40, 15), set('2026-12-03', 45, 15)]);
    expect(r.map((x) => x.prKind)).toEqual([null, 'reps']);
    expect(r[1].e1rmG).toBeNull();
  });

  it('needs a higher weight: equal is not a PR', () => {
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 80, 5)])).toEqual([null, null]);
  });

  it('compares with earlier sets on the same day after the first day', () => {
    expect(
      kinds([set('2026-12-01', 80, 5), set('2026-12-03', 82.5, 5), set('2026-12-03', 85, 5)]),
    ).toEqual([null, 'both', 'both']);
  });

  it('orders by date, then logged time, then id, whatever the input order', () => {
    const a = set('2026-12-01', 80, 5);
    const b = set('2026-12-03', 85, 5, '2026-12-03T10:00:00Z');
    const c = set('2026-12-03', 90, 5, '2026-12-03T09:00:00Z');
    const r = computePrs([b, a, c]);
    expect(r.map((x) => x.id)).toEqual([a.id, c.id, b.id]);
    expect(r.map((x) => x.prKind)).toEqual([null, 'both', null]);
  });

  it('orders logged times by instant, not by string, across offsets', () => {
    const a = set('2026-12-01', 80, 5);
    const later = set('2026-12-03', 85, 5, '2026-12-03T09:30:00+05:30'); // 04:00Z
    const earlier = set('2026-12-03', 90, 5, '2026-12-03T03:00:00Z');
    expect(computePrs([a, later, earlier]).map((x) => x.id)).toEqual([a.id, earlier.id, later.id]);
  });

  it('treats more reps at 0 g as a reps PR (bodyweight)', () => {
    expect(
      kinds([
        set('2026-12-01', 0, 8),
        set('2026-12-03', 0, 10),
        set('2026-12-03', 0, 9),
        set('2026-12-05', 0, 11),
      ]),
    ).toEqual([null, 'reps', null, 'reps']);
  });

  it('gives no bodyweight PR when there was no earlier 0 g set', () => {
    expect(kinds([set('2026-12-01', 10, 8), set('2026-12-03', 0, 12)])).toEqual([null, null]);
  });

  it('handles added weight on a bodyweight exercise like weights', () => {
    expect(kinds([set('2026-12-01', 10, 5), set('2026-12-03', 12.5, 5)])).toEqual([null, 'both']);
  });

  it('re-flags after an edit or delete when run again', () => {
    const a = set('2026-12-01', 80, 5);
    const b = set('2026-12-03', 85, 5);
    const c = set('2026-12-05', 87.5, 5);
    expect(kinds([a, b, c])).toEqual([null, 'both', 'both']);
    // b deleted: c still beats a.
    expect(kinds([a, c])).toEqual([null, 'both']);
    // a deleted: b becomes the first log; c still a PR over b.
    expect(computePrs([b, c]).map((x) => [x.firstLog, x.prKind])).toEqual([
      [true, null],
      [false, 'both'],
    ]);
  });
});
