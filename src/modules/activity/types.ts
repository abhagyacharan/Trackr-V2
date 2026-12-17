// M3 activity contracts (spec m3-activity "Frozen contracts"). Client-safe.

export type GoogleStatus = 'none' | 'active' | 'expired' | 'error';

export type ActivityDayValues = {
  steps: number | null;
  activeMinutes: number | null;
  caloriesKcal: number | null;
  distanceM: number | null;
};

export type ActivityDayDto = ActivityDayValues & { date: string; gym: boolean; lifts: string[] };

export type GoogleConnectionDto = {
  status: GoogleStatus;
  googleEmail: string | null;
  lastSyncedAt: string | null;
  accessEndsAt: string | null;
  lastError: string | null;
  syncedDays: { count: number; first: string | null; last: string | null };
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
  /** Average of the last 7 days that have data (null if none). */
  avg7: ActivityDayValues;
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
