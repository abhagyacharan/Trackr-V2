import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Each migration on a database the previous milestone left with data: its own database,
// migrated through a copy of drizzle/ with the journal cut before the migration, seeded, then
// migrated with the real folder as production does (scripts/migrate.mjs). Plus the whole set
// on an empty database.

// tests/setup/integration-env.ts points DATABASE_URL at the test database
const base = new URL(process.env.DATABASE_URL!);
const admin = new URL(base);
admin.pathname = '/postgres';

let adminSql: postgres.Sql;
const opened: { name: string; sql: postgres.Sql; folder?: string }[] = [];

beforeAll(() => {
  adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
});

afterAll(async () => {
  for (const o of opened) {
    await o.sql.end();
    await adminSql.unsafe(`drop database if exists "${o.name}" with (force)`);
    if (o.folder) rmSync(o.folder, { recursive: true, force: true });
  }
  await adminSql?.end();
});

/** A new empty database named after the test database plus `suffix`. */
async function scratchDb(
  suffix: string,
): Promise<{ sql: postgres.Sql; entry: (typeof opened)[0] }> {
  const name = `${decodeURIComponent(base.pathname.slice(1))}_${suffix}`;
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`bad database name ${name}`);
  await adminSql.unsafe(`drop database if exists "${name}" with (force)`);
  await adminSql.unsafe(`create database "${name}"`);
  const target = new URL(base);
  target.pathname = `/${name}`;
  const sql = postgres(target.toString(), { max: 1, onnotice: () => {} });
  const entry = { name, sql };
  opened.push(entry);
  return { sql, entry };
}

/** A copy of drizzle/ whose journal stops before the migration tagged `<prefix>_…`. */
function folderBefore(prefix: string, expectedIdx: number): string {
  const folder = mkdtempSync(join(tmpdir(), `trackr-before-${prefix}-`));
  cpSync('drizzle', folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: { tag: string }[] };
  const cut = journal.entries.findIndex((e) => e.tag.startsWith(`${prefix}_`));
  expect(cut).toBe(expectedIdx);
  journal.entries = journal.entries.slice(0, cut);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

describe('migration 0002 on an M1 database', () => {
  it('keeps M1 data and adds usable habit tables', async () => {
    const { sql, entry } = await scratchDb('m1');
    const m1Folder = folderBefore('0002', 2);
    Object.assign(entry, { folder: m1Folder });

    await migrate(drizzle(sql), { migrationsFolder: m1Folder });
    const [{ habit }] = await sql`select to_regclass('public.habit') as habit`;
    expect(habit).toBeNull();

    const userId = 'm1-user';
    const exerciseId = '0193b1c4-0000-7000-8000-000000000001';
    const setId = '0193b1c4-0000-7000-8000-000000000002';
    await sql`insert into "user" (id, name, email) values (${userId}, 'Sam', 'm1@example.com')`;
    await sql`insert into profile (user_id, days_per_week) values (${userId}, 4)`;
    await sql`insert into exercise (id, user_id, name, name_key, kind)
      values (${exerciseId}, ${userId}, 'Bench press', 'bench press', 'weights')`;
    await sql`insert into lift_set (id, user_id, exercise_id, date, weight_g, reps, e1rm_g, first_log, logged_at)
      values (${setId}, ${userId}, ${exerciseId}, '2026-12-01', 60000, 5, 70000, true, now())`;

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });

    const sets =
      await sql`select id, weight_g, reps, first_log from lift_set where user_id = ${userId}`;
    expect(sets).toEqual([{ id: setId, weight_g: 60000, reps: 5, first_log: true }]);
    const [p] = await sql`select days_per_week from profile where user_id = ${userId}`;
    expect(p.days_per_week).toBe(4);

    const [h] = await sql`insert into habit (user_id, name, position)
      values (${userId}, 'Creatine', 0) returning id`;
    await sql`insert into habit_tick (habit_id, user_id, date) values (${h.id}, ${userId}, '2026-12-01')`;
    const ticks = await sql`select date::text as date from habit_tick where habit_id = ${h.id}`;
    expect(ticks).toEqual([{ date: '2026-12-01' }]);
    // the composite FK refuses a tick under another user
    await expect(
      sql`insert into habit_tick (habit_id, user_id, date) values (${h.id}, 'someone-else', '2026-12-02')`,
    ).rejects.toThrow();

    // running again is a no-op
    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  });
});

describe('migration 0003 on an M2 database', () => {
  it('keeps M2 data and adds usable activity tables', async () => {
    const { sql, entry } = await scratchDb('m2');
    const m2Folder = folderBefore('0003', 3);
    Object.assign(entry, { folder: m2Folder });

    await migrate(drizzle(sql), { migrationsFolder: m2Folder });
    const [before] = await sql`select to_regclass('public.google_connection') as gc,
      to_regclass('public.activity_day') as ad`;
    expect(before).toEqual({ gc: null, ad: null });

    const userId = 'm2-user';
    await sql`insert into "user" (id, name, email) values (${userId}, 'Sam', 'm2@example.com')`;
    await sql`insert into profile (user_id, days_per_week) values (${userId}, 3)`;
    const [h] = await sql`insert into habit (user_id, name, position)
      values (${userId}, 'Creatine', 0) returning id`;
    await sql`insert into habit_tick (habit_id, user_id, date) values (${h.id}, ${userId}, '2026-12-10')`;

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });

    const ticks = await sql`select date::text as date from habit_tick where habit_id = ${h.id}`;
    expect(ticks).toEqual([{ date: '2026-12-10' }]);

    const enc = Buffer.from([1, 2, 3, 0, 255]);
    await sql`insert into google_connection
      (user_id, health_user_id, scopes, refresh_token_enc, access_token_enc, access_expires_at)
      values (${userId}, 'h-1', 'scope', ${enc}, ${enc}, now())`;
    const [c] = await sql`select status, refresh_token_enc, next_sync_at is not null as due,
      created_at is not null as created from google_connection where user_id = ${userId}`;
    expect(c.status).toBe('active');
    expect(Buffer.from(c.refresh_token_enc).equals(enc)).toBe(true);
    expect(c.due).toBe(true);
    expect(c.created).toBe(true);
    // status is limited to the known values; health_user_id is required
    await expect(
      sql`update google_connection set status = 'revoked' where user_id = ${userId}`,
    ).rejects.toThrow();
    await expect(
      sql`insert into google_connection
        (user_id, scopes, refresh_token_enc, access_token_enc, access_expires_at)
        values ('nobody', 'scope', ${enc}, ${enc}, now())`,
    ).rejects.toThrow();

    await sql`insert into activity_day (user_id, date, steps, active_minutes, synced_at)
      values (${userId}, '2026-12-10', 8000, 0, now())`;
    const [d] = await sql`select steps, active_minutes, calories_kcal, distance_m
      from activity_day where user_id = ${userId}`;
    expect(d).toEqual({ steps: 8000, active_minutes: 0, calories_kcal: null, distance_m: null });
    // one row per (user, date); no negative values; no row for an unknown user
    await expect(
      sql`insert into activity_day (user_id, date, synced_at) values (${userId}, '2026-12-10', now())`,
    ).rejects.toThrow();
    await expect(
      sql`insert into activity_day (user_id, date, steps, synced_at) values (${userId}, '2026-12-11', -1, now())`,
    ).rejects.toThrow();
    await expect(
      sql`insert into activity_day (user_id, date, synced_at) values ('nobody', '2026-12-11', now())`,
    ).rejects.toThrow();

    const [idx] = await sql`select indexdef from pg_indexes
      where indexname = 'google_connection_status_next_sync_idx'`;
    expect(idx.indexdef).toMatch(/\(status, next_sync_at\)/);

    // deleting the user removes both
    await sql`delete from "user" where id = ${userId}`;
    const [left] = await sql`select
      (select count(*)::int from google_connection) as gc,
      (select count(*)::int from activity_day) as ad`;
    expect(left).toEqual({ gc: 0, ad: 0 });

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  });
});

describe('migration 0004 on an M4 database', () => {
  it('adds exercise.subgroup, fills adopted rows from the catalogue, and adds app_meta', async () => {
    const { sql, entry } = await scratchDb('m4');
    const m4Folder = folderBefore('0004', 4);
    Object.assign(entry, { folder: m4Folder });

    await migrate(drizzle(sql), { migrationsFolder: m4Folder });
    const userId = 'm4-user';
    await sql`insert into "user" (id, name, email) values (${userId}, 'Sam', 'm4@example.com')`;
    const ex = (n: number) => `0193b1c4-0000-7000-8000-00000000010${n}`;
    const rows: [string, string, string | null, string | null][] = [
      [ex(1), 'Bench press', 'chest', 'bench-press'],
      // Adopted, then moved to another muscle by the user: the catalogue's subgroup would not fit.
      [ex(2), 'Face pull', 'arms', 'face-pull'],
      [ex(3), 'Deadlift', 'back', 'deadlift'], // Other in the catalogue
      [ex(4), 'My press', 'chest', null], // the user's own
      [ex(5), 'Incline push-up', 'chest', 'incline-push-up'],
    ];
    for (const [id, name, muscle, key] of rows) {
      await sql`insert into exercise (id, user_id, name, name_key, kind, muscle, catalog_key)
        values (${id}, ${userId}, ${name}, ${name.toLowerCase()}, 'weights', ${muscle}, ${key})`;
    }

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });

    const after =
      await sql`select id, subgroup from exercise where user_id = ${userId} order by id`;
    expect(after).toEqual([
      { id: ex(1), subgroup: 'middle' },
      { id: ex(2), subgroup: null },
      { id: ex(3), subgroup: null },
      { id: ex(4), subgroup: null },
      { id: ex(5), subgroup: 'lower' },
    ]);
    // only known keys
    await expect(sql`update exercise set subgroup = 'pecs' where id = ${ex(4)}`).rejects.toThrow();
    await sql`update exercise set subgroup = 'upper' where id = ${ex(4)}`;

    await sql`insert into app_meta (key, value) values ('k', 'v')`;
    const [meta] = await sql`select value, updated_at is not null as stamped from app_meta`;
    expect(meta).toEqual({ value: 'v', stamped: true });

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  });
});

describe('migration 0005 on an M5 database', () => {
  it('keeps M5 activity data and adds a usable health_day table', async () => {
    const { sql, entry } = await scratchDb('m5');
    const m5Folder = folderBefore('0005', 5);
    Object.assign(entry, { folder: m5Folder });

    await migrate(drizzle(sql), { migrationsFolder: m5Folder });
    const [before] = await sql`select to_regclass('public.health_day') as hd`;
    expect(before).toEqual({ hd: null });

    const userId = 'm5-user';
    const enc = Buffer.from([1, 2, 3]);
    await sql`insert into "user" (id, name, email) values (${userId}, 'Sam', 'm5@example.com')`;
    await sql`insert into google_connection
      (user_id, health_user_id, scopes, refresh_token_enc, access_token_enc, access_expires_at)
      values (${userId}, 'h-1', 'scope', ${enc}, ${enc}, now())`;
    await sql`insert into activity_day (user_id, date, steps, synced_at)
      values (${userId}, '2026-12-10', 8000, now())`;

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });

    const [kept] = await sql`select steps, (select scopes from google_connection
      where user_id = ${userId}) as scopes from activity_day where user_id = ${userId}`;
    expect(kept).toEqual({ steps: 8000, scopes: 'scope' });

    await sql`insert into health_day (user_id, date, sleep_min, in_bed_min, deep_min, sleep_start,
      sleep_end, synced_at) values (${userId}, '2026-12-10', 412, 462, 78,
      '2026-12-09T17:40:00Z', '2026-12-10T01:22:00Z', now())`;
    const [h] = await sql`select sleep_min, light_min, resting_hr, hrv_ms,
      sleep_end = '2026-12-10T01:22:00Z'::timestamptz as end_ok from health_day
      where user_id = ${userId}`;
    expect(h).toEqual({
      sleep_min: 412,
      light_min: null,
      resting_hr: null,
      hrv_ms: null,
      end_ok: true,
    });
    // one row per (user, date); no negative values; synced_at required; no unknown user
    await expect(
      sql`insert into health_day (user_id, date, synced_at) values (${userId}, '2026-12-10', now())`,
    ).rejects.toThrow();
    for (const col of [
      'sleep_min',
      'in_bed_min',
      'deep_min',
      'light_min',
      'rem_min',
      'awake_min',
      'resting_hr',
      'hrv_ms',
    ]) {
      await expect(
        sql`insert into health_day (user_id, date, ${sql(col)}, synced_at)
          values (${userId}, '2026-12-11', -1, now())`,
        col,
      ).rejects.toThrow();
    }
    await expect(
      sql`insert into health_day (user_id, date) values (${userId}, '2026-12-11')`,
    ).rejects.toThrow();
    await expect(
      sql`insert into health_day (user_id, date, synced_at) values ('nobody', '2026-12-11', now())`,
    ).rejects.toThrow();

    // deleting the user removes the health days
    await sql`delete from "user" where id = ${userId}`;
    const [left] = await sql`select count(*)::int as n from health_day`;
    expect(left.n).toBe(0);

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  });
});

describe('migration 0006 on an M7 database', () => {
  it('keeps what is there and adds usable workout tables', async () => {
    const { sql, entry } = await scratchDb('m7');
    const m7Folder = folderBefore('0006', 6);
    Object.assign(entry, { folder: m7Folder });

    await migrate(drizzle(sql), { migrationsFolder: m7Folder });
    const [before] = await sql`select to_regclass('public.workout') as w`;
    expect(before).toEqual({ w: null });

    const userId = 'm7-user';
    const exerciseId = '0193b1c4-0000-7000-8000-000000000201';
    const setId = '0193b1c4-0000-7000-8000-000000000202';
    for (const [id, email] of [
      [userId, 'm7@example.com'],
      ['m7-other', 'm7-other@example.com'],
    ]) {
      await sql`insert into "user" (id, name, email) values (${id}, 'Sam', ${email})`;
    }
    await sql`insert into exercise (id, user_id, name, name_key, kind)
      values (${exerciseId}, ${userId}, 'Bench press', 'bench press', 'weights')`;
    await sql`insert into lift_set (id, user_id, exercise_id, date, weight_g, reps, logged_at)
      values (${setId}, ${userId}, ${exerciseId}, '2026-12-20', 60000, 5, '2026-12-20T10:10:00Z')`;
    await sql`insert into health_day (user_id, date, resting_hr, synced_at)
      values (${userId}, '2026-12-20', 58, now())`;

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });

    const [kept] = await sql`select (select weight_g from lift_set where id = ${setId}) as g,
      (select resting_hr from health_day where user_id = ${userId}) as hr`;
    expect(kept).toEqual({ g: 60000, hr: 58 });

    const w = (n: number) => `0193b1c4-0000-7000-8000-00000000030${n}`;
    const add = (id: string, kind: string, start: string, end: string | null, owner = userId) =>
      sql`insert into workout (id, user_id, kind, date, started_at, ended_at)
        values (${id}, ${owner}, ${kind}, '2026-12-20', ${start}, ${end})`;
    await add(w(1), 'weights', '2026-12-20T10:00:00Z', '2026-12-20T11:00:00Z');
    await add(w(2), 'running', '2026-12-21T10:00:00Z', null);
    const [d] = await sql`select pauses, ended_at from workout where id = ${w(2)}`;
    expect(d).toEqual({ pauses: [], ended_at: null });
    // one running per user; another user may have their own
    await expect(add(w(3), 'weights', '2026-12-21T12:00:00Z', null)).rejects.toThrow(
      /workout_one_running_idx/,
    );
    await add(w(3), 'weights', '2026-12-21T12:00:00Z', null, 'm7-other');
    // the kind, and an end after the start and at most 24 hours later
    await expect(add(w(4), 'yoga', '2026-12-20T10:00:00Z', '2026-12-20T11:00:00Z')).rejects.toThrow(
      /workout_kind_check/,
    );
    for (const end of ['2026-12-20T10:00:00Z', '2026-12-20T09:00:00Z', '2026-12-21T10:00:01Z']) {
      await expect(add(w(4), 'other', '2026-12-20T10:00:00Z', end), end).rejects.toThrow(
        /workout_ended_at_check/,
      );
    }
    await add(w(4), 'other', '2026-12-20T10:00:00Z', '2026-12-21T10:00:00Z');

    const heart = (id: string, owner: string, series: string, avg: number | null = 110) =>
      sql`insert into workout_heart (workout_id, user_id, avg_bpm, series, synced_at)
        values (${id}, ${owner}, ${avg}, ${series}::text::smallint[], now())`;
    // not under another user, no negative values
    await expect(heart(w(1), 'm7-other', '{}')).rejects.toThrow(/workout_heart_workout_fk/);
    await expect(heart(w(1), userId, '{null,-1}')).rejects.toThrow(/workout_heart_series_check/);
    await expect(heart(w(1), userId, '{}', -1)).rejects.toThrow(/workout_heart_avg_bpm_check/);
    await heart(w(1), userId, '{null,101,null}');
    const [h] = await sql`select series, complete from workout_heart where workout_id = ${w(1)}`;
    expect(h).toEqual({ series: [null, 101, null], complete: false });

    // deleting a workout removes its heart rate and keeps the sets; deleting the user, the rest
    await sql`delete from workout where id = ${w(1)}`;
    const count = async () =>
      (
        await sql`select (select count(*)::int from workout_heart) as hearts,
          (select count(*)::int from workout where user_id = ${userId}) as workouts,
          (select count(*)::int from lift_set) as sets`
      )[0];
    expect(await count()).toEqual({ hearts: 0, workouts: 2, sets: 1 });
    await sql`delete from "user" where id = ${userId}`;
    expect(await count()).toEqual({ hearts: 0, workouts: 0, sets: 0 });

    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  });
});

describe('all migrations on an empty database', () => {
  it('apply in order and create every table', async () => {
    const { sql } = await scratchDb('fresh');
    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
    const tables = await sql`select table_name from information_schema.tables
      where table_schema = 'public' order by table_name`;
    expect(tables.map((t) => t.table_name)).toEqual(
      expect.arrayContaining([
        'user',
        'profile',
        'exercise',
        'lift_set',
        'habit',
        'habit_tick',
        'google_connection',
        'activity_day',
        'app_meta',
        'health_day',
        'workout',
        'workout_heart',
      ]),
    );
    const applied = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`;
    const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as {
      entries: unknown[];
    };
    expect(applied[0].n).toBe(journal.entries.length);
  });
});
