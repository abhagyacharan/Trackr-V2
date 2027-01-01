import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  fakeHeart,
  fakeKcal,
  fakeRowCount,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';

// M8: the heart rate of finished workouts, read in syncUser against the fake Google
// (spec m8-workouts "wp3").
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { eq } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, workout, workoutHeart } = await import('@/server/db/schema');
const { HEART_SCOPE } = await import('@/modules/activity/scopes');
const { disconnect, syncUser } = await import('./sync');
const { HEART_WORKOUTS_PER_SYNC } = await import('./workout-heart');
const { getWorkoutSummary } = await import('@/server/data/workouts');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { m, makeUser, sync, workoutCounts } = await import('../../../tests/setup/lift-kit');
const { uuidv7 } = await import('../../../tests/setup/uuidv7');

type Pause = { from: string; to: string | null };
type User = Awaited<ReturnType<typeof makeUser>>;

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});
beforeEach(() => {
  fake.reset();
  fake.control.clientId = FAKE_CLIENT_ID;
});

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Connected and synced once, so each sync in a test is one short window. */
async function connected(withhold: ('sleep' | 'heart')[] = []): Promise<User> {
  const u = await makeUser(ips, userIds);
  fake.control.withhold = withhold;
  expect((await connectFlow(u)).location).toBe('/activity?connected=1');
  fake.control.withhold = [];
  await syncUser(u.userId);
  fake.calls.length = 0;
  return u;
}

/** A finished workout that ended `endedAgo` ms ago, written directly. */
async function addWorkout(
  userId: string,
  opts: {
    endedAgo?: number;
    lengthMs?: number;
    kind?: 'weights' | 'running';
    pauses?: (start: number) => Pause[];
  } = {},
) {
  const endedAt = new Date(Date.now() - (opts.endedAgo ?? 10 * MIN));
  const startedAt = new Date(endedAt.getTime() - (opts.lengthMs ?? HOUR));
  const id = uuidv7();
  await db.insert(workout).values({
    id,
    userId,
    kind: opts.kind ?? 'weights',
    date: startedAt.toISOString().slice(0, 10),
    startedAt,
    endedAt,
    pauses: opts.pauses?.(startedAt.getTime()) ?? [],
  });
  return { id, startedAt, endedAt };
}

const heartOf = async (id: string) =>
  (await db.select().from(workoutHeart).where(eq(workoutHeart.workoutId, id)))[0];
const connectionOf = async (userId: string) =>
  (await db.select().from(googleConnection).where(eq(googleConnection.userId, userId)))[0];
const daysOf = (userId: string) => db.$count(activityDay, eq(activityDay.userId, userId));

const heartCalls = () => fake.calls.filter((c) => c.dataType === 'heart-rate');
const calorieCalls = () => fake.calls.filter((c) => c.type === 'active-energy-burned');

/** syncUser, which must have stored the daily data whatever the heart rate read did. */
async function syncOk(u: User, now = new Date()) {
  expect(await syncUser(u.userId, { now })).toEqual({
    status: 'active',
    lastSyncedAt: now.toISOString(),
    error: null,
  });
  expect(await daysOf(u.userId)).toBe(fakeRowCount());
}

/** Runs a sync and `during` while its heart rate request waits for Google's answer. */
async function whileReading(u: User, during: () => Promise<unknown>) {
  fake.control.heartRateDelayMs = 400;
  const before = fake.heartReadsStarted();
  const run = syncUser(u.userId);
  try {
    await expect.poll(() => fake.heartReadsStarted(), { interval: 10 }).toBe(before + 1);
    await during();
    await run;
  } finally {
    fake.control.heartRateDelayMs = 0;
  }
  // Google answered with readings: only the write guard can have stopped them.
  expect(heartCalls().map((c) => c.status)).toEqual([200]);
}

describe('workout heart rate in syncUser', () => {
  it('full: one reconcile read of exactly the workout, stored complete, never read again', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    const now = new Date();
    await syncOk(u, now);

    expect(heartCalls().map((c) => [c.method, c.path, c.pageSize, c.start, c.end])).toEqual([
      [
        'GET',
        '/v4/users/me/dataTypes/heart-rate/dataPoints:reconcile',
        '10000',
        w.startedAt.toISOString(),
        w.endedAt.toISOString(),
      ],
    ]);
    expect(await heartOf(w.id)).toEqual({
      workoutId: w.id,
      userId: u.userId,
      ...fakeHeart(w.startedAt, w.endedAt),
      caloriesKcal: null,
      complete: true,
      syncedAt: now,
    });
    const { heart } = (await getWorkoutSummary(u.userId, w.id))!;
    expect(heart.state).toBe('full');
    expect(heart.series.length).toBeGreaterThanOrEqual(240);
    // Lifting does not ask for calories.
    expect(calorieCalls()).toEqual([]);

    await syncOk(u);
    expect(heartCalls()).toHaveLength(1);
  });

  it('sparse: a reading a minute gives the average and highest only', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    fake.control.heartRateEveryS = 60;
    await syncOk(u);
    const want = fakeHeart(w.startedAt, w.endedAt, { everyS: 60 });
    expect(await heartOf(w.id)).toMatchObject({ ...want, complete: true });
    const { heart } = (await getWorkoutSummary(u.userId, w.id))!;
    expect(heart).toMatchObject({ state: 'sparse', avg: want.avgBpm, max: want.maxBpm });
  });

  it('late: empty now writes nothing and is asked again; there at the next sync', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    fake.control.heartRateSyncedTo = w.startedAt.toISOString();
    await syncOk(u);
    expect(heartCalls()).toHaveLength(1);
    expect(await heartOf(w.id)).toBeUndefined();
    expect((await getWorkoutSummary(u.userId, w.id))!.heart.state).toBe('waiting');

    fake.control.heartRateSyncedTo = null;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt),
      complete: true,
    });
  });

  it('partly synced is stored at once, then completed', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    const half = w.startedAt.getTime() + 30 * MIN;
    fake.control.heartRateSyncedTo = new Date(half).toISOString();
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt, { skip: (at) => at >= half }),
      complete: false,
    });
    fake.control.heartRateSyncedTo = null;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt),
      complete: true,
    });
  });

  it('a gap in the readings stays null and does not hold completeness back', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    const from = w.startedAt.getTime() + 10 * MIN;
    const to = from + 5 * MIN;
    fake.control.heartRateGap = {
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
    };
    await syncOk(u);
    const row = await heartOf(w.id);
    expect(row).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt, { skip: (at) => at >= from && at < to }),
      complete: true,
    });
    expect(row.series.slice(41, 59).every((v) => v === null)).toBe(true);
  });

  it('empty after 48 hours: complete without values, not asked again', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId, { endedAgo: 49 * HOUR, kind: 'running' });
    fake.control.heartRateEmpty = true;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      avgBpm: null,
      maxBpm: null,
      caloriesKcal: null,
      complete: true,
    });
    expect((await getWorkoutSummary(u.userId, w.id))!.heart.state).toBe('missing');
    await syncOk(u);
    expect(heartCalls()).toHaveLength(1);
    expect(calorieCalls()).toEqual([]);
  });

  it('partial readings are final after 48 hours', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId, { endedAgo: 49 * HOUR });
    fake.control.heartRateSyncedTo = new Date(w.startedAt.getTime() + 20 * MIN).toISOString();
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({ complete: true });
  });

  it('several pages give the same as one', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    fake.control.heartRateEveryS = 1;
    fake.control.maxPageSize = 700;
    await syncOk(u);
    expect(heartCalls()).toHaveLength(6);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt, { everyS: 1 }),
      complete: true,
    });
  });

  it('pauses: their readings do not count for the average and highest', async () => {
    const u = await connected();
    // Paused for the middle 20 minutes, on whole steps.
    const w = await addWorkout(u.userId, {
      pauses: (s) => [
        {
          from: new Date(s + 20 * MIN).toISOString(),
          to: new Date(s + 40 * MIN).toISOString(),
        },
      ],
    });
    await syncOk(u);
    const at = (min: number) => new Date(w.startedAt.getTime() + min * MIN);
    const parts = [fakeHeart(at(0), at(20)), fakeHeart(at(40), w.endedAt)];
    const counted = parts.flatMap((p) => p.series).filter((v) => v != null);
    expect(await heartOf(w.id)).toMatchObject({
      series: fakeHeart(w.startedAt, w.endedAt).series,
      avgBpm: Math.round(counted.reduce((a, b) => a + b, 0) / counted.length),
      maxBpm: Math.max(...parts.map((p) => p.maxBpm)),
    });
  });

  it('every reading twice (two devices) changes nothing', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    fake.control.heartRateDoubled = true;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject(fakeHeart(w.startedAt, w.endedAt));
  });

  it('points of an unknown shape are skipped and counted, never shown', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    fake.control.junkHealthPoints = true;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject(fakeHeart(w.startedAt, w.endedAt));
    expect(logs.lines).toContain('[fitbit] workout heart: 1 points skipped');
  });

  it('a run also gets its active calories', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId, { kind: 'running', lengthMs: 30 * MIN });
    await syncOk(u);
    expect(calorieCalls().map((c) => [c.method, c.start, c.end])).toEqual([
      ['POST', w.startedAt.toISOString(), w.endedAt.toISOString()],
    ]);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt),
      caloriesKcal: fakeKcal(w.startedAt, w.endedAt),
      complete: true,
    });
  });

  it('calories that cannot be read now keep the heart rate and are asked again', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId, { kind: 'running' });
    fake.control.caloriesStatus = 503;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(w.startedAt, w.endedAt),
      caloriesKcal: null,
      complete: false,
    });
    fake.control.caloriesStatus = null;
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      caloriesKcal: fakeKcal(w.startedAt, w.endedAt),
      complete: true,
    });
  });
});

describe('workout heart rate: which workouts', () => {
  it('nothing to read makes no request: none, running, over 3 days old, ending later', async () => {
    const u = await connected();
    await syncOk(u);
    await addWorkout(u.userId, { endedAgo: 72 * HOUR + MIN });
    await addWorkout(u.userId, { endedAgo: -30 * MIN });
    await db.insert(workout).values({
      id: uuidv7(),
      userId: u.userId,
      kind: 'running',
      date: new Date().toISOString().slice(0, 10),
      startedAt: new Date(Date.now() - HOUR),
    });
    await syncOk(u);
    expect(heartCalls()).toEqual([]);
    expect(calorieCalls()).toEqual([]);
    expect((await workoutCounts(u.userId)).hearts).toBe(0);
  });

  it('without the heart scope nothing is read', async () => {
    const u = await connected(['heart']);
    await addWorkout(u.userId);
    await syncOk(u);
    expect(heartCalls()).toEqual([]);
  });

  it('another user’s workout is never read or written', async () => {
    const a = await connected();
    const wa = await addWorkout(a.userId);
    const b = await connected();
    const wb = await addWorkout(b.userId, { endedAgo: 3 * HOUR });
    fake.calls.length = 0;
    await syncOk(b);
    expect(heartCalls().map((c) => c.start)).toEqual([wb.startedAt.toISOString()]);
    expect(await heartOf(wa.id)).toBeUndefined();
    expect(await heartOf(wb.id)).toMatchObject({ userId: b.userId });

    // And B's withdrawal leaves A's stored heart rate alone.
    await syncOk(a);
    await addWorkout(b.userId);
    fake.control.heartRateStatus = 403;
    await syncOk(b);
    expect(await workoutCounts(b.userId)).toEqual({ workouts: 2, hearts: 0 });
    expect(await heartOf(wa.id)).toMatchObject({ userId: a.userId, complete: true });
  });

  it(`oldest first, at most ${HEART_WORKOUTS_PER_SYNC} a sync; the rest at the next`, async () => {
    const u = await connected();
    const starts: string[] = [];
    for (let i = 0; i < HEART_WORKOUTS_PER_SYNC + 2; i++) {
      const w = await addWorkout(u.userId, { endedAgo: (i + 1) * HOUR, lengthMs: 10 * MIN });
      starts.unshift(w.startedAt.toISOString());
    }
    await syncOk(u);
    expect(heartCalls().map((c) => c.start)).toEqual(starts.slice(0, HEART_WORKOUTS_PER_SYNC));
    await syncOk(u);
    expect(heartCalls().map((c) => c.start)).toEqual(starts);
  });
});

describe('workout heart rate: failures never touch the daily sync', () => {
  it('403 for the scope: the scope and everything from it go, the workout stays', async () => {
    const u = await connected();
    const old = await addWorkout(u.userId, { endedAgo: 5 * HOUR });
    await syncOk(u);
    expect(await heartOf(old.id)).toBeDefined();
    await addWorkout(u.userId);
    await addWorkout(u.userId, { endedAgo: 2 * HOUR });
    fake.calls.length = 0;
    fake.control.heartRateStatus = 403;
    await syncOk(u);
    expect(heartCalls()).toHaveLength(1);
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 3, hearts: 0 });
    expect((await connectionOf(u.userId)).scopes).not.toContain(HEART_SCOPE);
    expect((await getWorkoutSummary(u.userId, old.id))!.heart.state).toBe('denied');
    await syncOk(u);
    expect(heartCalls()).toHaveLength(1);
  });

  it('another 403 keeps the scope and what is stored', async () => {
    const u = await connected();
    const old = await addWorkout(u.userId, { endedAgo: 5 * HOUR });
    await syncOk(u);
    await addWorkout(u.userId);
    fake.control.healthForbidden = { type: 'heart-rate', reason: 'SERVICE_DISABLED' };
    await syncOk(u);
    expect((await connectionOf(u.userId)).scopes).toContain(HEART_SCOPE);
    expect(await heartOf(old.id)).toBeDefined();
    expect(logs.lines).toContain('[fitbit] workout heart read failed (forbidden)');
  });

  it.each([429, 500, 503] as const)(
    '%i: the run ends after one request, the daily sync is saved, the next one reads it',
    async (status) => {
      const u = await connected();
      const w = await addWorkout(u.userId);
      await addWorkout(u.userId, { endedAgo: 2 * HOUR });
      fake.control.heartRateStatus = status;
      await syncOk(u);
      expect(heartCalls().map((c) => c.status)).toEqual([status]);
      expect((await workoutCounts(u.userId)).hearts).toBe(0);
      fake.control.heartRateStatus = null;
      await syncOk(u);
      expect(await heartOf(w.id)).toMatchObject({ complete: true });
      expect((await workoutCounts(u.userId)).hearts).toBe(2);
    },
  );
});

describe('workout heart rate: changes while Google answers', () => {
  it('times edited: nothing is stored for the old ones, the next sync reads the new', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    const startedAt = new Date(w.startedAt.getTime() + 10 * MIN);
    await whileReading(u, () =>
      sync(u, [
        m.workout({
          id: w.id,
          startedAt: startedAt.toISOString(),
          endedAt: w.endedAt.toISOString(),
        }),
      ]),
    );
    expect(await heartOf(w.id)).toBeUndefined();
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject(fakeHeart(startedAt, w.endedAt));
  });

  it('times edited long after: read again for the new ones, after the recent workouts', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    await syncOk(u);
    // Ten days later in effect: the same workout, moved back.
    const days10 = 10 * 24 * HOUR;
    const old = {
      startedAt: new Date(w.startedAt.getTime() - days10),
      endedAt: new Date(w.endedAt.getTime() - days10),
    };
    await db.update(workout).set(old).where(eq(workout.id, w.id));
    await syncOk(u);
    expect(heartCalls()).toHaveLength(1); // complete: not asked again

    const startedAt = new Date(old.startedAt.getTime() + 10 * MIN);
    await sync(u, [
      m.workout({
        id: w.id,
        startedAt: startedAt.toISOString(),
        endedAt: old.endedAt.toISOString(),
      }),
    ]);
    expect((await getWorkoutSummary(u.userId, w.id))!.heart).toMatchObject({
      state: 'waiting',
      avg: null,
    });
    await db
      .update(googleConnection)
      .set({ status: 'expired' })
      .where(eq(googleConnection.userId, u.userId));
    expect((await getWorkoutSummary(u.userId, w.id))!.heart.state).toBe('expired');
    await db
      .update(googleConnection)
      .set({ status: 'active' })
      .where(eq(googleConnection.userId, u.userId));
    await syncOk(u);
    expect(await heartOf(w.id)).toMatchObject({
      ...fakeHeart(startedAt, old.endedAt),
      complete: true,
    });
    expect((await getWorkoutSummary(u.userId, w.id))!.heart.state).toBe('full');
  });

  it('a pause edited: nothing is stored either', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    const at = (min: number) => new Date(w.startedAt.getTime() + min * MIN).toISOString();
    await whileReading(u, () =>
      sync(u, [
        m.workout({
          id: w.id,
          startedAt: at(0),
          endedAt: w.endedAt.toISOString(),
          pauses: [{ from: at(5), to: at(9) }],
        }),
      ]),
    );
    expect(await heartOf(w.id)).toBeUndefined();
  });

  it('a workout deleted: nothing comes back', async () => {
    const u = await connected();
    const w = await addWorkout(u.userId);
    await whileReading(u, () => sync(u, [m.delWorkout(w.id)]));
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 0, hearts: 0 });
  });

  it('a disconnect: no heart rate is left behind', async () => {
    const u = await connected();
    await addWorkout(u.userId);
    await whileReading(u, () => disconnect(u.userId));
    expect(await connectionOf(u.userId)).toBeUndefined();
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: 0 });
  });

  it('a reconnect to another account: the old account’s heart rate is not stored', async () => {
    const u = await connected();
    await addWorkout(u.userId);
    await whileReading(u, async () => {
      fake.control.healthUserId = 'fake-health-user-2';
      expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    });
    expect((await connectionOf(u.userId)).healthUserId).toBe('fake-health-user-2');
    expect((await workoutCounts(u.userId)).hearts).toBe(0);
  });
});

it('never logs a token, a code, an email or a reading', () => {
  expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  const ours = logs.lines.filter((l) => l.includes('workout heart'));
  expect(ours.length).toBeGreaterThan(0);
  for (const l of ours) {
    expect(l).toMatch(/^\[fitbit\] workout heart(: \d+ points skipped| read failed \([a-z_]+\))$/);
  }
});
