import { describe, expect, it } from 'vitest';
import { nextNightly, syncWindows } from './sync';

describe('syncWindows', () => {
  it('a full sync is the last 30 days in windows of at most 14, end exclusive', () => {
    expect(syncWindows('2026-12-17', true)).toEqual([
      ['2026-11-18', '2026-12-02'],
      ['2026-12-02', '2026-12-16'],
      ['2026-12-16', '2026-12-18'],
    ]);
  });

  it('otherwise yesterday and today', () => {
    expect(syncWindows('2026-01-01', false)).toEqual([['2025-12-31', '2026-01-02']]);
  });
});

describe('nextNightly', () => {
  it('is today’s 03:00 before it, tomorrow’s after it', () => {
    expect(nextNightly('UTC', new Date('2026-12-17T02:59:00Z'))).toEqual(
      new Date('2026-12-17T03:00:00Z'),
    );
    expect(nextNightly('UTC', new Date('2026-12-17T03:00:00Z'))).toEqual(
      new Date('2026-12-18T03:00:00Z'),
    );
  });

  it('reads 03:00 in the profile’s time zone, across DST', () => {
    // New York: EST (UTC−5) in December.
    expect(nextNightly('America/New_York', new Date('2026-12-17T12:00:00Z'))).toEqual(
      new Date('2026-12-18T08:00:00Z'),
    );
    // The night clocks go forward (8 March 2026): 03:00 EDT is 07:00Z.
    expect(nextNightly('America/New_York', new Date('2026-03-08T05:00:00Z'))).toEqual(
      new Date('2026-03-08T07:00:00Z'),
    );
    expect(nextNightly('Asia/Kolkata', new Date('2026-12-17T20:00:00Z'))).toEqual(
      new Date('2026-12-17T21:30:00Z'),
    );
  });
});
