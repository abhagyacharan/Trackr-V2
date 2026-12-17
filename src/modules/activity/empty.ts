// Empty M6 values, client-safe: a day without sleep or heart values, and a connection without
// the optional scopes (an ActivityDto cached before M6 reads as these).
import type { HealthDayValues, HealthGrants } from './types';

/** No sleep or heart scope granted. */
export const NO_GRANTS: HealthGrants = { sleep: false, heart: false };

/** A day without sleep or heart values. */
export const NO_HEALTH: HealthDayValues = {
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  restingHr: null,
  hrvMs: null,
};
