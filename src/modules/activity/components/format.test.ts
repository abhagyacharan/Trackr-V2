import { describe, expect, it } from 'vitest';
import type { ActivityDayDto, ActivityDto } from '../types';
import {
  SYNC_STALE_MS,
  barText,
  chartSummary,
  dayTitle,
  distanceIn,
  distanceUnit,
  formatDistance,
  formatValue,
  hasAnyData,
  metaLine,
  shouldSyncOnOpen,
  syncedLabel,
  xLabel,
} from './format';

const day = (date: string, over: Partial<ActivityDayDto> = {}): ActivityDayDto => ({
  date,
  steps: null,
  activeMinutes: null,
  caloriesKcal: null,
  distanceM: null,
  gym: false,
  lifts: [],
  ...over,
});

function dto(over: Partial<ActivityDto['connection']> = {}, rest: Partial<ActivityDto> = {}) {
  return {
    connection: {
      status: 'active',
      googleEmail: null,
      lastSyncedAt: null,
      accessEndsAt: null,
      lastError: null,
      syncedDays: { count: 0, first: null, last: null },
      ...over,
    },
    units: 'kg',
    today: '2026-12-13',
    days: [],
    avg7: { steps: null, activeMinutes: null, caloriesKcal: null, distanceM: null },
    accessContact: null,
    enabled: true,
    ...rest,
  } satisfies ActivityDto;
}

describe('units', () => {
  it('shows distance in km for kg and in mi for lb, to 0.1', () => {
    expect(distanceUnit('kg')).toBe('km');
    expect(distanceUnit('lb')).toBe('mi');
    expect(distanceIn(6_140, 'kg')).toBe(6.1);
    expect(distanceIn(6_140, 'lb')).toBe(3.8);
    expect(formatDistance(6_000, 'kg')).toBe('6.0');
    expect(formatDistance(12_345_000, 'kg')).toBe('12,345.0');
  });

  it('groups whole numbers and says "–" for no data', () => {
    expect(formatValue('steps', 8412, 'kg')).toBe('8,412');
    expect(formatValue('caloriesKcal', 2384, 'lb')).toBe('2,384');
    expect(formatValue('activeMinutes', 0, 'kg')).toBe('0');
    expect(formatValue('steps', null, 'kg')).toBe('–');
    expect(formatValue('distanceM', 8_400, 'kg')).toBe('8.4');
  });
});

describe('hasAnyData', () => {
  it('is false only when every value of every day is null', () => {
    expect(hasAnyData([day('2026-12-12'), day('2026-12-13')])).toBe(false);
    expect(hasAnyData([day('2026-12-12'), day('2026-12-13', { activeMinutes: 0 })])).toBe(true);
  });
});

describe('sync times', () => {
  it('says the time for a sync today and the day for an older one', () => {
    const now = new Date(2026, 11, 13, 19, 0);
    expect(syncedLabel(new Date(2026, 11, 13, 18, 20).toISOString(), now)).toBe('18:20');
    expect(syncedLabel(new Date(2026, 11, 11, 9, 5).toISOString(), now)).toBe('Fri 11 Dec');
  });

  it('heads the screen with the sync in words', () => {
    const now = new Date(2026, 11, 13, 19, 0);
    const at = new Date(2026, 11, 13, 18, 20).toISOString();
    expect(metaLine(dto({ lastSyncedAt: at }), now)).toBe('Fitbit · synced 18:20');
    expect(metaLine(dto({ lastSyncedAt: at, lastError: 'rate_limited' }), now)).toBe(
      'Synced 18:20',
    );
    expect(
      metaLine(
        dto({ status: 'expired', lastSyncedAt: new Date(2026, 11, 11, 8).toISOString() }),
        now,
      ),
    ).toBe('Synced Fri 11 Dec');
    expect(metaLine(dto({ status: 'none' }), now)).toBe('');
    expect(metaLine(dto(), now)).toBe('Fitbit · not synced yet');
  });
});

describe('shouldSyncOnOpen', () => {
  const now = Date.parse('2026-12-13T18:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it('syncs when never synced, or when the last sync is over an hour old', () => {
    expect(shouldSyncOnOpen(dto({ lastSyncedAt: null }), now)).toBe(true);
    expect(shouldSyncOnOpen(dto({ lastSyncedAt: ago(SYNC_STALE_MS + 1000) }), now)).toBe(true);
    expect(
      shouldSyncOnOpen(dto({ status: 'error', lastSyncedAt: ago(2 * SYNC_STALE_MS) }), now),
    ).toBe(true);
  });

  it('does not sync under an hour, when not connected, expired, or not set up', () => {
    expect(shouldSyncOnOpen(dto({ lastSyncedAt: ago(30 * 60_000) }), now)).toBe(false);
    expect(shouldSyncOnOpen(dto({ status: 'none' }), now)).toBe(false);
    expect(shouldSyncOnOpen(dto({ status: 'expired', lastSyncedAt: null }), now)).toBe(false);
    expect(shouldSyncOnOpen(dto({}, { enabled: false }), now)).toBe(false);
  });
});

describe('chart words', () => {
  it('labels a week by day letter and a month every 7th day back from today', () => {
    expect(xLabel('2026-12-07', 0, 7)).toBe('M');
    expect(xLabel('2026-12-13', 6, 7)).toBe('S');
    expect(xLabel('2026-12-13', 29, 30)).toBe('13 Dec');
    expect(xLabel('2026-12-06', 22, 30)).toBe('6 Dec');
    expect(xLabel('2026-12-12', 28, 30)).toBe('');
  });

  it('titles the chosen day', () => {
    expect(dayTitle('2026-12-13', '2026-12-13')).toBe('Today so far');
    expect(dayTitle('2026-12-10', '2026-12-13')).toBe('Thursday 10 December');
  });

  it('summarises the chart and each bar for screen readers', () => {
    const days = [
      day('2026-12-07', { steps: 9210, gym: true }),
      day('2026-12-08', { steps: 6120 }),
      day('2026-12-10', { steps: 11204, gym: true }),
    ];
    expect(chartSummary('steps', days, 7521)).toBe(
      'Steps per day for 3 days, 7-day average 7,521 steps. Gym days: Monday and Thursday.',
    );
    expect(chartSummary('activeMinutes', [day('2026-12-08')], null)).toBe(
      'Active minutes per day for 1 day. No gym days.',
    );
    expect(barText(days[2], 'steps', '2026-12-13')).toBe(
      'Thursday 10 December: 11,204 steps, gym day',
    );
    expect(barText(day('2026-12-13'), 'caloriesKcal', '2026-12-13')).toBe('Today: no data');
  });
});
