import { strFromU8, unzipSync } from 'fflate';
import { eq, getTableColumns, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import * as schema from '@/server/db/schema';
import { account, googleConnection, profile, session } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import {
  addExercise,
  addHabit,
  addSplit,
  addTicks,
  addWorkoutWithHeart,
  m,
  makeUser,
  sync,
  type TestUser,
} from '../../../tests/setup/lift-kit';
import { upsertActivityDays, upsertHealthDays } from './activity';
import { buildExport, csvCell, EXPORT_VERSION, exportCsvZip, type ExportData } from './export';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const today = todayIn('UTC');

/** A user with a row in every table it can own; names carry `tag` so leaks are visible. */
async function filledUser(tag: string) {
  const u = await makeUser(ips, userIds);
  const bench = await addExercise(u.userId, `${tag} Bench press`);
  const old = await addExercise(u.userId, `${tag} Old curl`, { archived: true });
  const [push, rest] = await addSplit(u.userId, [
    { name: `${tag} Push`, exerciseIds: [bench, old] },
    { name: 'Rest', isRest: true },
  ]);
  await sync(u, [
    m.choose(today, push),
    m.upsert({ exerciseId: bench, date: today, weightG: 102_500, reps: 5 }),
    m.upsert({ exerciseId: bench, date: today, weightG: 100_000, reps: 8 }),
  ]);
  const water = await addHabit(u.userId, `${tag} Water`);
  const gone = await addHabit(u.userId, `${tag} Stretch`, { archived: true });
  await addTicks(u.userId, water, ['2026-01-02', '2026-01-01']);
  await addTicks(u.userId, gone, ['2026-01-03']);
  await upsertActivityDays(
    u.userId,
    { '2026-01-01': { steps: 4200, activeMinutes: null, caloriesKcal: 900, distanceM: 3100 } },
    new Date(),
  );
  await upsertHealthDays(
    u.userId,
    {
      '2026-01-01': {
        sleepMin: 412,
        inBedMin: 462,
        deepMin: 78,
        lightMin: 231,
        remMin: 103,
        awakeMin: 41,
        sleepStart: '2025-12-31T23:10:00Z',
        sleepEnd: '2026-01-01T07:12:00Z',
        restingHr: 58,
        hrvMs: 42,
      },
      '2026-01-02': { restingHr: 60 },
    },
    new Date('2026-01-02T03:00:00Z'),
  );
  const session = await addWorkoutWithHeart(u.userId);
  await db
    .update(schema.workout)
    .set({
      name: `${tag} legs`,
      pauses: [{ from: '2026-01-01T10:10:00.000Z', to: '2026-01-01T10:12:00.000Z' }],
    })
    .where(eq(schema.workout.id, session));
  await db
    .update(schema.workoutHeart)
    .set({ series: [null, 96, 101], caloriesKcal: 310 })
    .where(eq(schema.workoutHeart.workoutId, session));
  await db.insert(googleConnection).values({
    userId: u.userId,
    healthUserId: `${tag}-health-user`,
    googleEmail: `${tag}-google@example.com`,
    scopes: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
    refreshTokenEnc: Buffer.from(`${tag}-secret-refresh`),
    accessTokenEnc: Buffer.from(`${tag}-secret-access`),
    accessExpiresAt: new Date(),
    lastSyncedAt: new Date('2026-01-02T03:00:00Z'),
  });
  await db
    .update(schema.user)
    .set({ image: `https://lh3.example.com/${tag}-picture` })
    .where(eq(schema.user.id, u.userId));
  return { u, bench, old, push, rest, water, gone, session };
}

let a: Awaited<ReturnType<typeof filledUser>>;
let b: Awaited<ReturnType<typeof filledUser>>;
let data: ExportData;

beforeAll(async () => {
  a = await filledUser('usera');
  b = await filledUser('userb');
  data = await buildExport(a.u.userId);
});

/** Every table with a user_id column, by SQL name (found from the schema, so none is missed). */
const userTables = () =>
  Object.values(schema as Record<string, unknown>)
    .filter((t): t is PgTable => is(t, PgTable))
    .filter((t) => Object.values(getTableColumns(t)).some((c) => c.name === 'user_id'))
    .map((t) => getTableName(t))
    .sort();

/** Where each user table appears in the export (or why it does not). */
const EXPORTED_AS: Record<string, string> = {
  profile: 'profile',
  exercise: 'exercises',
  split_day: 'split.days',
  split_day_exercise: 'split.days[].exerciseIds',
  workout_day: 'workoutDays',
  lift_set: 'sets',
  habit: 'habits',
  habit_tick: 'habits[].ticks',
  activity_day: 'activityDays',
  health_day: 'healthDays',
  workout: 'workouts',
  workout_heart: 'workoutHeart',
  google_connection: 'googleConnection (status and dates only)',
  account: 'account.methods (never tokens or the password hash)',
  session: 'never exported',
};

const secrets = async (u: TestUser) => {
  const [acc] = await db.select().from(account).where(eq(account.userId, u.userId));
  const sessions = await db.select().from(session).where(eq(session.userId, u.userId));
  return [acc!.password!, acc!.id, ...sessions.map((s) => s.token), ...sessions.map((s) => s.id)];
};

describe('buildExport', () => {
  it('covers every table that has a user_id column', () => {
    expect(userTables()).toEqual(Object.keys(EXPORTED_AS).sort());
  });

  it('has every part of the contract', async () => {
    expect(data.version).toBe(EXPORT_VERSION);
    expect(Object.keys(data).sort()).toEqual(
      [
        'version',
        'exportedAt',
        'account',
        'profile',
        'exercises',
        'split',
        'workoutDays',
        'sets',
        'habits',
        'activityDays',
        'healthDays',
        'workouts',
        'workoutHeart',
        'googleConnection',
      ].sort(),
    );
    expect(data.account).toMatchObject({
      name: 'Test Lifter',
      methods: ['password'],
      image: 'https://lh3.example.com/usera-picture',
    });
    const [row] = await db.select().from(schema.user).where(eq(schema.user.id, a.u.userId));
    expect(data.account.email).toBe(row!.email);
  });

  it('gives every profile column except user_id', () => {
    const want = Object.keys(getTableColumns(profile)).filter((k) => k !== 'userId');
    expect(Object.keys(data.profile!).sort()).toEqual(want.sort());
  });

  it('includes archived exercises and habits, the split with its exercises, days and ticks', () => {
    expect(data.exercises.map((e) => e.id).sort()).toEqual([a.bench, a.old].sort());
    expect(data.exercises.find((e) => e.id === a.old)?.archivedAt).toEqual(expect.any(String));
    expect(data.split.days.map((d) => [d.id, d.exerciseIds])).toEqual([
      [a.push, [a.bench, a.old]],
      [a.rest, []],
    ]);
    expect(data.workoutDays).toEqual([{ date: today, splitDayId: a.push }]);
    expect(data.habits.map((h) => [h.id, h.ticks])).toEqual([
      [a.water, ['2026-01-01', '2026-01-02']],
      [a.gone, ['2026-01-03']],
    ]);
    expect(data.activityDays).toEqual([
      expect.objectContaining({ date: '2026-01-01', steps: 4200, activeMinutes: null }),
    ]);
  });

  it('gives every health day with every value, instants as ISO strings', () => {
    const want = Object.keys(getTableColumns(schema.healthDay)).filter((k) => k !== 'userId');
    expect(data.healthDays.map((d) => Object.keys(d).sort())).toEqual([
      [...want].sort(),
      [...want].sort(),
    ]);
    expect(data.healthDays).toEqual([
      {
        date: '2026-01-01',
        sleepMin: 412,
        inBedMin: 462,
        deepMin: 78,
        lightMin: 231,
        remMin: 103,
        awakeMin: 41,
        sleepStart: '2025-12-31T23:10:00.000Z',
        sleepEnd: '2026-01-01T07:12:00.000Z',
        restingHr: 58,
        hrvMs: 42,
        syncedAt: '2026-01-02T03:00:00.000Z',
      },
      expect.objectContaining({ date: '2026-01-02', sleepMin: null, restingHr: 60, hrvMs: null }),
    ]);
  });

  it('gives every workout and its heart rate, without the user id', () => {
    expect(data.workouts).toEqual([
      {
        id: a.session,
        kind: 'weights',
        name: 'usera legs',
        date: '2026-01-01',
        startedAt: '2026-01-01T10:00:00.000Z',
        endedAt: '2026-01-01T11:00:00.000Z',
        pauses: [{ from: '2026-01-01T10:10:00.000Z', to: '2026-01-01T10:12:00.000Z' }],
      },
    ]);
    expect(data.workoutHeart).toEqual([
      {
        workoutId: a.session,
        avgBpm: 118,
        maxBpm: 151,
        caloriesKcal: 310,
        series: [null, 96, 101],
        complete: true,
        syncedAt: '2026-01-01T12:00:00.000Z',
      },
    ]);
  });

  it('gives sets in grams as stored, plus kilograms', () => {
    expect(data.sets).toHaveLength(2);
    expect(data.sets[0]).toMatchObject({ weightG: 102_500, weightKg: 102.5, reps: 5 });
    expect(data.sets[0]).not.toHaveProperty('userId');
  });

  it('gives the connection’s status, dates and Google email only', () => {
    expect(data.googleConnection).toEqual({
      status: 'active',
      connectedAt: expect.any(String),
      lastSyncedAt: '2026-01-02T03:00:00.000Z',
      googleEmail: 'usera-google@example.com',
    });
  });

  // A new column on user or google_connection fails here until it is sorted into one list.
  it('sorts every user column into exported or not', () => {
    const exported = ['email', 'name', 'emailVerified', 'image', 'createdAt'];
    const notExported = ['id', 'updatedAt'];
    expect(Object.keys(getTableColumns(schema.user)).sort()).toEqual(
      [...exported, ...notExported].sort(),
    );
    for (const k of exported) expect(data.account).toHaveProperty(k);
  });

  it('sorts every google_connection column into exported or not', () => {
    const exported = {
      status: 'status',
      createdAt: 'connectedAt',
      lastSyncedAt: 'lastSyncedAt',
      googleEmail: 'googleEmail',
    };
    const notExported = [
      'userId',
      'healthUserId',
      'googleSub',
      'scopes',
      'refreshTokenEnc',
      'accessTokenEnc',
      'accessExpiresAt',
      'refreshExpiresAt',
      'nextSyncAt',
      'claimedUntil',
      'lastError',
      'updatedAt',
    ];
    expect(Object.keys(getTableColumns(googleConnection)).sort()).toEqual(
      [...Object.keys(exported), ...notExported].sort(),
    );
    expect(Object.keys(data.googleConnection!).sort()).toEqual(Object.values(exported).sort());
  });

  it('never holds a token, the password hash, a session or the user id', async () => {
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/secret-|usera-health-user/);
    expect(json).not.toMatch(/userId|user_id/);
    for (const s of await secrets(a.u)) expect(json).not.toContain(s);
    expect(json).not.toContain(a.u.userId);
  });

  it('never holds another user’s rows', async () => {
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/userb/);
    for (const id of [b.bench, b.old, b.push, b.rest, b.water, b.gone, b.session, b.u.userId]) {
      expect(json).not.toContain(id);
    }
    for (const s of await secrets(b.u)) expect(json).not.toContain(s);
    const theirs = await buildExport(b.u.userId);
    expect(JSON.stringify(theirs)).not.toMatch(/usera/);
  });

  it('only reads: a missing profile row is null and is not created', async () => {
    const u = await makeUser(ips, userIds);
    await db.delete(profile).where(eq(profile.userId, u.userId));
    const got = await buildExport(u.userId);
    expect(got.profile).toBeNull();
    expect(await db.select().from(profile).where(eq(profile.userId, u.userId))).toEqual([]);
    const csv = strFromU8(unzipSync(exportCsvZip(got))['profile.csv']!);
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(1);
  });

  it('works for a user with nothing logged', async () => {
    const u = await makeUser(ips, userIds);
    const empty = await buildExport(u.userId);
    expect(empty).toMatchObject({
      exercises: [],
      split: { days: [] },
      workoutDays: [],
      sets: [],
      habits: [],
      activityDays: [],
      healthDays: [],
      workouts: [],
      workoutHeart: [],
      googleConnection: null,
    });
    const sets = unzipSync(exportCsvZip(empty))['sets.csv']!;
    // A UTF-8 byte order mark first (so Excel reads names as UTF-8), then the header alone.
    expect([...sets.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(strFromU8(sets.subarray(3))).toBe(
      'id,exercise_id,date,weight_g,reps,e1rm_g,pr_kind,first_log,logged_at,weight_kg\r\n',
    );
  });
});

describe('exportCsvZip', () => {
  const ENTRIES = [
    'account.csv',
    'profile.csv',
    'exercises.csv',
    'split_days.csv',
    'split_day_exercises.csv',
    'workout_days.csv',
    'sets.csv',
    'habits.csv',
    'habit_ticks.csv',
    'activity_days.csv',
    'health_days.csv',
    'workouts.csv',
    'workout_heart.csv',
    'google_connection.csv',
  ];

  /** The zip unpacked: entry name → rows of cells (a simple RFC 4180 reader). */
  const unpack = (zip: Uint8Array) =>
    Object.fromEntries(
      Object.entries(unzipSync(zip)).map(([name, bytes]) => [name, parseCsv(strFromU8(bytes))]),
    );

  it('opens, with one file per table and snake_case headers', () => {
    const files = unpack(exportCsvZip(data));
    expect(Object.keys(files).sort()).toEqual([...ENTRIES].sort());
    expect(files['account.csv']![0]).toEqual([
      'email',
      'name',
      'email_verified',
      'image',
      'methods',
      'created_at',
    ]);
    expect(files['split_day_exercises.csv']).toEqual([
      ['split_day_id', 'exercise_id', 'position'],
      [a.push, a.bench, '0'],
      [a.push, a.old, '1'],
    ]);
    expect(files['habit_ticks.csv']).toEqual([
      ['habit_id', 'date'],
      [a.water, '2026-01-01'],
      [a.water, '2026-01-02'],
      [a.gone, '2026-01-03'],
    ]);
    expect(files['google_connection.csv']![0]).toEqual([
      'status',
      'connected_at',
      'last_synced_at',
      'google_email',
    ]);
    expect(files['google_connection.csv']![1]![3]).toBe('usera-google@example.com');
    expect(files['account.csv']![1]![3]).toBe('https://lh3.example.com/usera-picture');
    expect(files['profile.csv']![0]).toContain('time_zone');
    expect(files['profile.csv']![0]).not.toContain('user_id');
    const sets = files['sets.csv']!;
    expect(sets[0]).toEqual(expect.arrayContaining(['weight_g', 'weight_kg']));
    const col = (h: string) => sets[0]!.indexOf(h);
    expect(sets[1]![col('weight_g')]).toBe('102500');
    expect(sets[1]![col('weight_kg')]).toBe('102.5');
    expect(files['health_days.csv']).toEqual([
      [
        'date',
        'sleep_min',
        'in_bed_min',
        'deep_min',
        'light_min',
        'rem_min',
        'awake_min',
        'sleep_start',
        'sleep_end',
        'resting_hr',
        'hrv_ms',
        'synced_at',
      ],
      [
        '2026-01-01',
        '412',
        '462',
        '78',
        '231',
        '103',
        '41',
        '2025-12-31T23:10:00.000Z',
        '2026-01-01T07:12:00.000Z',
        '58',
        '42',
        '2026-01-02T03:00:00.000Z',
      ],
      ['2026-01-02', '', '', '', '', '', '', '', '', '60', '', '2026-01-02T03:00:00.000Z'],
    ]);
    expect(files['workouts.csv']).toEqual([
      ['id', 'kind', 'name', 'date', 'started_at', 'ended_at', 'pauses'],
      [
        a.session,
        'weights',
        'usera legs',
        '2026-01-01',
        '2026-01-01T10:00:00.000Z',
        '2026-01-01T11:00:00.000Z',
        expect.any(String),
      ],
    ]);
    expect(JSON.parse(files['workouts.csv']![1]![6]!)).toEqual(data.workouts[0]!.pauses);
    expect(files['workout_heart.csv']).toEqual([
      ['workout_id', 'avg_bpm', 'max_bpm', 'calories_kcal', 'series', 'complete', 'synced_at'],
      [a.session, '118', '151', '310', '[null,96,101]', 'true', '2026-01-01T12:00:00.000Z'],
    ]);
    for (const [name, rows] of Object.entries(files)) {
      for (const h of rows[0]!) expect(h, name).toMatch(/^[a-z0-9_]+$/);
      expect(rows[0], name).not.toContain('user_id');
    }
  });

  it('never holds a token or another user’s rows', () => {
    const text = Object.values(unzipSync(exportCsvZip(data)))
      .map((f) => strFromU8(f))
      .join('\n');
    expect(text).not.toMatch(/secret-|userb|usera-health-user/);
    expect(text).not.toContain(b.bench);
  });

  it('defuses formulas and quotes per RFC 4180', async () => {
    const u = await makeUser(ips, userIds);
    await addExercise(u.userId, '=HYPERLINK("x")');
    await addExercise(u.userId, '+1 press, "wide"');
    await addHabit(u.userId, '-2 coffees', { position: 0 });
    await addHabit(u.userId, '@sleep\nearly', { position: 1 });
    await addHabit(u.userId, '\t=cmd', { position: 2 });
    const files = unpack(exportCsvZip(await buildExport(u.userId)));
    const names = (rows: string[][]) => rows.slice(1).map((r) => r[rows[0]!.indexOf('name')]);
    expect(names(files['exercises.csv']!).sort()).toEqual(
      ['\'+1 press, "wide"', '\'=HYPERLINK("x")'].sort(),
    );
    expect(names(files['habits.csv']!)).toEqual(["'-2 coffees", "'@sleep\nearly", "'\t=cmd"]);
  });
});

describe('csvCell', () => {
  it('leaves plain values alone and writes nothing for null', () => {
    expect(csvCell('Bench press')).toBe('Bench press');
    expect(csvCell(42)).toBe('42');
    expect(csvCell(true)).toBe('true');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(['google', 'password'])).toBe('google password');
  });

  it('quotes commas, quotes and line breaks, doubling quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\r\nlines')).toBe('"two\r\nlines"');
  });

  it('prefixes a cell starting with = + - @, tab or carriage return with a quote mark', () => {
    expect(csvCell('\t=1+1')).toBe("'\t=1+1");
    expect(csvCell('\r=1+1')).toBe('"\'\r=1+1"');
    expect(csvCell('a\tb')).toBe('a\tb');
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('=A1,B1')).toBe('"\'=A1,B1"');
    expect(csvCell('a=1')).toBe('a=1');
  });
});

/** RFC 4180: CRLF rows, quoted cells with doubled quotes; strips the UTF-8 BOM. */
function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\r' && s[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += c;
  }
  return rows;
}
