import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

// M2 habits (architecture.md "Data model"; spec m2-progress-habits §1). A tick row means
// "done that day"; unticking deletes it. At most 10 active habits (checked in the action).

export const habit = pgTable(
  'habit',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // Order on Today and 4d among the active habits (0-based; gaps allowed).
    position: integer('position').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('habit_id_user_id_unique').on(t.id, t.userId),
    // A name is unique among the user's active habits, case-insensitively.
    uniqueIndex('habit_user_id_name_active_unique')
      .on(t.userId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    check('habit_name_check', sql`char_length(${t.name}) between 1 and 30`),
    check('habit_position_check', sql`${t.position} >= 0`),
  ],
);

export const habitTick = pgTable(
  'habit_tick',
  {
    habitId: uuid('habit_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Floating date in the profile's time zone.
    date: date('date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'habit_tick_pk', columns: [t.habitId, t.date] }),
    foreignKey({
      name: 'habit_tick_habit_fk',
      columns: [t.habitId, t.userId],
      foreignColumns: [habit.id, habit.userId],
    }).onDelete('cascade'),
    index('habit_tick_user_date_idx').on(t.userId, t.date),
  ],
);
