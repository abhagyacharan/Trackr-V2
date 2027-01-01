import { describe, expect, it, vi } from 'vitest';
import {
  HealthParseError,
  parseActiveCalories,
  parseHeartRate,
  parseHrv,
  parseRestingHr,
  parseSleep,
} from './health';

// Shapes from developers.google.com/health (dataTypes sleep, daily-resting-heart-rate,
// daily-heart-rate-variability; read 2026-12-18): `{ dataPoints: [{ name, dataSource, <type> }],
// nextPageToken }`, int64 values as strings, UTC offsets as protobuf Durations ("19800s").

const dataSource = { device: { manufacturer: 'Google', displayName: 'Fitbit Air' } };

type Session = {
  start: string;
  end: string;
  startOffset?: string;
  endOffset?: string;
  main?: boolean;
  asleep?: string | number;
  inPeriod?: string | number;
  stages?: { type: string; minutes: string | number; count?: string }[];
  noSummary?: boolean;
  noMetadata?: boolean;
};

const sleepPoint = (s: Session, i = 0) => ({
  name: `users/me/dataTypes/sleep/dataPoints/${i}`,
  dataSource,
  sleep: {
    interval: {
      startTime: s.start,
      ...(s.startOffset ? { startUtcOffset: s.startOffset } : {}),
      endTime: s.end,
      ...(s.endOffset ? { endUtcOffset: s.endOffset } : {}),
    },
    type: 'STAGES',
    stages: [{ startTime: s.start, endTime: s.end, type: 'LIGHT' }],
    ...(s.noMetadata ? {} : { metadata: { mainSleep: s.main ?? true, processed: true } }),
    ...(s.noSummary
      ? {}
      : {
          summary: {
            ...(s.inPeriod != null ? { minutesInSleepPeriod: s.inPeriod } : {}),
            ...(s.asleep != null ? { minutesAsleep: s.asleep } : {}),
            minutesAwake: '41',
            minutesToFallAsleep: '6',
            ...(s.stages ? { stagesSummary: s.stages } : {}),
          },
        }),
  },
});

const sleepResponse = (sessions: Session[]) => ({
  dataPoints: sessions.map(sleepPoint),
  nextPageToken: '',
});

const STAGES = [
  { type: 'LIGHT', minutes: '231', count: '28' },
  { type: 'DEEP', minutes: '78', count: '4' },
  { type: 'REM', minutes: '103', count: '6' },
  { type: 'AWAKE', minutes: '41', count: '27' },
];

describe('parseSleep', () => {
  it('counts points that do not fit the shape to onSkip (naps are not counted)', () => {
    const night = {
      start: '2026-12-16T22:00:00Z',
      end: '2026-12-17T06:00:00Z',
      asleep: '420',
      inPeriod: '480',
    };
    const json = {
      dataPoints: [
        sleepPoint(night),
        sleepPoint({
          ...night,
          start: '2026-12-17T13:00:00Z',
          end: '2026-12-17T14:00:00Z',
          main: false,
        }),
        { sleep: { interval: { startTime: '2026-12-16T22:00:00Z' } } },
        { sleep: { interval: { endTime: 'yesterday' } } },
        { steps: { count: '10' } },
      ],
    };
    const onSkip = vi.fn();
    expect(Object.keys(parseSleep(json, 'UTC', onSkip))).toEqual(['2026-12-17']);
    expect(onSkip.mock.calls).toEqual([[3]]);
  });

  it('reads a night in +05:30: int64 strings, stages, times; keyed by the local wake date', () => {
    // 23:10 IST on 16 Dec → 06:52 IST on 17 Dec; in UTC both are on 16 Dec.
    const json = sleepResponse([
      {
        start: '2026-12-16T17:40:00Z',
        startOffset: '19800s',
        end: '2026-12-17T01:22:00Z',
        endOffset: '19800s',
        asleep: '412',
        inPeriod: '462',
        stages: STAGES,
      },
    ]);
    expect(parseSleep(json, 'UTC')).toEqual({
      '2026-12-17': {
        sleepMin: 412,
        inBedMin: 462,
        lightMin: 231,
        deepMin: 78,
        remMin: 103,
        awakeMin: 41,
        sleepStart: '2026-12-16T17:40:00.000Z',
        sleepEnd: '2026-12-17T01:22:00.000Z',
      },
    });
  });

  it('keys a night in -08:00 by its local wake date, not the UTC one', () => {
    // 22:30 PST on 16 Dec → 06:15 PST on 17 Dec, which is 14:15 UTC on 17 Dec.
    // And a short night that ends 23:50 PST on 17 Dec, which is already 18 Dec in UTC.
    const json = sleepResponse([
      {
        start: '2026-12-17T06:30:00Z',
        startOffset: '-28800s',
        end: '2026-12-17T14:15:00Z',
        endOffset: '-28800s',
        asleep: 420,
        inPeriod: 465,
      },
      {
        start: '2026-12-18T04:00:00Z',
        end: '2026-12-18T07:50:00Z',
        endOffset: '-28800s',
        asleep: '200',
        inPeriod: '230',
      },
    ]);
    const out = parseSleep(json, 'Pacific/Kiritimati');
    expect(Object.keys(out)).toEqual(['2026-12-17']);
    // Both end on 17 Dec local and both are main: the longer one wins.
    expect(out['2026-12-17']!.sleepMin).toBe(420);
    expect(out['2026-12-17']!.sleepEnd).toBe('2026-12-17T14:15:00.000Z');
  });

  it('uses the profile time zone when the session carries no end offset', () => {
    const json = sleepResponse([
      { start: '2026-12-16T17:40:00Z', end: '2026-12-17T01:22:00Z', asleep: '400' },
    ]);
    expect(Object.keys(parseSleep(json, 'Asia/Kolkata'))).toEqual(['2026-12-17']);
    // 01:22 UTC on 17 Dec is 17:22 on 16 Dec in Los Angeles.
    expect(Object.keys(parseSleep(json, 'America/Los_Angeles'))).toEqual(['2026-12-16']);
  });

  it('accepts ±HH:MM and numeric offsets as well as Durations', () => {
    const base = { start: '2026-12-16T17:40:00Z', end: '2026-12-17T20:00:00Z', asleep: '400' };
    const viaColon = sleepResponse([{ ...base, endOffset: '+05:30' }]);
    expect(Object.keys(parseSleep(viaColon, 'UTC'))).toEqual(['2026-12-18']);
    const numeric = {
      dataPoints: [
        {
          sleep: {
            interval: { startTime: base.start, endTime: base.end, endUtcOffset: -28800 },
            metadata: { mainSleep: true },
            summary: { minutesAsleep: '400' },
          },
        },
      ],
    };
    expect(Object.keys(parseSleep(numeric, 'Asia/Tokyo'))).toEqual(['2026-12-17']);
  });

  it('takes the main sleep over a longer nap; a date with only a nap gets no entry', () => {
    const json = sleepResponse([
      // main night ending 17 Dec 06:30 UTC
      {
        start: '2026-12-16T23:00:00Z',
        end: '2026-12-17T06:30:00Z',
        endOffset: '0s',
        asleep: '400',
        inPeriod: '450',
      },
      // a long afternoon "nap" the same day, marked not main
      {
        start: '2026-12-17T08:00:00Z',
        end: '2026-12-17T16:00:00Z',
        endOffset: '0s',
        main: false,
        asleep: '460',
        inPeriod: '480',
      },
      // only a nap on 18 Dec
      {
        start: '2026-12-18T13:00:00Z',
        end: '2026-12-18T13:40:00Z',
        endOffset: '0s',
        main: false,
        asleep: '35',
        inPeriod: '40',
      },
    ]);
    const out = parseSleep(json, 'UTC');
    expect(Object.keys(out)).toEqual(['2026-12-17']);
    expect(out['2026-12-17']).toMatchObject({ sleepMin: 400, inBedMin: 450 });
  });

  it('prefers a session marked main even when an unmarked one is longer', () => {
    const json = sleepResponse([
      {
        start: '2026-12-17T08:00:00Z',
        end: '2026-12-17T18:00:00Z',
        endOffset: '0s',
        noMetadata: true,
        asleep: '580',
      },
      {
        start: '2026-12-16T23:00:00Z',
        end: '2026-12-17T06:00:00Z',
        endOffset: '0s',
        asleep: '390',
      },
    ]);
    expect(parseSleep(json, 'UTC')['2026-12-17']!.sleepMin).toBe(390);
  });

  it('falls back to the longest session when none is marked main', () => {
    const json = sleepResponse([
      {
        start: '2026-12-17T13:00:00Z',
        end: '2026-12-17T14:00:00Z',
        endOffset: '0s',
        noMetadata: true,
        asleep: '55',
      },
      {
        start: '2026-12-16T22:00:00Z',
        end: '2026-12-17T05:30:00Z',
        endOffset: '0s',
        noMetadata: true,
        asleep: '410',
      },
      {
        start: '2026-12-17T16:00:00Z',
        end: '2026-12-17T16:20:00Z',
        endOffset: '0s',
        noMetadata: true,
        asleep: '18',
      },
    ]);
    expect(parseSleep(json, 'UTC')).toEqual({
      '2026-12-17': expect.objectContaining({
        sleepMin: 410,
        sleepStart: '2026-12-16T22:00:00.000Z',
      }),
    });
  });

  it('gives null for summary fields and stages Google left out (never 0)', () => {
    const json = sleepResponse([
      {
        start: '2026-12-16T23:00:00Z',
        end: '2026-12-17T06:00:00Z',
        endOffset: '0s',
        asleep: '380',
        // a "classic" night: no stage breakdown
      },
      {
        start: '2026-12-17T23:00:00Z',
        end: '2026-12-18T06:00:00Z',
        endOffset: '0s',
        noSummary: true,
      },
      {
        start: '2026-12-18T23:00:00Z',
        end: '2026-12-19T06:00:00Z',
        endOffset: '0s',
        inPeriod: '420',
        stages: [
          { type: 'deep', minutes: 60 },
          { type: 'DEEP', minutes: '5' },
          { type: 'ASLEEP', minutes: '300' },
        ],
      },
    ]);
    const out = parseSleep(json, 'UTC');
    expect(out['2026-12-17']).toEqual({
      sleepMin: 380,
      inBedMin: null,
      lightMin: null,
      deepMin: null,
      remMin: null,
      awakeMin: null,
      sleepStart: '2026-12-16T23:00:00.000Z',
      sleepEnd: '2026-12-17T06:00:00.000Z',
    });
    expect(out['2026-12-18']).toMatchObject({ sleepMin: null, inBedMin: null, deepMin: null });
    expect(out['2026-12-19']).toMatchObject({
      sleepMin: null,
      inBedMin: 420,
      deepMin: 65,
      lightMin: null,
    });
  });

  it('reads nanosecond timestamps', () => {
    const json = sleepResponse([
      {
        start: '2026-12-16T23:00:00.123456789Z',
        end: '2026-12-17T06:00:00.987654321Z',
        endOffset: '0s',
        asleep: '400',
      },
    ]);
    expect(parseSleep(json, 'UTC')['2026-12-17']).toMatchObject({
      sleepStart: '2026-12-16T23:00:00.123Z',
      sleepEnd: '2026-12-17T06:00:00.987Z',
    });
  });

  it('skips malformed points and keeps the rest', () => {
    const good = sleepPoint({
      start: '2026-12-16T23:00:00Z',
      end: '2026-12-17T06:00:00Z',
      endOffset: '0s',
      asleep: '400',
      stages: [{ type: 'REM', minutes: 'lots' }, ...STAGES.slice(1, 2)],
    });
    const json = {
      dataPoints: [
        null,
        'x',
        { name: 'no sleep field' },
        { sleep: { interval: { startTime: '2026-12-15T23:00:00Z' } } }, // no end
        { sleep: { interval: { endTime: 'yesterday' } } },
        {
          sleep: {
            interval: { endTime: '2026-12-16T06:00:00Z', endUtcOffset: 'soon' },
            metadata: { mainSleep: 'yes' },
            summary: { minutesAsleep: '-5' },
          },
        },
        good,
      ],
    };
    const out = parseSleep(json, 'UTC');
    // the odd offset falls back to the time zone; the bad numbers read as null
    expect(out['2026-12-16']).toMatchObject({ sleepMin: null, sleepStart: null });
    expect(out['2026-12-17']).toMatchObject({ sleepMin: 400, remMin: null, deepMin: 78 });
    expect(Object.keys(out)).toEqual(['2026-12-16', '2026-12-17']);
  });

  it('is empty when Google leaves dataPoints out; refuses a response that is not an object', () => {
    expect(parseSleep({}, 'UTC')).toEqual({});
    expect(parseSleep({ nextPageToken: '' }, 'UTC')).toEqual({});
    expect(() => parseSleep(null, 'UTC')).toThrow(HealthParseError);
    expect(() => parseSleep({ dataPoints: 'none' }, 'UTC')).toThrow(HealthParseError);
  });
});

describe('parseRestingHr', () => {
  const point = (date: unknown, bpm: unknown) => ({
    name: 'users/me/dataTypes/daily-resting-heart-rate/dataPoints/1',
    dataSource,
    dailyRestingHeartRate: { date, beatsPerMinute: bpm },
  });

  it('reads civil dates or strings, int64 strings or numbers, rounded', () => {
    const json = {
      dataPoints: [
        point({ year: 2026, month: 12, day: 15 }, '58'),
        point('2026-12-16', 61),
        point({ year: 2026, month: 12, day: 17 }, 57.6),
      ],
      nextPageToken: 'abc',
    };
    expect(parseRestingHr(json)).toEqual({ '2026-12-15': 58, '2026-12-16': 61, '2026-12-17': 58 });
  });

  it('skips malformed points, impossible dates and zero readings', () => {
    const json = {
      dataPoints: [
        point({ year: 2026, month: 2, day: 30 }, '60'),
        point('16/12/2026', '60'),
        point('2026-12-14', 'n/a'),
        point('2026-12-13', -3),
        point('2026-12-12', '0'),
        { dailyRestingHeartRate: { beatsPerMinute: '60' } },
        { other: true },
        point({ year: '2026', month: '12', day: '11' }, '62'),
      ],
    };
    expect(parseRestingHr(json)).toEqual({ '2026-12-11': 62 });
    // Every point that does not fit the shape is counted; a zero reading is not a mismatch.
    const onSkip = vi.fn();
    parseRestingHr(json, onSkip);
    expect(onSkip.mock.calls).toEqual([[6]]);
    expect(parseRestingHr({})).toEqual({});
    expect(() => parseRestingHr([])).toThrow(HealthParseError);
  });
});

describe('parseHrv', () => {
  const point = (date: unknown, ms: unknown) => ({
    name: 'users/me/dataTypes/daily-heart-rate-variability/dataPoints/1',
    dataSource,
    dailyHeartRateVariability: {
      date,
      averageHeartRateVariabilityMilliseconds: ms,
      deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds: 50.1,
    },
  });

  it('reads the average in ms, rounded to an integer, by date', () => {
    const json = {
      dataPoints: [
        point({ year: 2026, month: 12, day: 16 }, 41.73),
        point('2026-12-17', '38.2'),
        point({ year: 2026, month: 12, day: 18 }, 44.5),
      ],
    };
    expect(parseHrv(json)).toEqual({ '2026-12-16': 42, '2026-12-17': 38, '2026-12-18': 45 });
  });

  it('skips malformed points', () => {
    const json = {
      dataPoints: [
        point('2026-12-16', null),
        point('2026-13-01', 40),
        { dailyHeartRateVariability: { date: '2026-12-17' } },
        point('2026-12-18', 40),
      ],
    };
    expect(parseHrv(json)).toEqual({ '2026-12-18': 40 });
    const onSkip = vi.fn();
    parseHrv(json, onSkip);
    expect(onSkip.mock.calls).toEqual([[3]]);
    parseHrv({ dataPoints: [point('2026-12-18', 40)] }, onSkip);
    expect(onSkip).toHaveBeenLastCalledWith(0);
    expect(() => parseHrv('oops')).toThrow(HealthParseError);
  });
});

describe('parseHeartRate', () => {
  const point = (physicalTime: unknown, beatsPerMinute: unknown) => ({
    heartRate: {
      sampleTime: { physicalTime, utcOffset: '19800s' },
      metadata: { motionContext: 'ACTIVE', sensorLocation: 'WRIST' },
      beatsPerMinute,
    },
  });
  const at = Date.parse('2027-01-02T10:00:05Z');

  it('reads the instant and the int64 string, with nanoseconds or an offset', () => {
    const json = {
      dataPoints: [
        point('2027-01-02T10:00:05Z', '121'),
        point('2027-01-02T10:00:05.500000000Z', 122),
        point('2027-01-02T15:30:05+05:30', '123'),
      ],
    };
    expect(parseHeartRate(json)).toEqual([
      { at, bpm: 121 },
      { at: at + 500, bpm: 122 },
      { at, bpm: 123 },
    ]);
    expect(parseHeartRate({})).toEqual([]);
  });

  it('skips and counts broken points; drops values outside 20..250 without counting them', () => {
    const onSkip = vi.fn();
    const json = {
      dataPoints: [
        point('not a time', '100'),
        point('2027-01-02T10:00:05Z', 'fast'),
        point('2027-01-02T10:00:05Z', null),
        { heartRate: { beatsPerMinute: '100' } },
        { steps: { count: '4' } },
        null,
        ...['0', '19', '20', '250', '251'].map((v) => point('2027-01-02T10:00:05Z', v)),
      ],
    };
    expect(parseHeartRate(json, onSkip).map((r) => r.bpm)).toEqual([20, 250]);
    expect(onSkip.mock.calls).toEqual([[6]]);
    expect(() => parseHeartRate({ dataPoints: 'no' })).toThrow(HealthParseError);
  });
});

describe('parseActiveCalories', () => {
  const window = { startTime: '2027-01-02T10:00:00Z', endTime: '2027-01-02T10:30:00Z' };
  const points = (...values: unknown[]) => ({
    rollupDataPoints: values.map((v) => ({ ...window, ...(v as object) })),
  });

  it('rounds the sum; no window, no value and 0 are null', () => {
    expect(parseActiveCalories(points({ activeEnergyBurned: { kcalSum: 219.6 } }))).toBe(220);
    expect(parseActiveCalories({})).toBeNull();
    expect(parseActiveCalories(points({}))).toBeNull();
    expect(parseActiveCalories(points({ activeEnergyBurned: { kcalSum: 0 } }))).toBeNull();
    expect(() => parseActiveCalories(points({ activeEnergyBurned: {} }))).toThrow(HealthParseError);
  });
});
