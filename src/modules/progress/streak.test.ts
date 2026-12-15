import { describe, expect, it } from 'vitest';
import { addDays, todayIn } from '@/modules/today/dates';
import { computeStreak, streakFromWeek, weekOf, weekStart } from './streak';

// 2026-12-14 is a Monday.
const MON = '2026-12-14';
const d = (n: number) => addDays(MON, n);
/** `n` gym days (Mon, Tue, ...) in the week starting `monday`. */
const week = (monday: string, n: number) => Array.from({ length: n }, (_, i) => addDays(monday, i));

describe('weekStart', () => {
  it('is the Monday of the ISO week', () => {
    expect(weekStart(MON)).toBe(MON);
    expect(weekStart(d(6))).toBe(MON); // Sunday
    expect(weekStart(d(7))).toBe(d(7));
    expect(weekStart(d(-1))).toBe(d(-7));
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across a year
  });
});

describe('computeStreak', () => {
  it('is zero for an empty history, with this week as now', () => {
    const s = computeStreak({ gymDates: [], today: d(2), target: 3 });
    expect(s).toEqual({
      weeks: 0,
      target: 3,
      thisWeek: {
        start: MON,
        done: 0,
        days: [false, false, false, false, false, false, false],
        todayIndex: 2,
      },
      last8: [
        ...[7, 6, 5, 4, 3, 2, 1].map((k) => ({ start: d(-7 * k), state: 'missed' })),
        { start: MON, state: 'now' },
      ],
    });
  });

  it('counts met weeks in a row; the current week never breaks it', () => {
    const gymDates = [...week(d(-14), 3), ...week(d(-7), 3)];
    const s = computeStreak({ gymDates, today: d(3), target: 3 });
    expect(s.weeks).toBe(2);
    expect(s.thisWeek.done).toBe(0);
    expect(s.last8.map((w) => w.state)).toEqual([
      'missed',
      'missed',
      'missed',
      'missed',
      'missed',
      'met',
      'met',
      'now',
    ]);
  });

  it('adds the current week once it is met', () => {
    const gymDates = [...week(d(-7), 3), d(0), d(2)];
    expect(computeStreak({ gymDates, today: d(2), target: 3 }).weeks).toBe(1);
    const s = computeStreak({ gymDates: [...gymDates, d(4)], today: d(4), target: 3 });
    expect(s.weeks).toBe(2);
    expect(s.thisWeek).toEqual({
      start: MON,
      done: 3,
      days: [true, false, true, false, true, false, false],
      todayIndex: 4,
    });
  });

  it('a missed week in the middle resets the streak', () => {
    const gymDates = [
      ...week(d(-28), 3),
      ...week(d(-21), 3),
      ...week(d(-14), 2),
      ...week(d(-7), 4),
    ];
    const s = computeStreak({ gymDates, today: d(0), target: 3 });
    expect(s.weeks).toBe(1);
    expect(s.last8.slice(3).map((w) => w.state)).toEqual(['met', 'met', 'missed', 'met', 'now']);
  });

  it('a week with no gym days before this one ends the streak at zero', () => {
    const gymDates = [...week(d(-14), 3), d(0), d(1), d(2)];
    expect(computeStreak({ gymDates, today: d(2), target: 3 }).weeks).toBe(1);
  });

  it('counts a date once, however many sets it has', () => {
    const gymDates = [d(-7), d(-7), d(-7), d(-6)];
    expect(computeStreak({ gymDates, today: d(0), target: 3 }).weeks).toBe(0);
    expect(computeStreak({ gymDates, today: d(0), target: 2 }).weeks).toBe(1);
  });

  it('uses the current target for every week', () => {
    const gymDates = [...week(d(-14), 2), ...week(d(-7), 4)];
    expect(computeStreak({ gymDates, today: d(0), target: 2 }).weeks).toBe(2);
    expect(computeStreak({ gymDates, today: d(0), target: 4 }).weeks).toBe(1);
    expect(computeStreak({ gymDates, today: d(0), target: 5 }).weeks).toBe(0);
  });

  it('keeps more than 8 weeks of streak while last8 shows 7 + now', () => {
    const gymDates = Array.from({ length: 12 }, (_, i) => week(d(-7 * (i + 1)), 1)).flat();
    const s = computeStreak({ gymDates, today: d(0), target: 1 });
    expect(s.weeks).toBe(12);
    expect(s.last8.map((w) => w.state)).toEqual([...Array(7).fill('met'), 'now']);
  });

  it('turns over on Monday in Pacific/Auckland (ahead of UTC)', () => {
    // 2026-12-13 12:30 UTC is Sunday in UTC but Monday 01:30 on 14 Dec in Auckland (NZDT).
    const now = new Date('2026-12-13T12:30:00Z');
    const today = todayIn('Pacific/Auckland', now);
    expect(today).toBe(MON);
    const gymDates = [d(-6), d(-1)]; // Tuesday and Sunday of last week there
    const s = computeStreak({ gymDates, today, target: 2 });
    expect(s.thisWeek).toMatchObject({ start: MON, done: 0, todayIndex: 0 });
    expect(s.weeks).toBe(1);
    // In UTC it is still Sunday: the same dates are this (unmet) week.
    const utc = computeStreak({ gymDates, today: todayIn('UTC', now), target: 2 });
    expect(utc.thisWeek).toMatchObject({ start: d(-7), done: 2, todayIndex: 6 });
    expect(utc.weeks).toBe(1);
    expect(utc.last8.at(-2)!.state).toBe('missed');
  });

  it('turns over on Monday in America/Los_Angeles (behind UTC)', () => {
    // 2026-12-14 07:30 UTC is Monday in UTC but Sunday 23:30 on 13 Dec in Los Angeles (PST).
    const now = new Date('2026-12-14T07:30:00Z');
    const sunday = todayIn('America/Los_Angeles', now);
    expect(sunday).toBe(d(-1));
    const s = computeStreak({ gymDates: [d(-1)], today: sunday, target: 1 });
    expect(s.thisWeek).toMatchObject({ start: d(-7), done: 1, todayIndex: 6 });
    expect(s.weeks).toBe(1);
    // Half an hour later it is Monday there: last week is met, this one is new.
    const monday = todayIn('America/Los_Angeles', new Date('2026-12-14T08:30:00Z'));
    expect(monday).toBe(MON);
    const next = computeStreak({ gymDates: [d(-1)], today: monday, target: 1 });
    expect(next.thisWeek).toMatchObject({ start: MON, done: 0, todayIndex: 0 });
    expect(next.weeks).toBe(1);
  });

  it('counts a date ahead of today in this week (time-zone slack), not one next week', () => {
    const s = computeStreak({ gymDates: [d(6), d(7)], today: d(5), target: 1 });
    expect(s.thisWeek.done).toBe(1);
    expect(s.thisWeek.days[6]).toBe(true);
  });
});

describe('weekOf and streakFromWeek (client rebuild)', () => {
  const history = [...week(d(-21), 3), ...week(d(-14), 3), ...week(d(-7), 3), d(0)];

  it('weekOf gives this week’s dates and the run before it', () => {
    expect(weekOf({ gymDates: history, today: d(1), target: 3 })).toEqual({
      start: MON,
      gymDates: [d(0)],
      streakBefore: 3,
    });
  });

  it('rebuilds the same weeks and thisWeek as computeStreak', () => {
    const today = d(1);
    const w = weekOf({ gymDates: history, today, target: 3 });
    const full = computeStreak({ gymDates: history, today, target: 3 });
    const rebuilt = streakFromWeek(w, 3, today);
    expect(rebuilt.weeks).toBe(full.weeks);
    expect(rebuilt.thisWeek).toEqual(full.thisWeek);
    // Without `before`, the weeks before the run read missed; with it, last8 is exact.
    expect(rebuilt.last8).toEqual(full.last8);
    expect(
      streakFromWeek(
        w,
        3,
        today,
        full.last8.slice(0, 7).map((x) => x.state),
      ),
    ).toEqual(full);
  });

  it('updates at once when a set is logged offline', () => {
    const w = weekOf({ gymDates: history, today: d(2), target: 3 });
    expect(streakFromWeek(w, 3, d(2)).weeks).toBe(3);
    const logged = { ...w, gymDates: [...w.gymDates, d(1), d(2)] };
    const s = streakFromWeek(logged, 3, d(2));
    expect(s.weeks).toBe(4);
    expect(s.thisWeek.done).toBe(3);
  });

  it('rolls finished weeks into the streak when a Monday passed offline', () => {
    const w = weekOf({ gymDates: history, today: d(1), target: 1 });
    // Last bootstrap on Tuesday with one gym day; now it is next Wednesday.
    const met = streakFromWeek(w, 1, d(9));
    expect(met.weeks).toBe(4);
    expect(met.thisWeek).toMatchObject({ start: d(7), done: 0, todayIndex: 2 });
    expect(met.last8.at(-2)).toEqual({ start: MON, state: 'met' });
    // Not met at target 2: the streak resets.
    expect(streakFromWeek(w, 2, d(9)).weeks).toBe(0);
    // Two Mondays later: the empty week between breaks it.
    expect(streakFromWeek(w, 1, d(16)).weeks).toBe(0);
  });
});
