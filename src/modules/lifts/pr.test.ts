import { describe, expect, it } from 'vitest';
import { badgeSetId, badgeSetIds, computePrs, e1rmG, type PrInputSet } from './pr';

let n = 0;
const set = (date: string, weightKg: number, reps: number, at?: string): PrInputSet => {
  n += 1;
  return {
    id: `id-${String(n).padStart(4, '0')}`,
    date,
    // one second after the last set made, so the order holds however many tests there are
    loggedAt: at ?? new Date(Date.parse(`${date}T10:00:00Z`) + n * 1000).toISOString(),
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

  it('marks every set of the first day first log, and only its best set a PR', () => {
    const r = computePrs([set('2026-12-01', 60, 5), set('2026-12-01', 80, 5)]);
    expect(r.map((x) => x.firstLog)).toEqual([true, true]);
    expect(r.map((x) => x.prKind)).toEqual([null, 'e1rm']);
    expect(r[1].e1rmG).toBe(e1rmG(80_000, 5));
  });

  it('gives a reps PR (and an e1RM PR) for a heavier set at the same rep count', () => {
    const r = computePrs([set('2026-12-01', 80, 5), set('2026-12-03', 82.5, 5)]);
    expect(r[1]).toMatchObject({ firstLog: false, prKind: 'both' });
  });

  it('sets the best at a new rep count silently, but can still be an e1RM PR', () => {
    // 80 × 5 (e1RM 93.3). 75 × 8: new rep count, e1RM 95 beats 93.3 → e1rm only.
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 75, 8)])).toEqual(['e1rm', 'e1rm']);
    // 60 × 3: new rep count, lower e1RM → nothing.
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 60, 3)])).toEqual(['e1rm', null]);
  });

  it('gives a reps PR without an e1RM PR when another rep count has the best estimate', () => {
    // 100 × 3 e1RM 110; 70 × 8 then 72.5 × 8: reps PR at 8 (e1RM 91.8 < 110).
    expect(
      kinds([set('2026-12-01', 100, 3), set('2026-12-02', 70, 8), set('2026-12-04', 72.5, 8)]),
    ).toEqual(['e1rm', null, 'reps']);
  });

  it('gives a PR over 12 reps without an estimate', () => {
    const r = computePrs([set('2026-12-01', 40, 15), set('2026-12-03', 45, 15)]);
    expect(r.map((x) => x.prKind)).toEqual(['e1rm', 'both']);
    expect(r[1].e1rmG).toBeNull();
  });

  it('needs a higher weight: equal is not a PR', () => {
    expect(kinds([set('2026-12-01', 80, 5), set('2026-12-03', 80, 5)])).toEqual(['e1rm', null]);
  });

  it('compares with earlier sets on the same day after the first day', () => {
    expect(
      kinds([set('2026-12-01', 80, 5), set('2026-12-03', 82.5, 5), set('2026-12-03', 85, 5)]),
    ).toEqual(['e1rm', 'both', 'both']);
  });

  it('orders by date, then logged time, then id, whatever the input order', () => {
    const a = set('2026-12-01', 80, 5);
    const b = set('2026-12-03', 85, 5, '2026-12-03T10:00:00Z');
    const c = set('2026-12-03', 90, 5, '2026-12-03T09:00:00Z');
    const r = computePrs([b, a, c]);
    expect(r.map((x) => x.id)).toEqual([a.id, c.id, b.id]);
    expect(r.map((x) => x.prKind)).toEqual(['e1rm', 'both', null]);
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
    ).toEqual(['reps', 'reps', null, 'reps']);
  });

  it('gives no bodyweight PR when there was no earlier 0 g set', () => {
    expect(kinds([set('2026-12-01', 10, 8), set('2026-12-03', 0, 12)])).toEqual(['e1rm', null]);
  });

  it('handles added weight on a bodyweight exercise like weights', () => {
    expect(kinds([set('2026-12-01', 10, 5), set('2026-12-03', 12.5, 5)])).toEqual(['e1rm', 'both']);
  });

  it('re-flags after an edit or delete when run again', () => {
    const a = set('2026-12-01', 80, 5);
    const b = set('2026-12-03', 85, 5);
    const c = set('2026-12-05', 87.5, 5);
    expect(kinds([a, b, c])).toEqual(['e1rm', 'both', 'both']);
    // b deleted: c still beats a.
    expect(kinds([a, c])).toEqual(['e1rm', 'both']);
    // a deleted: b becomes the first log (and its best set); c still a PR over b.
    expect(computePrs([b, c]).map((x) => [x.firstLog, x.prKind])).toEqual([
      [true, 'e1rm'],
      [false, 'both'],
    ]);
  });
});

describe('computePrs: the first day (spec m5-polish)', () => {
  const D1 = '2026-12-01';
  const D2 = '2026-12-03';
  const flags = (sets: PrInputSet[]) => computePrs(sets).map((r) => [r.firstLog, r.prKind]);

  it('gives a warm-up ramp one PR, on the top set', () => {
    expect(
      kinds([set(D1, 20, 10), set(D1, 40, 8), set(D1, 60, 5), set(D1, 80, 3), set(D1, 70, 6)]),
    ).toEqual([null, null, null, 'e1rm', null]);
  });

  it('picks the highest estimate, not the heaviest weight', () => {
    // 100 × 1 → 103.3; 90 × 5 → 105: the 90 wins.
    expect(kinds([set(D1, 100, 1), set(D1, 90, 5)])).toEqual([null, 'e1rm']);
  });

  it('gives ties to the earliest set in PR order', () => {
    expect(kinds([set(D1, 80, 5), set(D1, 80, 5), set(D1, 80, 5)])).toEqual(['e1rm', null, null]);
    // The same estimate from different sets: 60 × 10 and 75 × 2 are both 80.0.
    expect(kinds([set(D1, 60, 10), set(D1, 75, 2)])).toEqual(['e1rm', null]);
    // Input order does not matter: logged time decides.
    const late = set(D1, 80, 5, `${D1}T11:00:00Z`);
    const early = set(D1, 80, 5, `${D1}T09:00:00Z`);
    expect(computePrs([late, early]).map((r) => [r.id, r.prKind])).toEqual([
      [early.id, 'e1rm'],
      [late.id, null],
    ]);
  });

  it('ranks a set past 12 reps by its estimate at 12', () => {
    // The maker's seated cable row, 2027-01-02: the same weight for fewer reps is no PR.
    expect(kinds([set(D1, 60, 15), set(D1, 60, 10)])).toEqual(['e1rm', null]);
    expect(kinds([set(D1, 60, 10), set(D1, 60, 15)])).toEqual([null, 'e1rm']);
    expect(kinds([set(D1, 100, 15), set(D1, 40, 5)])).toEqual(['e1rm', null]);
    // A light high-rep warm-up (20 × 20 ranks 28) loses to the working set.
    expect(kinds([set(D1, 20, 20), set(D1, 60, 5)])).toEqual([null, 'e1rm']);
  });

  it('compares sets past 12 reps by weight, then reps, when none has an estimate', () => {
    expect(kinds([set(D1, 40, 20), set(D1, 50, 15), set(D1, 50, 18), set(D1, 50, 18)])).toEqual([
      null,
      null,
      'e1rm',
      null,
    ]);
  });

  it('picks the most reps when every set is at 0 g (bodyweight)', () => {
    expect(kinds([set(D1, 0, 8), set(D1, 0, 12), set(D1, 0, 10), set(D1, 0, 12)])).toEqual([
      null,
      'reps',
      null,
      null,
    ]);
    // Over 12 reps at 0 g too.
    expect(kinds([set(D1, 0, 30), set(D1, 0, 25)])).toEqual(['reps', null]);
  });

  it('prefers added weight over 0 g sets on a bodyweight exercise', () => {
    expect(kinds([set(D1, 0, 12), set(D1, 10, 5)])).toEqual([null, 'e1rm']);
    expect(kinds([set(D1, 0, 12), set(D1, 10, 15)])).toEqual([null, 'e1rm']);
  });

  it('moves the badge when a heavier set comes later on day 1 (recompute)', () => {
    const a = set(D1, 60, 5);
    const b = set(D1, 80, 5);
    expect(flags([a])).toEqual([[true, 'e1rm']]);
    expect(flags([a, b])).toEqual([
      [true, null],
      [true, 'e1rm'],
    ]);
    // Deleting the top set moves it back.
    expect(flags([a])).toEqual([[true, 'e1rm']]);
  });

  it('keeps day 2 as before: compared with every first-day set', () => {
    const r = computePrs([
      set(D1, 60, 5),
      set(D1, 80, 5),
      set(D2, 70, 5), // below day 1's best at 5 reps
      set(D2, 82.5, 5), // beats it: reps and e1RM
      set(D2, 60, 12), // new rep count, e1RM 84 < 96.25
    ]);
    expect(r.map((x) => [x.firstLog, x.prKind])).toEqual([
      [true, null],
      [true, 'e1rm'],
      [false, null],
      [false, 'both'],
      [false, null],
    ]);
  });
});

describe('computePrs: sets past 12 reps and covered sets, after the first day', () => {
  const D = ['2026-12-01', '2026-12-03', '2026-12-05'] as const;

  it('gives a PR past 12 reps, and none to a lighter-reps set after it', () => {
    const r = computePrs([set(D[0], 50, 10), set(D[1], 60, 15), set(D[1], 60, 10)]);
    expect(r.map((x) => x.prKind)).toEqual(['e1rm', 'e1rm', null]);
    expect(r[1].e1rmG).toBeNull(); // no estimate is shown or stored
  });

  it('counts more reps at the same weight past 12', () => {
    expect(
      kinds([set(D[0], 60, 15), set(D[1], 60, 18), set(D[2], 60, 18), set(D[2], 60, 16)]),
    ).toEqual(['e1rm', 'e1rm', null, null]);
  });

  it('gives none to a light high-rep set', () => {
    expect(kinds([set(D[0], 60, 10), set(D[1], 40, 20)])).toEqual(['e1rm', null]);
  });

  it('gives none when an earlier set had the weight for more reps', () => {
    // 55 is the most at exactly 10 reps, but 60 × 12 came first.
    expect(kinds([set(D[0], 50, 10), set(D[1], 60, 12), set(D[1], 55, 10)])).toEqual([
      'e1rm',
      'e1rm',
      null,
    ]);
  });

  it('never flags a set that an earlier one covers, whatever the history', () => {
    const weights = [0, 20, 40, 42.5, 60];
    const reps = [1, 5, 10, 12, 13, 15, 20];
    let x = 7;
    const pick = <T>(from: readonly T[]) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return from[Math.floor((x / 2147483648) * from.length)]!;
    };
    for (let run = 0; run < 300; run++) {
      const sets = D.flatMap((d) => [1, 2, 3].map(() => set(d, pick(weights), pick(reps))));
      const by = new Map(sets.map((s) => [s.id, s]));
      const out = computePrs(sets);
      out.forEach((r, i) => {
        if (!r.prKind) return;
        const me = by.get(r.id)!;
        const beaten = out
          .slice(0, i)
          .map((o) => by.get(o.id)!)
          .some((o) => o.weightG >= me.weightG && o.reps >= me.reps);
        expect(beaten, JSON.stringify(sets)).toBe(false);
      });
    }
  });
});

describe('badgeSetId', () => {
  it('is the newest record of the day, and the one before it once that is deleted', () => {
    const day = [60, 62.5, 65, 50].map((kg, i) =>
      set('2026-12-03', kg, 5, `2026-12-03T10:0${i}:00Z`),
    );
    const flagged = (sets: PrInputSet[]) =>
      computePrs([set('2026-12-01', 55, 5), ...sets]).filter((r) => !r.firstLog);
    expect(flagged(day).map((r) => r.prKind)).toEqual(['both', 'both', 'both', null]);
    expect(badgeSetId(flagged(day))).toBe(day[2]!.id);
    expect(badgeSetId(flagged(day.slice(0, 2)))).toBe(day[1]!.id);
  });
  it('is nobody without a record', () => {
    expect(badgeSetId([])).toBeUndefined();
    expect(badgeSetId([{ id: 'a', prKind: null }])).toBeUndefined();
  });

  it('over several lifts and days: one each, none without a PR', () => {
    const s = (id: string, exerciseId: string, prKind: 'e1rm' | null, date = '2026-12-14') => ({
      id,
      exerciseId,
      date,
      prKind,
    });
    const sets = [
      s('a', 'bench', 'e1rm'),
      s('b', 'row', null),
      s('c', 'bench', 'e1rm'),
      s('d', 'bench', null),
      s('e', 'bench', 'e1rm', '2026-12-15'),
    ];
    expect([...badgeSetIds(sets)]).toEqual(['c', 'e']);
  });
});
