import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isAcceptedDate, isIsoDate, todayIn } from './dates';

describe('isIsoDate', () => {
  it('accepts real dates only', () => {
    expect(isIsoDate('2026-12-14')).toBe(true);
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-1-01')).toBe(false);
    expect(isIsoDate('2026-12-14T00:00')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });
});

describe('addDays and daysBetween', () => {
  it('cross months, years and DST changes without drift', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-12-14', '2026-12-16')).toBe(2);
    expect(daysBetween('2026-12-16', '2026-12-14')).toBe(-2);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
});

describe('todayIn', () => {
  it('reads the date in the time zone', () => {
    const now = new Date('2026-12-14T23:30:00Z');
    expect(todayIn('UTC', now)).toBe('2026-12-14');
    expect(todayIn('Asia/Kolkata', now)).toBe('2026-12-15');
    expect(todayIn('America/Los_Angeles', now)).toBe('2026-12-14');
  });
});

describe('isAcceptedDate', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  it('accepts 2000-01-01 through today + 1 in the profile time zone', () => {
    expect(isAcceptedDate('2000-01-01', 'UTC', now)).toBe(true);
    expect(isAcceptedDate('1999-12-31', 'UTC', now)).toBe(false);
    expect(isAcceptedDate('2026-12-14', 'UTC', now)).toBe(true);
    expect(isAcceptedDate('2026-12-15', 'UTC', now)).toBe(true);
    expect(isAcceptedDate('2026-12-16', 'UTC', now)).toBe(false);
    expect(isAcceptedDate('2026-12-16', 'Pacific/Kiritimati', now)).toBe(true);
    expect(isAcceptedDate('not-a-date', 'UTC', now)).toBe(false);
  });
});
