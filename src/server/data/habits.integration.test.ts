import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { habit, profile } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addHabit, addTicks, makeUser } from '../../../tests/setup/lift-kit';
import { getHabits } from './habits';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);

describe('getHabits', () => {
  it('is empty for a new user', async () => {
    const u = await user();
    expect(await getHabits(u.userId)).toEqual({ active: [], archived: [] });
  });

  it('lists active by position and archived newest first, with the last 7 days', async () => {
    const u = await user();
    const today = todayIn('UTC');
    const day = (n: number) => addDays(today, n);
    const water = await addHabit(u.userId, 'Water', { position: 1 });
    const creatine = await addHabit(u.userId, 'Creatine', { position: 0 });
    const old = await addHabit(u.userId, 'Old', { position: 0, archived: true });
    const older = await addHabit(u.userId, 'Older', { position: 0 });
    await db
      .update(habit)
      .set({ archivedAt: new Date(Date.now() - 86_400_000) })
      .where(eq(habit.id, older));
    // Outside the window (day −7, tomorrow) do not show.
    await addTicks(u.userId, water, [day(-7), day(-6), day(-1), today, day(1)]);
    await addTicks(u.userId, old, [day(-3)]);

    const lists = await getHabits(u.userId);
    expect(lists.active).toEqual([
      {
        id: creatine,
        name: 'Creatine',
        position: 0,
        archived: false,
        last7: [false, false, false, false, false, false, false],
      },
      {
        id: water,
        name: 'Water',
        position: 1,
        archived: false,
        last7: [true, false, false, false, false, true, true],
      },
    ]);
    expect(lists.archived.map((h) => [h.id, h.archived])).toEqual([
      [old, true],
      [older, true],
    ]);
    expect(lists.archived[0].last7).toEqual([false, false, false, true, false, false, false]);
  });

  it('reads the last 7 days in the profile time zone', async () => {
    const u = await user();
    await db
      .update(profile)
      .set({ timeZone: 'Pacific/Auckland' })
      .where(eq(profile.userId, u.userId));
    const h = await addHabit(u.userId, 'Stretch');
    // 2026-12-13 12:30 UTC is already Monday 14 Dec in Auckland.
    const now = new Date('2026-12-13T12:30:00Z');
    await addTicks(u.userId, h, ['2026-12-14', '2026-12-08', '2026-12-07']);
    const { active } = await getHabits(u.userId, now);
    expect(active[0].last7).toEqual([true, false, false, false, false, false, true]);
  });

  it('never shows A’s habits to B', async () => {
    const a = await user();
    const b = await user();
    const h = await addHabit(a.userId, 'Water');
    await addTicks(a.userId, h, [todayIn('UTC')]);
    expect((await getHabits(a.userId)).active).toHaveLength(1);
    expect(await getHabits(b.userId)).toEqual({ active: [], archived: [] });
  });
});
