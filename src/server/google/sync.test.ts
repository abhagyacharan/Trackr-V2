import { describe, expect, it } from 'vitest';
import { nextNightly, nextScheduledSync, syncWindows } from './sync';

describe('syncWindows', () => {
  it('a first sync is the last 30 days in windows of at most 14, end exclusive', () => {
    expect(syncWindows('2026-12-17', null)).toEqual([
      ['2026-11-18', '2026-12-02'],
      ['2026-12-02', '2026-12-16'],
      ['2026-12-16', '2026-12-18'],
    ]);
  });

  it('a sync earlier today fetches yesterday and today', () => {
    expect(syncWindows('2026-01-01', '2026-01-01')).toEqual([['2025-12-31', '2026-01-02']]);
  });

  it('the nightly after last night’s fetches from the day before the last sync', () => {
    expect(syncWindows('2026-12-17', '2026-12-16')).toEqual([['2026-12-15', '2026-12-18']]);
  });

  it('a gap is fetched from the day before the last sync, in windows of 14', () => {
    expect(syncWindows('2026-12-17', '2026-12-10')).toEqual([['2026-12-09', '2026-12-18']]);
    expect(syncWindows('2026-12-17', '2026-11-30')).toEqual([
      ['2026-11-29', '2026-12-13'],
      ['2026-12-13', '2026-12-18'],
    ]);
  });

  it('never fetches more than the last 30 days', () => {
    expect(syncWindows('2026-12-17', '2026-10-01')).toEqual(syncWindows('2026-12-17', null));
    expect(syncWindows('2026-12-17', '2026-11-19')).toEqual(syncWindows('2026-12-17', null));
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

describe('nextScheduledSync', () => {
  const now = new Date('2026-12-17T12:00:00Z');

  it('is the next 03:00 in the zone when access does not end sooner', () => {
    expect(nextScheduledSync('Asia/Tokyo', null, now)).toEqual(new Date('2026-12-17T18:00:00Z'));
    expect(nextScheduledSync('UTC', new Date('2026-12-20T00:00:00Z'), now)).toEqual(
      new Date('2026-12-18T03:00:00Z'),
    );
  });

  it('is when access ends if that is sooner, but never a past end', () => {
    const ends = new Date('2026-12-17T15:00:00Z');
    expect(nextScheduledSync('UTC', ends, now)).toEqual(ends);
    expect(nextScheduledSync('UTC', new Date('2026-12-17T11:00:00Z'), now)).toEqual(
      new Date('2026-12-18T03:00:00Z'),
    );
  });
});
