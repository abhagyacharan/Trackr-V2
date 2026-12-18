import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

// M3 activity (architecture.md "Data model"; spec m3-activity §1). The Google Health connection
// is separate from Better Auth's sign-in `account` row. Tokens are AES-256-GCM ciphertexts made
// by src/server/google/token-cipher.ts (iv ‖ tag ‖ ciphertext, additional data = user_id); they
// never leave src/server/google/ and are never selected by the read functions.

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const STATUSES = ['active', 'expired', 'error'] as const;

export const googleConnection = pgTable(
  'google_connection',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    // `healthUserId` from GET /users/me/identity; a reconnect with another one is another account.
    healthUserId: text('health_user_id').notNull(),
    googleSub: text('google_sub'),
    googleEmail: text('google_email'),
    // The scopes Google granted, space-separated as in the token response.
    scopes: text('scopes').notNull(),
    refreshTokenEnc: bytea('refresh_token_enc').notNull(),
    accessTokenEnc: bytea('access_token_enc').notNull(),
    accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }).notNull(),
    // When Google ends access (7 days in Testing mode); null when Google did not say.
    refreshExpiresAt: timestamp('refresh_expires_at', { withTimezone: true }),
    status: text('status', { enum: STATUSES }).notNull().default('active'),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    nextSyncAt: timestamp('next_sync_at', { withTimezone: true }).notNull().defaultNow(),
    // A tick's claim on the row; null or past means free.
    claimedUntil: timestamp('claimed_until', { withTimezone: true }),
    // A short error code (never a token, an email or a response body).
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check('google_connection_status_check', sql`${t.status} in ('active', 'expired', 'error')`),
    index('google_connection_status_next_sync_idx').on(t.status, t.nextSyncAt),
  ],
);

export const activityDay = pgTable(
  'activity_day',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // The civil day as the device counted it (floating).
    date: date('date').notNull(),
    // Null means Google had no data for that metric that day (never stored as 0).
    steps: integer('steps'),
    activeMinutes: integer('active_minutes'),
    caloriesKcal: integer('calories_kcal'),
    distanceM: integer('distance_m'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ name: 'activity_day_pk', columns: [t.userId, t.date] }),
    check('activity_day_steps_check', sql`${t.steps} >= 0`),
    check('activity_day_active_minutes_check', sql`${t.activeMinutes} >= 0`),
    check('activity_day_calories_kcal_check', sql`${t.caloriesKcal} >= 0`),
    check('activity_day_distance_m_check', sql`${t.distanceM} >= 0`),
  ],
);

// M6 sleep and heart (spec m6-sleep-heart §2). Apart from activity_day so each scope's data can
// be deleted on its own: sleep columns from `googlehealth.sleep.readonly`, resting_hr and hrv_ms
// from `googlehealth.health_metrics_and_measurements.readonly`. Null means no value (never 0).
export const healthDay = pgTable(
  'health_day',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // The local date the main sleep ended; for heart values, Google's civil date.
    date: date('date').notNull(),
    sleepMin: integer('sleep_min'),
    inBedMin: integer('in_bed_min'),
    deepMin: integer('deep_min'),
    lightMin: integer('light_min'),
    remMin: integer('rem_min'),
    awakeMin: integer('awake_min'),
    sleepStart: timestamp('sleep_start', { withTimezone: true }),
    sleepEnd: timestamp('sleep_end', { withTimezone: true }),
    restingHr: integer('resting_hr'),
    hrvMs: integer('hrv_ms'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ name: 'health_day_pk', columns: [t.userId, t.date] }),
    check('health_day_sleep_min_check', sql`${t.sleepMin} >= 0`),
    check('health_day_in_bed_min_check', sql`${t.inBedMin} >= 0`),
    check('health_day_deep_min_check', sql`${t.deepMin} >= 0`),
    check('health_day_light_min_check', sql`${t.lightMin} >= 0`),
    check('health_day_rem_min_check', sql`${t.remMin} >= 0`),
    check('health_day_awake_min_check', sql`${t.awakeMin} >= 0`),
    check('health_day_resting_hr_check', sql`${t.restingHr} >= 0`),
    check('health_day_hrv_ms_check', sql`${t.hrvMs} >= 0`),
  ],
);
