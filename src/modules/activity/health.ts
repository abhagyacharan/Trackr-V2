import { z } from 'zod';
import { isIsoDate, todayIn } from '@/modules/today/dates';
import type { HealthDayValues } from './types';

// Pure: Health API v4 `dataPoints` responses for sleep, daily resting heart rate and daily HRV
// → values by floating date (spec m6-sleep-heart §2). Shapes from developers.google.com/health
// (2026-12-18), to be confirmed against a real response: the parsers are liberal (a date as a
// civil date or a string, int64 strings or numbers, unknown fields ignored) and skip a point
// they cannot read rather than failing the whole response. A day Google leaves out gets no
// entry here, so it stays null (never 0).

type HealthType = 'sleep' | 'resting-hr' | 'hrv' | 'heart-rate' | 'active-calories';

export class HealthParseError extends Error {
  constructor(type: HealthType, options?: { cause?: unknown }) {
    super(`Unexpected dataPoints response for ${type}`, options);
    this.name = 'HealthParseError';
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** A non-negative number as Google sends it: an int64 decimal string, a numeric string or a number. */
const num = z.union([
  z
    .string()
    .regex(/^\d+(\.\d+)?([eE][+-]?\d+)?$/)
    .transform(Number),
  z.number().nonnegative(),
]);

const civilPart = z.union([z.number().int(), z.string().regex(/^\d+$/).transform(Number)]);

/** A civil date `{year, month, day}` or `YYYY-MM-DD` → `YYYY-MM-DD`, refused if not a real date. */
const dateSchema = z
  .union([
    z.object({ year: civilPart, month: civilPart, day: civilPart }),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ])
  .transform((d) => (typeof d === 'string' ? d : `${pad(d.year, 4)}-${pad(d.month)}-${pad(d.day)}`))
  .refine(isIsoDate);

/** An RFC 3339 instant; Google may send up to nanoseconds, which Date cannot parse everywhere. */
const instantSchema = z
  .string()
  .transform((s) => Date.parse(s.replace(/(\.\d{3})\d+/, '$1')))
  .refine((ms) => Number.isFinite(ms));

/**
 * A UTC offset: a protobuf Duration in JSON (`"19800s"`, `"-28800s"`, `"3600.5s"`), a number of
 * seconds, or `±HH:MM`. → seconds east of UTC.
 */
const offsetSchema = z.union([
  z.number().transform((s) => Math.round(s)),
  z
    .string()
    .regex(/^[+-]?\d+(\.\d+)?s$/)
    .transform((s) => Math.round(Number(s.slice(0, -1)))),
  z
    .string()
    .regex(/^[+-]\d{2}:\d{2}$/)
    .transform(
      (s) => (s[0] === '-' ? -1 : 1) * (Number(s.slice(1, 3)) * 3600 + Number(s.slice(4)) * 60),
    ),
]);

/** One response; Google leaves `dataPoints` out when the range has none. */
const envelopeSchema = z.object({
  dataPoints: z.array(z.unknown()).optional().default([]),
});

function pointsOf(type: HealthType, json: unknown): unknown[] {
  const parsed = envelopeSchema.safeParse(json);
  if (!parsed.success) throw new HealthParseError(type, { cause: parsed.error });
  return parsed.data.dataPoints;
}

// ---- Sleep

const STAGES = { LIGHT: 'lightMin', DEEP: 'deepMin', REM: 'remMin', AWAKE: 'awakeMin' } as const;

const sleepPointSchema = z.object({
  sleep: z.object({
    interval: z.object({
      startTime: instantSchema.optional().catch(undefined),
      endTime: instantSchema,
      endUtcOffset: offsetSchema.optional().catch(undefined),
    }),
    metadata: z
      .object({ mainSleep: z.boolean().optional().catch(undefined) })
      .optional()
      .catch(undefined),
    summary: z
      .object({
        minutesAsleep: num.optional().catch(undefined),
        minutesInSleepPeriod: num.optional().catch(undefined),
        stagesSummary: z
          .array(z.object({ type: z.string(), minutes: num }).optional().catch(undefined))
          .optional()
          .catch(undefined),
      })
      .optional()
      .catch(undefined),
  }),
});

type SleepPoint = z.infer<typeof sleepPointSchema>['sleep'];

/** The values a sleep parse writes: the whole sleep group, nulls included. */
export type SleepValues = Pick<
  HealthDayValues,
  | 'sleepMin'
  | 'inBedMin'
  | 'deepMin'
  | 'lightMin'
  | 'remMin'
  | 'awakeMin'
  | 'sleepStart'
  | 'sleepEnd'
>;

/** The local date the session ends: in its own end offset if Google gave one, else `timeZone`. */
function wakeDate(s: SleepPoint, timeZone: string): string {
  const end = s.interval.endTime;
  const offset = s.interval.endUtcOffset;
  if (offset != null) return new Date(end + offset * 1000).toISOString().slice(0, 10);
  return todayIn(timeZone, new Date(end));
}

/** The session's length for "the longest": its interval, else its minutes in the sleep period. */
function lengthOf(s: SleepPoint): number {
  const { startTime, endTime } = s.interval;
  if (startTime != null && endTime >= startTime) return endTime - startTime;
  return (s.summary?.minutesInSleepPeriod ?? s.summary?.minutesAsleep ?? 0) * 60_000;
}

const minutes = (v: number | undefined) => (v == null ? null : Math.round(v));

function valuesOf(s: SleepPoint): SleepValues {
  const stages: Record<(typeof STAGES)[keyof typeof STAGES], number | null> = {
    lightMin: null,
    deepMin: null,
    remMin: null,
    awakeMin: null,
  };
  for (const st of s.summary?.stagesSummary ?? []) {
    if (!st) continue;
    const field = STAGES[st.type.toUpperCase() as keyof typeof STAGES];
    if (field) stages[field] = (stages[field] ?? 0) + Math.round(st.minutes);
  }
  return {
    sleepMin: minutes(s.summary?.minutesAsleep),
    inBedMin: minutes(s.summary?.minutesInSleepPeriod),
    ...stages,
    sleepStart: s.interval.startTime == null ? null : new Date(s.interval.startTime).toISOString(),
    sleepEnd: new Date(s.interval.endTime).toISOString(),
  };
}

/**
 * One sleep response → the main sleep of each night, keyed by the local date it ends (Google's
 * own rule). Per date: the session marked `metadata.mainSleep`; if none is marked, the longest
 * session that is not marked as a nap (`mainSleep: false`). A date with only naps gets no entry
 * (naps never change a night's numbers; decisions M6 Q3). Every sleep field is present in an
 * entry, null where Google gave no value. Points without a readable end time are skipped.
 * Throws HealthParseError only when the response itself is not a `{ dataPoints }` object.
 *
 * To read several pages, join their `dataPoints` into one response first, so the main session
 * of a night is chosen across them.
 *
 * `onSkip`, when given, is called once with how many points did not fit the expected shape
 * (naps are not counted): a count only, so a shape mismatch can be logged without values.
 */
export function parseSleep(
  json: unknown,
  timeZone: string,
  onSkip?: (skipped: number) => void,
): Record<string, SleepValues> {
  const byDate = new Map<string, { main: boolean; length: number; s: SleepPoint }>();
  let skipped = 0;
  for (const raw of pointsOf('sleep', json)) {
    const parsed = sleepPointSchema.safeParse(raw);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }
    const s = parsed.data.sleep;
    const mainSleep = s.metadata?.mainSleep;
    if (mainSleep === false) continue;
    const date = wakeDate(s, timeZone);
    if (!isIsoDate(date)) {
      skipped += 1;
      continue;
    }
    const candidate = { main: mainSleep === true, length: lengthOf(s), s };
    const best = byDate.get(date);
    if (
      !best ||
      (candidate.main && !best.main) ||
      (candidate.main === best.main && candidate.length > best.length)
    ) {
      byDate.set(date, candidate);
    }
  }
  const out: Record<string, SleepValues> = {};
  for (const [date, { s }] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    out[date] = valuesOf(s);
  }
  onSkip?.(skipped);
  return out;
}

// ---- Daily resting heart rate and HRV

const restingHrPointSchema = z.object({
  dailyRestingHeartRate: z.object({ date: dateSchema, beatsPerMinute: num }),
});

const hrvPointSchema = z.object({
  dailyHeartRateVariability: z.object({
    date: dateSchema,
    averageHeartRateVariabilityMilliseconds: num,
  }),
});

function daily(
  type: 'resting-hr' | 'hrv',
  json: unknown,
  read: (raw: unknown) => { date: string; value: number } | null,
  onSkip?: (skipped: number) => void,
): Record<string, number> {
  const out: Record<string, number> = {};
  let skipped = 0;
  for (const raw of pointsOf(type, json)) {
    const point = read(raw);
    if (!point) {
      skipped += 1;
      continue;
    }
    // 0 bpm or 0 ms is not a reading: the day stays null.
    const value = Math.round(point.value);
    if (value > 0) out[point.date] = value;
  }
  onSkip?.(skipped);
  return out;
}

/**
 * One daily-resting-heart-rate response → bpm (rounded) by date. Unreadable points are skipped
 * and counted to `onSkip`.
 */
export function parseRestingHr(
  json: unknown,
  onSkip?: (skipped: number) => void,
): Record<string, number> {
  return daily(
    'resting-hr',
    json,
    (raw) => {
      const p = restingHrPointSchema.safeParse(raw);
      if (!p.success) return null;
      const { date, beatsPerMinute } = p.data.dailyRestingHeartRate;
      return { date, value: beatsPerMinute };
    },
    onSkip,
  );
}

/**
 * One daily-heart-rate-variability response → ms (rounded) by date. Unreadable points are
 * skipped and counted to `onSkip`.
 */
export function parseHrv(
  json: unknown,
  onSkip?: (skipped: number) => void,
): Record<string, number> {
  return daily(
    'hrv',
    json,
    (raw) => {
      const p = hrvPointSchema.safeParse(raw);
      if (!p.success) return null;
      const { date, averageHeartRateVariabilityMilliseconds } = p.data.dailyHeartRateVariability;
      return { date, value: averageHeartRateVariabilityMilliseconds };
    },
    onSkip,
  );
}

// ---- M8: heart rate and active calories during a workout (spec m8-workouts "wp3"; shapes from
// developers.google.com/health, 2027-01-01)

/** One heart rate reading: when (epoch ms) and beats per minute. */
export type HeartReading = { at: number; bpm: number };

/** A wrist sensor outside these is an error, not a heart rate. */
const BPM_MIN = 20;
const BPM_MAX = 250;

const heartRatePointSchema = z.object({
  heartRate: z.object({
    sampleTime: z.object({ physicalTime: instantSchema }),
    beatsPerMinute: num,
  }),
});

/**
 * One heart-rate page → its readings, in Google's order. Unreadable points are skipped and counted
 * to `onSkip`; values outside 20..250 bpm are dropped.
 */
export function parseHeartRate(json: unknown, onSkip?: (skipped: number) => void): HeartReading[] {
  const out: HeartReading[] = [];
  let skipped = 0;
  for (const raw of pointsOf('heart-rate', json)) {
    const p = heartRatePointSchema.safeParse(raw);
    if (!p.success) {
      skipped += 1;
      continue;
    }
    const { sampleTime, beatsPerMinute: bpm } = p.data.heartRate;
    if (bpm >= BPM_MIN && bpm <= BPM_MAX) out.push({ at: sampleTime.physicalTime, bpm });
  }
  onSkip?.(skipped);
  return out;
}

const activeCaloriesSchema = z.object({
  rollupDataPoints: z
    .array(z.object({ activeEnergyBurned: z.object({ kcalSum: num }).optional() }))
    .optional()
    .default([]),
});

/**
 * An active-energy-burned rollUp → kcal (rounded), or null when Google has none for the range
 * (no window, a window without the value, or 0).
 */
export function parseActiveCalories(json: unknown): number | null {
  const parsed = activeCaloriesSchema.safeParse(json);
  if (!parsed.success) throw new HealthParseError('active-calories', { cause: parsed.error });
  const kcal = parsed.data.rollupDataPoints.reduce(
    (sum, p) => sum + (p.activeEnergyBurned?.kcalSum ?? 0),
    0,
  );
  return Math.round(kcal) || null;
}
