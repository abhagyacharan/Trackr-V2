import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { account, profile, user } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, addHabit, addSplit, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import { upsertActivityDays, upsertHealthDays } from './activity';
import { AccountNotFoundError, getSettings } from './settings';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

describe('getSettings', () => {
  it('gives a new password account with empty counts', async () => {
    const u = await makeUser(ips, userIds);
    const [row] = await db.select().from(user).where(eq(user.id, u.userId));
    const s = await getSettings(u.userId);
    expect(s).toEqual({
      account: {
        email: row!.email,
        name: 'Test Lifter',
        emailVerified: false,
        methods: ['password'],
        createdAt: row!.createdAt.toISOString(),
      },
      profile: { units: 'kg', timeZone: 'UTC', daysPerWeek: null },
      counts: { sets: 0, daysLogged: 0, fitbitDays: 0, habits: 0, exercises: 0, splitDays: 0 },
    });
  });

  it('counts everything the user owns, archived rows included, and only theirs', async () => {
    const u = await makeUser(ips, userIds);
    const other = await makeUser(ips, userIds);
    await db
      .update(profile)
      .set({ units: 'lb', timeZone: 'Asia/Kolkata', daysPerWeek: 4 })
      .where(eq(profile.userId, u.userId));
    const bench = await addExercise(u.userId, 'Bench press');
    await addExercise(u.userId, 'Old curl', { archived: true });
    await addSplit(u.userId, [
      { name: 'Push', exerciseIds: [bench] },
      { name: 'Rest', isRest: true },
    ]);
    await sync(u, [
      m.upsert({ exerciseId: bench, date: '2026-01-01', weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: bench, date: '2026-01-01', weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: bench, date: '2026-01-03', weightG: 62_500, reps: 5 }),
    ]);
    await addHabit(u.userId, 'Water');
    await addHabit(u.userId, 'Stretch', { archived: true });
    await upsertActivityDays(
      u.userId,
      {
        '2026-01-01': { steps: 1, activeMinutes: 1, caloriesKcal: 1, distanceM: 1 },
        '2026-01-02': { steps: null, activeMinutes: null, caloriesKcal: 1, distanceM: null },
      },
      new Date(),
    );
    // A health_day on an existing date adds nothing; on a new date it adds one.
    await upsertHealthDays(
      u.userId,
      { '2026-01-02': { restingHr: 55 }, '2026-01-03': { sleepMin: 400 } },
      new Date(),
    );
    // The other user's rows never count.
    await upsertHealthDays(other.userId, { '2026-02-01': { sleepMin: 300 } }, new Date());
    const theirs = await addExercise(other.userId, 'Squat');
    await sync(other, [m.upsert({ exerciseId: theirs, date: '2026-01-05', weightG: 1, reps: 1 })]);

    const s = await getSettings(u.userId);
    expect(s.profile).toEqual({ units: 'lb', timeZone: 'Asia/Kolkata', daysPerWeek: 4 });
    expect(s.counts).toEqual({
      sets: 3,
      daysLogged: 2,
      fitbitDays: 3,
      habits: 2,
      exercises: 2,
      splitDays: 2,
    });
    expect((await getSettings(other.userId)).counts).toMatchObject({
      sets: 1,
      exercises: 1,
      fitbitDays: 1,
    });
  });

  it('lists Google first, then the password, and only the methods it knows', async () => {
    const u = await makeUser(ips, userIds);
    const row = (providerId: string) => ({
      id: randomUUID(),
      accountId: randomUUID(),
      providerId,
      userId: u.userId,
      updatedAt: new Date(),
    });
    await db.insert(account).values([row('google'), row('github')]);
    expect((await getSettings(u.userId)).account.methods).toEqual(['google', 'password']);

    await db
      .delete(account)
      .where(and(eq(account.userId, u.userId), eq(account.providerId, 'credential')));
    expect((await getSettings(u.userId)).account.methods).toEqual(['google']);
  });

  it('throws for a user that does not exist', async () => {
    await expect(getSettings('no-such-user')).rejects.toBeInstanceOf(Error);
    await expect(getSettings('no-such-user')).rejects.toSatisfy(
      (e) => e instanceof AccountNotFoundError || (e as Error).name === 'ProfileNotFoundError',
    );
  });
});
