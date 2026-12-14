import { describe, expect, it } from 'vitest';
import { dayToRecord, nextUp, type NextUpDay } from './next-up';

const day = (id: string, isRest = false): NextUpDay => ({ id, isRest });
// Push, Pull, Legs, Rest, Upper, Lower
const SPLIT = [
  day('push'),
  day('pull'),
  day('legs'),
  day('rest', true),
  day('upper'),
  day('lower'),
];

const base = { days: SPLIT, chosenDayId: null, trainedToday: false, last: null };

describe('nextUp', () => {
  it('is null with no split', () => {
    expect(nextUp({ ...base, days: [], date: '2026-12-14' })).toBeNull();
  });

  it('is Day 1 with no history', () => {
    expect(nextUp({ ...base, date: '2026-12-14' })).toEqual({
      dayId: 'push',
      isRest: false,
      trainAnyway: null,
    });
  });

  it('is the day after the last day trained, however many days were skipped', () => {
    const last = { date: '2026-12-01', splitDayId: 'push' };
    expect(nextUp({ ...base, last, date: '2026-12-02' })?.dayId).toBe('pull');
    expect(nextUp({ ...base, last, date: '2026-12-14' })?.dayId).toBe('pull');
  });

  it('wraps after the last entry', () => {
    const last = { date: '2026-12-01', splitDayId: 'lower' };
    expect(nextUp({ ...base, last, date: '2026-12-02' })?.dayId).toBe('push');
  });

  it('shows Rest the day after training, with the Train anyway day', () => {
    const last = { date: '2026-12-14', splitDayId: 'legs' }; // Monday
    expect(nextUp({ ...base, last, date: '2026-12-15' })).toEqual({
      dayId: 'rest',
      isRest: true,
      trainAnyway: 'upper',
    });
  });

  it('skips the Rest entry once a full day has passed', () => {
    const last = { date: '2026-12-14', splitDayId: 'legs' };
    expect(nextUp({ ...base, last, date: '2026-12-16' })?.dayId).toBe('upper');
    expect(nextUp({ ...base, last, date: '2026-12-30' })?.dayId).toBe('upper');
  });

  it('takes one full day per Rest entry when they are in a row', () => {
    const days = [day('a'), day('r1', true), day('r2', true), day('b')];
    const last = { date: '2026-12-14', splitDayId: 'a' };
    expect(nextUp({ ...base, days, last, date: '2026-12-15' })?.dayId).toBe('r1');
    expect(nextUp({ ...base, days, last, date: '2026-12-16' })?.dayId).toBe('r2');
    expect(nextUp({ ...base, days, last, date: '2026-12-17' })?.dayId).toBe('b');
  });

  it('shows the chosen day for the date', () => {
    const last = { date: '2026-12-14', splitDayId: 'push' };
    expect(nextUp({ ...base, last, chosenDayId: 'legs', date: '2026-12-15' })).toEqual({
      dayId: 'legs',
      isRest: false,
      trainAnyway: null,
    });
  });

  it('ignores a chosen or last day that is no longer in the split', () => {
    expect(nextUp({ ...base, chosenDayId: 'gone', date: '2026-12-15' })?.dayId).toBe('push');
    const last = { date: '2026-12-14', splitDayId: 'gone' };
    expect(nextUp({ ...base, last, date: '2026-12-15' })?.dayId).toBe('push');
  });

  it('keeps the day trained today (lock), even when history would say otherwise', () => {
    const last = { date: '2026-12-14', splitDayId: 'push' };
    expect(
      nextUp({ ...base, last, chosenDayId: 'upper', trainedToday: true, date: '2026-12-15' })
        ?.dayId,
    ).toBe('upper');
  });

  it('skips the Rest entry when you trained on a rest day', () => {
    const last = { date: '2026-12-14', splitDayId: 'legs' };
    expect(nextUp({ ...base, last, trainedToday: true, date: '2026-12-15' })).toEqual({
      dayId: 'upper',
      isRest: false,
      trainAnyway: null,
    });
  });

  it('copes with an all-Rest split', () => {
    const days = [day('r1', true), day('r2', true)];
    expect(nextUp({ ...base, days, date: '2026-12-14' })).toEqual({
      dayId: 'r1',
      isRest: true,
      trainAnyway: null,
    });
    const last = { date: '2026-12-01', splitDayId: 'r1' };
    expect(nextUp({ ...base, days, last, date: '2026-12-14' })?.isRest).toBe(true);
  });
});

describe('dayToRecord', () => {
  it('records next up, or the Train anyway day on a Rest entry', () => {
    expect(dayToRecord({ days: SPLIT, last: null, date: '2026-12-14' })).toBe('push');
    const last = { date: '2026-12-14', splitDayId: 'legs' };
    expect(dayToRecord({ days: SPLIT, last, date: '2026-12-15' })).toBe('upper');
    expect(dayToRecord({ days: [], last: null, date: '2026-12-15' })).toBeNull();
    expect(dayToRecord({ days: [day('r', true)], last: null, date: '2026-12-15' })).toBeNull();
  });
});
