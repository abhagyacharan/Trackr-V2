import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { ALL_SUBGROUPS, type Subgroup } from '../../../modules/exercises/catalog';
import { user } from './auth';

// M1 core loop tables (architecture.md "Data model"). Every row carries `user_id`; children
// point at their parent through composite `(id, user_id)` foreign keys, so a row can never
// reference another user's exercise or split day, whatever id the client sends.

const MUSCLES = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const;
const SUBGROUP_LIST = sql.raw(ALL_SUBGROUPS.map((g) => `'${g}'`).join(', '));

export const exercise = pgTable(
  'exercise',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // nameKey(name) from src/modules/exercises/catalog.ts: lower(trim(collapsed spaces)).
    nameKey: text('name_key').notNull(),
    kind: text('kind', { enum: ['weights', 'bodyweight'] }).notNull(),
    perDumbbell: boolean('per_dumbbell').notNull().default(false),
    muscle: text('muscle', { enum: MUSCLES }),
    // The built-in catalogue entry it was adopted from; null for the user's own exercises.
    catalogKey: text('catalog_key'),
    // A subgroup of `muscle` (catalog.ts SUBGROUPS); null shows as Other. Adopted exercises copy
    // the catalogue's. That it fits the muscle is checked in the actions, not here.
    subgroup: text('subgroup', { enum: ALL_SUBGROUPS as [Subgroup, ...Subgroup[]] }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('exercise_id_user_id_unique').on(t.id, t.userId),
    unique('exercise_user_id_name_key_unique').on(t.userId, t.nameKey),
    check('exercise_name_check', sql`char_length(${t.name}) between 1 and 60`),
    check('exercise_name_key_check', sql`char_length(${t.nameKey}) between 1 and 60`),
    check('exercise_kind_check', sql`${t.kind} in ('weights', 'bodyweight')`),
    check(
      'exercise_muscle_check',
      sql`${t.muscle} in ('chest', 'back', 'shoulders', 'arms', 'legs', 'core')`,
    ),
    check('exercise_subgroup_check', sql`${t.subgroup} in (${SUBGROUP_LIST})`),
  ],
);

export const splitDay = pgTable(
  'split_day',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
    name: text('name').notNull(),
    isRest: boolean('is_rest').notNull().default(false),
  },
  (t) => [
    unique('split_day_id_user_id_unique').on(t.id, t.userId),
    check('split_day_name_check', sql`char_length(${t.name}) between 1 and 30`),
    check('split_day_position_check', sql`${t.position} >= 0`),
  ],
);

export const splitDayExercise = pgTable(
  'split_day_exercise',
  {
    splitDayId: uuid('split_day_id').notNull(),
    exerciseId: uuid('exercise_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
  },
  (t) => [
    primaryKey({ name: 'split_day_exercise_pk', columns: [t.splitDayId, t.exerciseId] }),
    foreignKey({
      name: 'split_day_exercise_day_fk',
      columns: [t.splitDayId, t.userId],
      foreignColumns: [splitDay.id, splitDay.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'split_day_exercise_exercise_fk',
      columns: [t.exerciseId, t.userId],
      foreignColumns: [exercise.id, exercise.userId],
    }).onDelete('cascade'),
    check('split_day_exercise_position_check', sql`${t.position} >= 0`),
  ],
);

export const workoutDay = pgTable(
  'workout_day',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Floating date in the profile's time zone.
    date: date('date').notNull(),
    // The split day done (or chosen) that date; null = none chosen.
    splitDayId: uuid('split_day_id'),
  },
  (t) => [
    primaryKey({ name: 'workout_day_pk', columns: [t.userId, t.date] }),
    // Deleting a split day clears only `split_day_id` here. The migration says
    // `ON DELETE SET NULL ("split_day_id")` (Postgres 15+), edited by hand after generation:
    // drizzle cannot express the column list, and a plain SET NULL would null `user_id` too.
    foreignKey({
      name: 'workout_day_split_day_fk',
      columns: [t.splitDayId, t.userId],
      foreignColumns: [splitDay.id, splitDay.userId],
    }).onDelete('set null'),
  ],
);

export const liftSet = pgTable(
  'lift_set',
  {
    // Made by the client (UUIDv7), so a replayed sync is harmless.
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    exerciseId: uuid('exercise_id').notNull(),
    date: date('date').notNull(),
    // Integer grams; added weight for bodyweight exercises.
    weightG: integer('weight_g').notNull(),
    reps: smallint('reps').notNull(),
    // Computed on the server (src/modules/lifts/pr.ts) and recomputed for the exercise on
    // every edit or delete.
    e1rmG: integer('e1rm_g'),
    prKind: text('pr_kind', { enum: ['reps', 'e1rm', 'both'] }),
    firstLog: boolean('first_log').notNull().default(false),
    // The client's clock when the set was logged.
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    // No action (checked at statement end): an exercise with sets cannot be deleted, but
    // deleting the user removes both in one statement.
    foreignKey({
      name: 'lift_set_exercise_fk',
      columns: [t.exerciseId, t.userId],
      foreignColumns: [exercise.id, exercise.userId],
    }),
    index('lift_set_user_exercise_date_idx').on(t.userId, t.exerciseId, t.date),
    index('lift_set_user_date_idx').on(t.userId, t.date),
    check('lift_set_reps_check', sql`${t.reps} between 1 and 100`),
    check('lift_set_weight_g_check', sql`${t.weightG} between 0 and 1000000`),
    check('lift_set_e1rm_g_check', sql`${t.e1rmG} >= 0`),
    check('lift_set_pr_kind_check', sql`${t.prKind} in ('reps', 'e1rm', 'both')`),
  ],
);
