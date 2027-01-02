import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { weekStart } from '@/modules/progress/streak';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { googleConnection, profile, user as userTable } from '@/server/db/schema';
import { STREAK_WINDOW_WEEKS, currentWeek } from '@/server/data/today';
import { cleanup } from '../../../../tests/setup/auth-kit';
import {
  addExercise,
  addHabit,
  addSplit,
  addTicks,
  getToday,
  m,
  makeUser,
  sync,
} from '../../../../tests/setup/lift-kit';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);
const today = () => todayIn('UTC');
const day = (n: number) => addDays(today(), n);

describe('GET /api/today: access and dates', () => {
  it('answers 401 JSON when signed out (not a redirect)', async () => {
    const res = await getToday(null, today());
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('answers 400 for a bad or out-of-range date', async () => {
    const u = await user();
    for (const date of ['', 'yesterday', '2026-02-30', '1999-12-31', day(2)]) {
      const res = await getToday(u, date);
      expect(res.status, date).toBe(400);
      expect(res.body.error).toBe('invalid_date');
    }
    expect((await getToday(u, '2000-01-01')).status).toBe(200);
    expect((await getToday(u, day(1))).status).toBe(200);
  });

  it('reads today + 1 in the profile time zone', async () => {
    const u = await user();
    await db
      .update(profile)
      .set({ timeZone: 'Pacific/Kiritimati' })
      .where(eq(profile.userId, u.userId));
    const tomorrowThere = addDays(todayIn('Pacific/Kiritimati'), 1);
    expect((await getToday(u, tomorrowThere)).status).toBe(200);
    expect((await getToday(u, addDays(tomorrowThere, 1))).status).toBe(400);
  });
});

describe('GET /api/today: the bootstrap', () => {
  it('is empty for a new user, with the verify banner', async () => {
    const u = await user();
    const res = await getToday(u, today());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      date: today(),
      ready: null,
      workout: null,
      profile: { units: 'kg', timeZone: 'UTC', daysPerWeek: 3 },
      splitDays: [],
      chosenDayId: null,
      nextUp: { dayId: null, isRest: false, trainAnyway: null },
      trainedToday: false,
      exercises: [],
      todaySets: [],
      banners: { verifyEmail: true, fitbitReconnect: false },
      habits: [],
      week: { start: weekStart(today()), gymDates: [], streakBefore: 0 },
    });
    await db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, u.userId));
    expect((await getToday(u, today())).body.data?.banners.verifyEmail).toBe(false);
  });

  it('gives split days, last session, bests, today’s sets and next up', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    const press = await addExercise(u.userId, 'Overhead press');
    const old = await addExercise(u.userId, 'Old lift', { archived: true });
    const gone = await addExercise(u.userId, 'Gone lift', { archived: true });
    const [push, pull, rest] = await addSplit(u.userId, [
      { name: 'Push', exerciseIds: [press, bench] },
      { name: 'Pull' },
      { name: 'Rest', isRest: true },
    ]);

    const s1 = m.upsert({ exerciseId: bench, date: day(-4), weightG: 80_000, reps: 5 });
    const s2 = m.upsert({ exerciseId: bench, date: day(-2), weightG: 82_500, reps: 5 });
    const s3 = m.upsert({ exerciseId: bench, date: day(-2), weightG: 70_000, reps: 8 });
    const s4 = m.upsert({ exerciseId: bench, date: today(), weightG: 85_000, reps: 5 });
    const s5 = m.upsert({ exerciseId: old, date: today(), weightG: 20_000, reps: 10 });
    const later = m.upsert({ exerciseId: bench, date: day(1), weightG: 200_000, reps: 5 });
    const r = await sync(u, [s1, s2, s3, s4, s5, later]);
    expect(r.rejected).toEqual([]);

    const res = await getToday(u, today());
    const data = res.body.data!;
    expect(data.splitDays).toEqual([
      {
        id: push,
        name: 'Push',
        isRest: false,
        position: 0,
        exerciseIds: [press, bench],
        lastTrained: today(),
        trainedBefore: day(-4),
      },
      {
        id: pull,
        name: 'Pull',
        isRest: false,
        position: 1,
        exerciseIds: [],
        lastTrained: day(-2),
        trainedBefore: null,
      },
      {
        id: rest,
        name: 'Rest',
        isRest: true,
        position: 2,
        exerciseIds: [],
        lastTrained: null,
        trainedBefore: null,
      },
    ]);
    // Today's first set recorded the next day after Pull (2 days ago): the Rest entry was
    // taken by yesterday, so the rotation wrapped to Push.
    expect(data.chosenDayId).toBe(push);
    expect(data.nextUp).toEqual({ dayId: push, isRest: false, trainAnyway: null });
    expect(data.trainedToday).toBe(true);

    expect(data.exercises.map((e) => e.name)).toEqual([
      'Bench press',
      'Old lift',
      'Overhead press',
    ]);
    expect(data.exercises.map((e) => e.id)).not.toContain(gone);
    const b = data.exercises.find((e) => e.id === bench)!;
    expect(b).toMatchObject({
      kind: 'weights',
      perDumbbell: false,
      muscle: null,
      subgroup: null,
      catalogKey: null,
    });
    expect(b.lastSession?.date).toBe(day(-2));
    expect(b.lastSession?.sets.map((s) => s.id)).toEqual([s2.set.id, s3.set.id]);
    expect(b.lastSession?.sets[0]).toMatchObject({
      exerciseId: bench,
      date: day(-2),
      weightG: 82_500,
      reps: 5,
      prKind: 'both',
      firstLog: false,
      loggedAt: s2.set.loggedAt,
    });
    // Up to and including today, never later.
    expect(b.bestByReps).toEqual({ 5: 85_000, 8: 70_000 });
    expect(b.bestE1rmG).toBe(99_167);
    expect(data.exercises.find((e) => e.id === old)?.archived).toBe(true);
    expect(data.exercises.find((e) => e.id === press)).toMatchObject({
      lastSession: null,
      bestByReps: {},
      bestE1rmG: null,
    });

    expect(data.todaySets.map((s) => s.id)).toEqual([s4.set.id, s5.set.id]);
    expect(data.todaySets[0].prKind).toBe('both');
  });

  it('shows Rest the day after training before a Rest entry, with Train anyway', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Squat');
    const [, legs, rest, upper] = await addSplit(u.userId, [
      { name: 'Push' },
      { name: 'Legs' },
      { name: 'Rest', isRest: true },
      { name: 'Upper' },
    ]);
    await sync(u, [
      m.choose(day(-1), legs),
      m.upsert({ exerciseId: ex, date: day(-1), weightG: 100_000, reps: 5 }),
    ]);
    const data = (await getToday(u, today())).body.data!;
    expect(data.nextUp).toEqual({ dayId: rest, isRest: true, trainAnyway: upper });
    expect(data.trainedToday).toBe(false);
    // The day after: the rest was taken.
    expect((await getToday(u, day(1))).body.data?.nextUp.dayId).toBe(upper);
  });
});

describe('GET /api/today: habits, week and target (M2)', () => {
  it('lists active habits in order, ticked on the date asked for', async () => {
    const u = await user();
    const water = await addHabit(u.userId, 'Water', { position: 1 });
    const creatine = await addHabit(u.userId, 'Creatine', { position: 0 });
    const old = await addHabit(u.userId, 'Old habit', { position: 2, archived: true });
    await addTicks(u.userId, water, [today()]);
    await addTicks(u.userId, creatine, [day(-1)]);
    await addTicks(u.userId, old, [today()]);

    const now = (await getToday(u, today())).body.data!;
    expect(now.habits).toEqual([
      { id: creatine, name: 'Creatine', position: 0, doneToday: false },
      { id: water, name: 'Water', position: 1, doneToday: true },
    ]);
    const yesterday = (await getToday(u, day(-1))).body.data!;
    expect(yesterday.habits.map((h) => [h.name, h.doneToday])).toEqual([
      ['Creatine', true],
      ['Water', false],
    ]);
  });

  it('gives the target and this week’s gym dates with the streak before it', async () => {
    const u = await user();
    await db.update(profile).set({ daysPerWeek: 2 }).where(eq(profile.userId, u.userId));
    const ex = await addExercise(u.userId, 'Squat');
    const mon = weekStart(today());
    // Two weeks ago: 1 day (missed); last week: 2 days (met); this week: today, twice.
    const dates = [addDays(mon, -14), addDays(mon, -7), addDays(mon, -6), today(), today()];
    const r = await sync(
      u,
      dates.map((date) => m.upsert({ exerciseId: ex, date, weightG: 100_000, reps: 5 })),
    );
    expect(r.rejected).toEqual([]);

    const data = (await getToday(u, today())).body.data!;
    expect(data.profile.daysPerWeek).toBe(2);
    expect(data.week).toEqual({ start: mon, gymDates: [today()], streakBefore: 1 });
    // The week is today's, whatever date is asked for.
    expect((await getToday(u, addDays(mon, -7))).body.data!.week).toEqual(data.week);
  });

  it('counts a streak longer than the first window of weeks read', async () => {
    const u = await user();
    await db.update(profile).set({ daysPerWeek: 1 }).where(eq(profile.userId, u.userId));
    const ex = await addExercise(u.userId, 'Squat');
    const mon = weekStart(today());
    const weeksBack = (ns: number[]) =>
      sync(
        u,
        ns.map((n) =>
          m.upsert({ exerciseId: ex, date: addDays(mon, -7 * n), weightG: 60_000, reps: 5 }),
        ),
      );
    // Met every week from 1 to W + 2 back: past the window, so it widens.
    const W = STREAK_WINDOW_WEEKS;
    await weeksBack(Array.from({ length: W + 2 }, (_, i) => i + 1));
    expect((await getToday(u, today())).body.data!.week.streakBefore).toBe(W + 2);
    expect(await currentWeek(u.userId, today(), 1, 2)).toEqual({
      start: mon,
      gymDates: [],
      streakBefore: W + 2,
    });

    // A missed week W + 3 back, then met again before it: the run stops at the gap.
    await weeksBack([W + 4, W + 5]);
    expect((await getToday(u, today())).body.data!.week.streakBefore).toBe(W + 2);
  });

  it('stops at a missed week exactly at the window edge', async () => {
    const u = await user();
    await db.update(profile).set({ daysPerWeek: 1 }).where(eq(profile.userId, u.userId));
    const ex = await addExercise(u.userId, 'Squat');
    const mon = weekStart(today());
    // Met weeks 1..3 back, week 4 missed, week 5 met; a window of 3 or 4 weeks.
    await sync(
      u,
      [1, 2, 3, 5].map((n) =>
        m.upsert({ exerciseId: ex, date: addDays(mon, -7 * n), weightG: 60_000, reps: 5 }),
      ),
    );
    for (const w of [1, 3, 4, 12]) {
      expect((await currentWeek(u.userId, today(), 1, w)).streakBefore, `window ${w}`).toBe(3);
    }
  });
});

describe('ownership: user B against user A', () => {
  it('never shows A’s exercises, sets, split or days to B', async () => {
    const a = await user();
    const b = await user();
    const ex = await addExercise(a.userId, 'Bench press');
    const [push] = await addSplit(a.userId, [{ name: 'Push', exerciseIds: [ex] }]);
    await sync(a, [
      m.upsert({ exerciseId: ex, date: day(-1), weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: ex, date: today(), weightG: 62_500, reps: 5 }),
    ]);
    const seenByA = (await getToday(a, today())).body.data!;
    expect(seenByA.exercises).toHaveLength(1);
    expect(seenByA.chosenDayId).toBe(push);

    const seenByB = (await getToday(b, today())).body.data!;
    expect(seenByB.exercises).toEqual([]);
    expect(seenByB.todaySets).toEqual([]);
    expect(seenByB.splitDays).toEqual([]);
    expect(seenByB.chosenDayId).toBeNull();
    expect(seenByB.trainedToday).toBe(false);
    expect(JSON.stringify(seenByB)).not.toContain(ex);
  });

  it('never shows A’s habits, ticks or gym days to B', async () => {
    const a = await user();
    const b = await user();
    const ex = await addExercise(a.userId, 'Bench press');
    const h = await addHabit(a.userId, 'Water');
    await sync(a, [
      m.upsert({ exerciseId: ex, date: today(), weightG: 60_000, reps: 5 }),
      m.tick(h, today()),
    ]);
    expect((await getToday(a, today())).body.data!.habits).toHaveLength(1);
    const seenByB = (await getToday(b, today())).body.data!;
    expect(seenByB.habits).toEqual([]);
    expect(seenByB.week.gymDates).toEqual([]);
    expect(JSON.stringify(seenByB)).not.toContain(h);
  });
});

describe('GET /api/today: the Fitbit reconnect banner', () => {
  const connect = (userId: string, status: 'active' | 'expired' | 'error') =>
    db.insert(googleConnection).values({
      userId,
      healthUserId: `h-${userId}`,
      scopes: 'x',
      refreshTokenEnc: Buffer.from('r'),
      accessTokenEnc: Buffer.from('a'),
      accessExpiresAt: new Date(),
      status,
    });

  it('is true only while the connection is expired, and only for its owner', async () => {
    const a = await user();
    const b = await user();
    expect((await getToday(a, today())).body.data?.banners.fitbitReconnect).toBe(false);
    await connect(b.userId, 'expired');
    expect((await getToday(a, today())).body.data?.banners.fitbitReconnect).toBe(false);
    expect((await getToday(b, today())).body.data?.banners.fitbitReconnect).toBe(true);
    await connect(a.userId, 'active');
    expect((await getToday(a, today())).body.data?.banners.fitbitReconnect).toBe(false);
    await db
      .update(googleConnection)
      .set({ status: 'error' })
      .where(eq(googleConnection.userId, a.userId));
    expect((await getToday(a, today())).body.data?.banners.fitbitReconnect).toBe(false);
    await db
      .update(googleConnection)
      .set({ status: 'expired' })
      .where(eq(googleConnection.userId, a.userId));
    expect((await getToday(a, today())).body.data?.banners.fitbitReconnect).toBe(true);
  });
});

describe('exercise subgroups', () => {
  it("lists an adopted exercise with the catalogue's subgroup", async () => {
    const u = await user();
    const adopt = m.adopt('face-pull');
    expect((await sync(u, [adopt])).applied).toEqual([adopt.mid]);
    const data = (await getToday(u, today())).body.data!;
    expect(data.exercises.find((e) => e.id === adopt.id)).toMatchObject({
      muscle: 'shoulders',
      subgroup: 'rear_delt',
      catalogKey: 'face-pull',
    });
  });
});
