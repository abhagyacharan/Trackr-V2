import { describe, expect, it } from 'vitest';
import { DeleteAccountInput, emailMatches, isIanaTimeZone, UpdatePreferencesInput } from './schema';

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

describe('isIanaTimeZone', () => {
  it('takes every zone this runtime lists (what TimeZoneSheet offers), and UTC', () => {
    const zones = Intl.supportedValuesOf('timeZone');
    expect(zones.length).toBeGreaterThan(300);
    expect(zones.filter((z) => !isIanaTimeZone(z))).toEqual([]);
    expect(isIanaTimeZone('UTC')).toBe(true);
  });

  it('takes the newer IANA names browsers list, whichever name this runtime prefers', () => {
    for (const z of [
      'Asia/Kolkata',
      'Asia/Calcutta',
      'Europe/Kyiv',
      'America/Nuuk',
      'Pacific/Kanton',
    ]) {
      expect(isIanaTimeZone(z), z).toBe(true);
    }
    expect(isIanaTimeZone('America/Argentina/La_Rioja')).toBe(true);
    expect(isIanaTimeZone('America/Port-au-Prince')).toBe(true);
    expect(isIanaTimeZone('Etc/GMT+5')).toBe(true);
  });

  it('refuses offsets, abbreviations, other spellings and unknown names', () => {
    for (const z of [
      '+05:00',
      '-0800',
      'GMT+5',
      'EST',
      'GMT',
      'EST5EDT',
      'utc',
      'Etc/UTC ',
      'europe/london',
      'Europe/london',
      'Europe/LONDON',
      'EUROPE/LONDON',
      'Mars/Olympus',
      'Europe/London/',
      ' Europe/London',
      '',
    ]) {
      expect(isIanaTimeZone(z), JSON.stringify(z)).toBe(false);
    }
  });

  it('is what UpdatePreferencesInput checks', () => {
    expect(UpdatePreferencesInput.safeParse({ timeZone: 'Asia/Kolkata' }).success).toBe(true);
    expect(UpdatePreferencesInput.safeParse({ timeZone: '+05:30' }).success).toBe(false);
    expect(UpdatePreferencesInput.safeParse({ timeZone: 'europe/london' }).success).toBe(false);
  });
});
