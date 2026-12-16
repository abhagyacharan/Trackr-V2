import { isIsoDate } from '@/modules/today/dates';
import { type RollupPoint, type RollupType, rollupResponseSchema } from './schema';
import type { ActivityDayValues } from './types';

// Pure: Health API dailyRollUp responses → values by civil date (spec m3-activity §1).
// A day Google leaves out is "no data": it gets no entry here and null after merging, never 0.

export type { RollupType } from './schema';

/** Fitbit's own active minutes: moderate and vigorous; light is not counted (decisions M3). */
const ACTIVE_LEVELS = new Set(['MODERATE', 'VIGOROUS']);

export class RollupParseError extends Error {
  constructor(type: RollupType, options?: { cause?: unknown }) {
    super(`Unexpected dailyRollUp response for ${type}`, options);
    this.name = 'RollupParseError';
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function valueOf(type: RollupType, p: RollupPoint): number | null {
  switch (type) {
    case 'steps':
      return p.steps?.countSum ?? null;
    case 'active-minutes': {
      const levels = p.activeMinutes?.activeMinutesRollupByActivityLevel;
      if (!p.activeMinutes) return null;
      // A point that came back with only LIGHT (or no levels) is a day with 0 active minutes.
      return (levels ?? [])
        .filter((l) => ACTIVE_LEVELS.has(l.activityLevel.toUpperCase()))
        .reduce((sum, l) => sum + (l.activeMinutesSum ?? 0), 0);
    }
    case 'total-calories': {
      const kcal = p.totalCalories?.kcalSum;
      return kcal == null ? null : Math.round(kcal);
    }
    case 'distance': {
      const mm = p.distance?.millimetersSum;
      return mm == null ? null : Math.round(mm / 1000);
    }
  }
}

/**
 * One dailyRollUp response (windowSizeDays 1) for `type` → value by date (YYYY-MM-DD, the
 * point's civil start date). Steps and active minutes as integers, kcal rounded, distance in
 * metres (from mm, rounded). Null when a point carries no value for the type. Throws
 * RollupParseError when the response does not have the expected shape.
 */
export function parseRollups(type: RollupType, json: unknown): Record<string, number | null> {
  const parsed = rollupResponseSchema.safeParse(json);
  if (!parsed.success) throw new RollupParseError(type, { cause: parsed.error });
  const out: Record<string, number | null> = {};
  for (const p of parsed.data.rollupDataPoints) {
    const { year, month, day } = p.civilStartTime.date;
    const date = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
    if (!isIsoDate(date)) throw new RollupParseError(type);
    const value = valueOf(type, p);
    // One point per day is expected; if Google ever repeats a day, a value beats a null.
    if (out[date] == null) out[date] = value;
  }
  return out;
}

/** One type's parsed values (one window of a range; a type may appear several times). */
export type RollupPart = { type: RollupType; days: Record<string, number | null> };

const FIELD: Record<RollupType, keyof ActivityDayValues> = {
  steps: 'steps',
  'active-minutes': 'activeMinutes',
  'total-calories': 'caloriesKcal',
  distance: 'distanceM',
};

/**
 * The parts → ActivityDayValues for every date any part has; a metric with no value for a
 * date is null. Where two parts give the same type and date, a value beats a null and the
 * later part wins between values.
 */
export function mergeRollups(parts: readonly RollupPart[]): Record<string, ActivityDayValues> {
  const out: Record<string, ActivityDayValues> = {};
  for (const { type, days } of parts) {
    const field = FIELD[type];
    for (const [date, value] of Object.entries(days)) {
      const row = (out[date] ??= {
        steps: null,
        activeMinutes: null,
        caloriesKcal: null,
        distanceM: null,
      });
      if (value != null) row[field] = value;
    }
  }
  return out;
}
