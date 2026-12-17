import { describe, expect, it } from 'vitest';
import { DeleteAccountInput, emailMatches, UpdatePreferencesInput } from './schema';

describe('UpdatePreferencesInput', () => {
  const ok = (v: unknown) => UpdatePreferencesInput.safeParse(v).success;

  it('takes any one or more of units, time zone and days per week', () => {
    expect(ok({ units: 'lb' })).toBe(true);
    expect(ok({ timeZone: 'Europe/London' })).toBe(true);
    expect(ok({ daysPerWeek: 1 })).toBe(true);
    expect(ok({ daysPerWeek: 7 })).toBe(true);
    expect(ok({ units: 'kg', timeZone: 'Asia/Kolkata', daysPerWeek: 4 })).toBe(true);
  });

  it('refuses nothing to change, bad units, a zone that is not IANA and days outside 1..7', () => {
    expect(ok({})).toBe(false);
    expect(ok({ units: 'st' })).toBe(false);
    expect(ok({ timeZone: 'Mars/Olympus' })).toBe(false);
    expect(ok({ timeZone: '' })).toBe(false);
    expect(ok({ daysPerWeek: 0 })).toBe(false);
    expect(ok({ daysPerWeek: 8 })).toBe(false);
    expect(ok({ daysPerWeek: 2.5 })).toBe(false);
    expect(ok({ daysPerWeek: '3' })).toBe(false);
    expect(ok(null)).toBe(false);
  });
});

describe('emailMatches', () => {
  it('ignores surrounding spaces and case', () => {
    expect(emailMatches('  Lifter@Example.COM ', 'lifter@example.com')).toBe(true);
    expect(emailMatches('lifter@example.com', 'Lifter@example.com')).toBe(true);
  });

  it('refuses another address, a near miss and an empty one', () => {
    expect(emailMatches('lifter@example.co', 'lifter@example.com')).toBe(false);
    expect(emailMatches('other@example.com', 'lifter@example.com')).toBe(false);
    expect(emailMatches('   ', '')).toBe(false);
  });

  it('DeleteAccountInput wants a string', () => {
    expect(DeleteAccountInput.safeParse({ confirmEmail: 'a@b.c' }).success).toBe(true);
    expect(DeleteAccountInput.safeParse({}).success).toBe(false);
    expect(DeleteAccountInput.safeParse({ confirmEmail: 3 }).success).toBe(false);
  });
});
