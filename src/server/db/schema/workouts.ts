import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { WORKOUT_KINDS, type Pause } from '../../../modules/workouts/types';
import { user } from './auth';

// M8 workouts (spec m8-workouts). Written only through POST /api/sync (src/server/data/workouts.ts).
// Sets are not linked here: a set belongs to a workout when its logged_at falls inside it.

const KIND_LIST = sql.raw(WORKOUT_KINDS.map((k) => `'${k}'`).join(', '));

export const workout = pgTable(
  'workout',
  {
    // Made by the client (UUIDv7), so a replayed sync is harmless.
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: WORKOUT_KINDS }).notNull(),
    // The user's own name for it (Rename); null: the split day of its date, else the kind.
    name: text('name'),
    // Floating: the day it started, in the profile's time zone at that time.
    date: date('date').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    // Null while it runs.
    endedAt: timestamp('ended_at', { withTimezone: true }),
    // In order, inside the workout, never overlapping; only the last of a running one can be open.
    pauses: jsonb('pauses').$type<Pause[]>().notNull().default([]),
  },
  (t) => [
    unique('workout_id_user_id_unique').on(t.id, t.userId),
    uniqueIndex('workout_one_running_idx')
      .on(t.userId)
      .where(sql`${t.endedAt} is null`),
    index('workout_user_started_at_idx').on(t.userId, t.startedAt.desc().nullsFirst()),
    check('workout_kind_check', sql`${t.kind} in (${KIND_LIST})`),
    check('workout_name_check', sql`char_length(${t.name}) between 1 and 40`),
    check(
      'workout_ended_at_check',
      sql`${t.endedAt} > ${t.startedAt} and ${t.endedAt} - ${t.startedAt} <= interval '24 hours'`,
    ),
  ],
);

// Apart from `workout`, so disconnecting Google or withdrawing the heart scope deletes it alone.
export const workoutHeart = pgTable(
  'workout_heart',
  {
    workoutId: uuid('workout_id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    avgBpm: integer('avg_bpm'),
    maxBpm: integer('max_bpm'),
    caloriesKcal: integer('calories_kcal'),
    // One value per 15 s from started_at; null for a step without a reading (never 0).
    series: smallint('series').array().$type<(number | null)[]>().notNull(),
    // Readings reach the last minute, or the wait is over: not read from Google again.
    complete: boolean('complete').notNull().default(false),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    foreignKey({
      name: 'workout_heart_workout_fk',
      columns: [t.workoutId, t.userId],
      foreignColumns: [workout.id, workout.userId],
    }).onDelete('cascade'),
    index('workout_heart_user_id_idx').on(t.userId),
    check('workout_heart_avg_bpm_check', sql`${t.avgBpm} >= 0`),
    check('workout_heart_max_bpm_check', sql`${t.maxBpm} >= 0`),
    check('workout_heart_calories_kcal_check', sql`${t.caloriesKcal} >= 0`),
    check('workout_heart_series_check', sql`0 <= all(${t.series})`),
  ],
);
