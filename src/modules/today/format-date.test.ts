import { describe, expect, it } from 'vitest';
import { formatDay, formatTodayDate } from './format-date';

describe('formatTodayDate', () => {
  // 23:30 UTC on Mon 14 Dec 2026: already Tue 15 Dec in Auckland, still Mon 14 in London and LA
  const now = new Date('2026-12-14T23:30:00Z');

  it('prints the short and long forms of the prototypes', () => {
    expect(formatTodayDate(now, 'Europe/London')).toEqual({
      short: 'Mon 14 Dec',
      long: 'Monday 14 December',
    });
  });

  it('moves to the next day east of UTC', () => {
    expect(formatTodayDate(now, 'Pacific/Auckland')).toEqual({
      short: 'Tue 15 Dec',
      long: 'Tuesday 15 December',
    });
  });

  it('stays on the same day west of UTC, and earlier in the day', () => {
    expect(formatTodayDate(now, 'America/Los_Angeles').short).toBe('Mon 14 Dec');
    expect(formatTodayDate(new Date('2026-12-14T03:00:00Z'), 'America/Los_Angeles').short).toBe(
      'Sun 13 Dec',
    );
  });

  it('follows summer time', () => {
    expect(formatTodayDate(new Date('2026-06-30T23:30:00Z'), 'Europe/London').short).toBe(
      'Wed 1 Jul',
    );
  });
});

describe('formatDay', () => {
  it('prints a floating date in the short and long forms', () => {
    expect(formatDay('2026-11-30')).toBe('Mon 30 Nov');
    expect(formatDay('2026-11-30', 'long')).toBe('Monday 30 November');
  });

  it('adds the year when it is not the current one', () => {
    expect(formatDay('2025-11-30', 'short', '2026-12-14')).toBe('Sun 30 Nov 2025');
    expect(formatDay('2026-11-30', 'short', '2026-12-14')).toBe('Mon 30 Nov');
  });

  it('leaves anything that is not a date as it is', () => {
    expect(formatDay('soon')).toBe('soon');
  });
});
