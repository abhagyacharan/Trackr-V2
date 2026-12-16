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
