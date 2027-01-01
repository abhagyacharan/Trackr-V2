// M3 activity and M6 sleep and heart contracts (specs m3-activity, m6-sleep-heart "Frozen
// contracts"). Client-safe.

import type { ReadyDto } from '@/modules/insights/types';

export type GoogleStatus = 'none' | 'active' | 'expired' | 'error';

export type ActivityDayValues = {
  steps: number | null;
  activeMinutes: number | null;
  caloriesKcal: number | null;
  distanceM: number | null;
};

/** M6 sleep and heart values of one floating date (spec m6-sleep-heart "Frozen contracts"). */
export type HealthDayValues = {
  sleepMin: number | null;
  inBedMin: number | null;
  deepMin: number | null;
  lightMin: number | null;
  remMin: number | null;
  awakeMin: number | null;
  /** ISO instants of the main sleep session. */
  sleepStart: string | null;
  sleepEnd: string | null;
  restingHr: number | null;
  hrvMs: number | null;
};

/** Which optional Health API scopes the connection was granted. */
export type HealthGrants = { sleep: boolean; heart: boolean };

export type ActivityDayDto = ActivityDayValues &
  HealthDayValues & { date: string; gym: boolean; lifts: string[] };

export type GoogleConnectionDto = {
  status: GoogleStatus;
  googleEmail: string | null;
  lastSyncedAt: string | null;
  accessEndsAt: string | null;
  lastError: string | null;
  /** Dates that have an activity_day or a health_day row. */
  syncedDays: { count: number; first: string | null; last: string | null };
  grants: HealthGrants;
};

export type ActivityDto = {
  connection: GoogleConnectionDto;
  units: 'kg' | 'lb';
  /** Floating date in the profile's time zone. */
  today: string;
  /** The profile's IANA time zone: sync times on 3a read in it, as on 4f. */
  timeZone: string;
  /** 30 days ending today, oldest first, every date present. */
  days: ActivityDayDto[];
  /** Per metric, the average of the last 7 days that have it (null if none). */
  avg7: ActivityDayValues & {
    sleepMin: number | null;
    restingHr: number | null;
    hrvMs: number | null;
  };
  /** The optional scopes granted; both false when not connected. */
  grants: HealthGrants;
  /** Ready to train, as on 1a; null when neither sleep nor heart is granted. */
  ready: ReadyDto | null;
  /** FITBIT_ACCESS_CONTACT. */
  accessContact: string | null;
  /** features().health. */
  enabled: boolean;
};

export type ActivitySyncResult = {
  status: GoogleStatus;
  lastSyncedAt: string | null;
  error: string | null;
};
