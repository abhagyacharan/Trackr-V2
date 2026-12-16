import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Migration 0002 (habits) on a database that M1 left with data: its own database, migrated
// to 0001 through a copy of drizzle/ with the journal cut, seeded, then migrated with the real
// folder as production does (scripts/migrate.mjs).

// tests/setup/integration-env.ts points DATABASE_URL at the test database
const base = new URL(process.env.DATABASE_URL!);
const name = `${decodeURIComponent(base.pathname.slice(1))}_m1`;
const target = new URL(base);
target.pathname = `/${name}`;
const admin = new URL(base);
admin.pathname = '/postgres';

let adminSql: postgres.Sql;
let sql: postgres.Sql;
let m1Folder: string;

async function dropDb() {
  await adminSql.unsafe(`drop database if exists "${name}" with (force)`);
}

beforeAll(async () => {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`bad database name ${name}`);
  adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  await dropDb();
  await adminSql.unsafe(`create database "${name}"`);
  sql = postgres(target.toString(), { max: 1, onnotice: () => {} });

  m1Folder = mkdtempSync(join(tmpdir(), 'trackr-m1-'));
  cpSync('drizzle', m1Folder, { recursive: true });
  const journalPath = join(m1Folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: { tag: string }[];
  };
  const cut = journal.entries.findIndex((e) => e.tag.startsWith('0002_'));
  expect(cut).toBe(2);
  journal.entries = journal.entries.slice(0, cut);
  writeFileSync(journalPath, JSON.stringify(journal));
});

afterAll(async () => {
  await sql?.end();
  if (adminSql) {
    await dropDb();
    await adminSql.end();
  }
  if (m1Folder) rmSync(m1Folder, { recursive: true, force: true });
});

describe('migration 0002 on an M1 database', () => {
  it('keeps M1 data and adds usable habit tables', async () => {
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
