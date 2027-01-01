import { asc, eq, getTableColumns } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { strToU8, zipSync } from 'fflate';
import { db } from '../db';
import {
  activityDay,
  exercise,
  googleConnection,
  habit,
  habitTick,
  healthDay,
  liftSet,
  profile,
  splitDay,
  splitDayExercise,
  user,
  workout,
  workoutDay,
  workoutHeart,
} from '../db/schema';
import { getAccount, type SettingsDto } from './settings';

// 4h export (spec m4-account-data §1; architecture.md "Data model", Exported column). One
// function builds the signed-in user's whole data set; JSON is that object, CSV is one file per
// table in a zip. Never a token, the password hash, a session or another user's row: every
// query filters by `userId`, and google_connection gives only its status, dates and Google email.

export const EXPORT_VERSION = 1;

type Row = Record<string, unknown>;

export type ExportData = {
  version: 1;
  exportedAt: string;
  /** As on 4a, plus the profile picture URL Google sign-in gave (null without one). */
  account: SettingsDto['account'] & { image: string | null };
  /** Every profile column except user_id, camelCase; null if the row is missing. */
  profile: Row | null;
  exercises: Row[];
  split: { days: (Row & { exerciseIds: string[] })[] };
  workoutDays: Row[];
  /** weightG as stored, plus weightKg. */
  sets: Row[];
  habits: (Row & { ticks: string[] })[];
  activityDays: Row[];
  /** Sleep, resting heart rate and HRV by date (M6); sleepStart / sleepEnd as ISO instants. */
  healthDays: Row[];
  /** Workouts (M8), oldest first; `pauses` as [{ from, to }]. */
  workouts: Row[];
  /** Heart rate per workout (M8): `series` is one value per 15 s from its start, null for none. */
  workoutHeart: Row[];
  googleConnection: {
    status: string;
    connectedAt: string;
    lastSyncedAt: string | null;
    googleEmail: string | null;
  } | null;
};

/** The table's columns except user_id: new columns are exported without touching this file. */
function columnsOf<T extends PgTable>(table: T): Omit<T['_']['columns'], 'userId'> {
  const all: Record<string, unknown> = { ...getTableColumns(table) };
  delete all.userId;
  return all as Omit<T['_']['columns'], 'userId'>;
}

const keysOf = (table: PgTable) => Object.keys(columnsOf(table));

/** Dates become ISO strings, so the JSON and the CSV say the same thing. */
function plain<T extends Row>(row: T): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? v.toISOString() : v;
  return out;
}

/** The signed-in user's whole data set (4h). */
export async function buildExport(userId: string, now: Date = new Date()): Promise<ExportData> {
  const [
    acc,
    [prof],
    exercises,
    days,
    dayExercises,
    workoutDays,
    sets,
    habits,
    ticks,
    activity,
    health,
    workouts,
    hearts,
  ] = await Promise.all([
    getAccount(userId),
    db.select(columnsOf(profile)).from(profile).where(eq(profile.userId, userId)).limit(1),
    db
      .select(columnsOf(exercise))
      .from(exercise)
      .where(eq(exercise.userId, userId))
      .orderBy(asc(exercise.createdAt), asc(exercise.id)),
    db
      .select(columnsOf(splitDay))
      .from(splitDay)
      .where(eq(splitDay.userId, userId))
      .orderBy(asc(splitDay.position), asc(splitDay.id)),
    db
      .select(columnsOf(splitDayExercise))
      .from(splitDayExercise)
      .where(eq(splitDayExercise.userId, userId))
      .orderBy(
        asc(splitDayExercise.splitDayId),
        asc(splitDayExercise.position),
        asc(splitDayExercise.exerciseId),
      ),
    db
      .select(columnsOf(workoutDay))
      .from(workoutDay)
      .where(eq(workoutDay.userId, userId))
      .orderBy(asc(workoutDay.date)),
    db
      .select(columnsOf(liftSet))
      .from(liftSet)
      .where(eq(liftSet.userId, userId))
      .orderBy(asc(liftSet.date), asc(liftSet.loggedAt), asc(liftSet.id)),
    db
      .select(columnsOf(habit))
      .from(habit)
      .where(eq(habit.userId, userId))
      .orderBy(asc(habit.createdAt), asc(habit.id)),
    db
      .select({ habitId: habitTick.habitId, date: habitTick.date })
      .from(habitTick)
      .where(eq(habitTick.userId, userId))
      .orderBy(asc(habitTick.date)),
    db
      .select(columnsOf(activityDay))
      .from(activityDay)
      .where(eq(activityDay.userId, userId))
      .orderBy(asc(activityDay.date)),
    db
      .select(columnsOf(healthDay))
      .from(healthDay)
      .where(eq(healthDay.userId, userId))
      .orderBy(asc(healthDay.date)),
    db
      .select(columnsOf(workout))
      .from(workout)
      .where(eq(workout.userId, userId))
      .orderBy(asc(workout.startedAt), asc(workout.id)),
    db
      .select(columnsOf(workoutHeart))
      .from(workoutHeart)
      .where(eq(workoutHeart.userId, userId))
      .orderBy(asc(workoutHeart.workoutId)),
  ]);
  const [image] = await db
    .select({ image: user.image })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const [connection] = await db
    .select({
      status: googleConnection.status,
      createdAt: googleConnection.createdAt,
      lastSyncedAt: googleConnection.lastSyncedAt,
      googleEmail: googleConnection.googleEmail,
    })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);

  const exerciseIdsOf = new Map<string, string[]>();
  for (const de of dayExercises) {
    const list = exerciseIdsOf.get(de.splitDayId);
    if (list) list.push(de.exerciseId);
    else exerciseIdsOf.set(de.splitDayId, [de.exerciseId]);
  }
  const ticksOf = new Map<string, string[]>();
  for (const t of ticks) {
    const list = ticksOf.get(t.habitId);
    if (list) list.push(t.date);
    else ticksOf.set(t.habitId, [t.date]);
  }

  return {
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    account: { ...acc, image: image?.image ?? null },
    // Read only: a missing profile row is exported as null, not created here.
    profile: prof ? plain(prof) : null,
    exercises: exercises.map(plain),
    split: {
      days: days.map((d) => ({ ...plain(d), exerciseIds: exerciseIdsOf.get(d.id) ?? [] })),
    },
    workoutDays: workoutDays.map(plain),
    sets: sets.map((s) => ({ ...plain(s), weightKg: s.weightG / 1000 })),
    habits: habits.map((h) => ({ ...plain(h), ticks: ticksOf.get(h.id) ?? [] })),
    activityDays: activity.map(plain),
    healthDays: health.map(plain),
    workouts: workouts.map(plain),
    workoutHeart: hearts.map(plain),
    googleConnection: connection
      ? {
          status: connection.status,
          connectedAt: connection.createdAt.toISOString(),
          lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
          googleEmail: connection.googleEmail,
        }
      : null,
  };
}

// ---- CSV

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/**
 * A spreadsheet runs a cell that starts with one of these as a formula (CSV injection; OWASP
 * also lists tab and carriage return, which some spreadsheets strip before reading the rest).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/** One CSV cell: RFC 4180 quoting, and a leading ' on anything a spreadsheet would run. */
export function csvCell(value: unknown): string {
  if (value == null) return '';
  let s =
    value instanceof Date
      ? value.toISOString()
      : Array.isArray(value)
        ? value.join(' ')
        : String(value);
  if (FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A CSV file (CRLF line ends, snake_case headers) with a UTF-8 byte order mark for Excel. */
export function toCsv(columns: string[], rows: Row[]): string {
  const lines = [columns.map(snake).map(csvCell).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

const ACCOUNT_COLUMNS = ['email', 'name', 'emailVerified', 'image', 'methods', 'createdAt'];
const CONNECTION_COLUMNS = ['status', 'connectedAt', 'lastSyncedAt', 'googleEmail'];

/** The rows with `key` as JSON text: a list with objects or nulls in it, kept readable in a cell. */
const withJson = (rows: Row[], key: string): Row[] =>
  rows.map((r) => ({ ...r, [key]: JSON.stringify(r[key]) }));

/** The CSV files of the zip, by entry name (spec "Frozen contracts"). */
export function exportCsvFiles(data: ExportData): Record<string, string> {
  return {
    'account.csv': toCsv(ACCOUNT_COLUMNS, [data.account]),
    'profile.csv': toCsv(keysOf(profile), data.profile ? [data.profile] : []),
    'exercises.csv': toCsv(keysOf(exercise), data.exercises),
    'split_days.csv': toCsv(keysOf(splitDay), data.split.days),
    'split_day_exercises.csv': toCsv(
      ['splitDayId', 'exerciseId', 'position'],
      data.split.days.flatMap((d) =>
        d.exerciseIds.map((exerciseId, position) => ({ splitDayId: d.id, exerciseId, position })),
      ),
    ),
    'workout_days.csv': toCsv(keysOf(workoutDay), data.workoutDays),
    'sets.csv': toCsv([...keysOf(liftSet), 'weightKg'], data.sets),
    'habits.csv': toCsv(keysOf(habit), data.habits),
    'habit_ticks.csv': toCsv(
      ['habitId', 'date'],
      data.habits.flatMap((h) => h.ticks.map((date) => ({ habitId: h.id, date }))),
    ),
    'activity_days.csv': toCsv(keysOf(activityDay), data.activityDays),
    'health_days.csv': toCsv(keysOf(healthDay), data.healthDays),
    'workouts.csv': toCsv(keysOf(workout), withJson(data.workouts, 'pauses')),
    'workout_heart.csv': toCsv(keysOf(workoutHeart), withJson(data.workoutHeart, 'series')),
    'google_connection.csv': toCsv(
      CONNECTION_COLUMNS,
      data.googleConnection ? [data.googleConnection] : [],
    ),
  };
}

/** The CSV export: one file per table, zipped. */
export function exportCsvZip(data: ExportData): Uint8Array {
  const files = exportCsvFiles(data);
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([name, csv]) => [name, strToU8(csv)])),
    { level: 6 },
  );
}
