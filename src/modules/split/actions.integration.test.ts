import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { exercise, splitDay } from '@/server/db/schema';
import { getSplitEditor } from '@/server/data/split';
import { cleanup } from '../../../tests/setup/auth-kit';
import { acting } from '../../../tests/setup/action-kit';
import { addExercise, addSplit, makeUser, type TestUser } from '../../../tests/setup/lift-kit';
import type { SplitEditorDto } from './types';

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const a = await import('./actions');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));
const as = async (): Promise<TestUser> => (acting.user = await makeUser(ips, userIds));
const MISSING = '0190aaaa-0000-7000-8000-000000000000';

const ok = <T>(r: { ok: true; data: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
const names = (d: SplitEditorDto) => d.days.map((x) => x.name);
const positions = (d: SplitEditorDto) => d.days.map((x) => x.position);

describe('split days', () => {
  it('creates, renames and deletes with positions kept 0..n', async () => {
    await as();
    ok(await a.createSplitDay({ name: '  Push ', isRest: false }));
    ok(await a.createSplitDay({ name: 'Pull', isRest: false }));
    const made = ok(await a.createSplitDay({ name: 'Rest', isRest: true }));
    expect(names(made)).toEqual(['Push', 'Pull', 'Rest']);
    expect(positions(made)).toEqual([0, 1, 2]);
    expect(made.days[2]).toMatchObject({ isRest: true, exercises: [] });

    const renamed = ok(await a.renameSplitDay({ id: made.days[1]!.id, name: 'Pull day' }));
    expect(names(renamed)).toEqual(['Push', 'Pull day', 'Rest']);

    const deleted = ok(await a.deleteSplitDay({ id: made.days[0]!.id }));
    expect(names(deleted)).toEqual(['Pull day', 'Rest']);
    expect(positions(deleted)).toEqual([0, 1]);
  });

  it('validates names', async () => {
    await as();
    for (const name of ['', '  ', 'x'.repeat(31)]) {
      expect((await a.createSplitDay({ name, isRest: false })).ok, name).toBe(false);
    }
    expect((await a.createSplitDay({ name: 'x'.repeat(30), isRest: false })).ok).toBe(true);
  });

  it('reorders only with exactly the user day ids', async () => {
    const u = await as();
    const [d1, d2, d3] = await addSplit(u.userId, [{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
    const out = ok(await a.reorderSplitDays({ ids: [d3!, d1!, d2!] }));
    expect(names(out)).toEqual(['C', 'A', 'B']);
    expect(positions(out)).toEqual([0, 1, 2]);
    for (const ids of [
      [d1!, d2!],
      [d1!, d2!, d3!, MISSING],
      [d1!, d1!, d2!],
      [d1!, d2!, MISSING],
    ]) {
      expect(await a.reorderSplitDays({ ids })).toEqual({ ok: false, error: 'invalid' });
    }
    expect(names(await getSplitEditor(u.userId))).toEqual(['C', 'A', 'B']);
  });
});

describe('day cap', () => {
  it('refuses a 32nd day', async () => {
    const u = await as();
    await addSplit(
      u.userId,
      Array.from({ length: 31 }, (_, i) => ({ name: `D${i + 1}` })),
    );
    expect(await a.createSplitDay({ name: 'One more', isRest: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('day exercises', () => {
  it('adds own exercises and catalogue keys, appends, ignores duplicates, removes, reorders', async () => {
    const u = await as();
    const [day] = await addSplit(u.userId, [{ name: 'Push' }]);
    const own = await addExercise(u.userId, 'My press');
    let s = ok(await a.addDayExercise({ dayId: day!, exerciseId: own }));
    s = ok(await a.addDayExercise({ dayId: day!, catalogKey: 'bench-press' }));
    s = ok(await a.addDayExercise({ dayId: day!, catalogKey: 'bench-press' })); // no-op
    s = ok(await a.addDayExercise({ dayId: day!, exerciseId: own })); // no-op
    expect(s.days[0]!.exercises.map((e) => e.name)).toEqual(['My press', 'Bench press']);
    const bench = s.days[0]!.exercises[1]!;
    expect(bench).toMatchObject({
      catalogKey: 'bench-press',
      kind: 'weights',
      muscle: 'chest',
      subgroup: 'middle',
    });

    s = ok(await a.reorderDayExercises({ dayId: day!, exerciseIds: [bench.id, own] }));
    expect(s.days[0]!.exercises.map((e) => e.name)).toEqual(['Bench press', 'My press']);
    expect(await a.reorderDayExercises({ dayId: day!, exerciseIds: [bench.id] })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await a.reorderDayExercises({ dayId: day!, exerciseIds: [bench.id, bench.id] })).toEqual(
      {
        ok: false,
        error: 'invalid',
      },
    );

    s = ok(await a.removeDayExercise({ dayId: day!, exerciseId: bench.id }));
    expect(s.days[0]!.exercises.map((e) => e.name)).toEqual(['My press']);
    ok(await a.removeDayExercise({ dayId: day!, exerciseId: bench.id })); // absent: no-op
    // the exercise row itself survives
    const rows = await db.select().from(exercise).where(eq(exercise.userId, u.userId));
    expect(rows.map((r) => r.name).sort()).toEqual(['Bench press', 'My press']);
  });

  it('reuses an existing row by name (archived too, unarchived) instead of duplicating', async () => {
    const u = await as();
    const [day] = await addSplit(u.userId, [{ name: 'Push' }]);
    const mine = await addExercise(u.userId, 'bench  press', { archived: true });
    const s = ok(await a.addDayExercise({ dayId: day!, catalogKey: 'bench-press' }));
    expect(s.days[0]!.exercises.map((e) => e.id)).toEqual([mine]);
    const rows = await db.select().from(exercise).where(eq(exercise.userId, u.userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.archivedAt).toBeNull();
  });

  it('refuses exercises on a Rest day and unknown catalogue keys', async () => {
    const u = await as();
    const [rest, train] = await addSplit(u.userId, [{ name: 'Rest', isRest: true }, { name: 'T' }]);
    const own = await addExercise(u.userId, 'Thing');
    expect(await a.addDayExercise({ dayId: rest!, exerciseId: own })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await a.addDayExercise({ dayId: rest!, catalogKey: 'bench-press' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await a.addDayExercise({ dayId: train!, catalogKey: 'no-such-thing' })).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect((await getSplitEditor(u.userId)).days.flatMap((d) => d.exercises)).toEqual([]);
  });

  it('lists the user’s own exercises for the picker, in a day or not, never archived ones', async () => {
    const u = await as();
    await addSplit(u.userId, [{ name: 'T' }]);
    const loose = await addExercise(u.userId, 'Zercher carry');
    const other = await addExercise(u.userId, 'Arm thing');
    await addExercise(u.userId, 'Old move', { archived: true });
    const other2 = await as();
    await addExercise(other2.userId, 'Not mine');
    // Adopted from the catalogue: only a renamed one is listed (the catalogue row covers the rest).
    const [renamed, plain] = [crypto.randomUUID(), crypto.randomUUID()];
    await db.insert(exercise).values([
      {
        id: renamed,
        userId: u.userId,
        name: 'My bench',
        nameKey: 'my bench',
        kind: 'weights',
        catalogKey: 'bench-press',
      },
      {
        id: plain,
        userId: u.userId,
        name: 'Pull-up',
        nameKey: 'pull-up',
        kind: 'bodyweight',
        catalogKey: 'pull-up',
      },
    ]);
    const { custom } = await getSplitEditor(u.userId);
    expect(custom.map((e) => e.id)).toEqual([other, renamed, loose]);
  });
});

describe('user B against user A', () => {
  it("cannot read or change A's days or exercises; not-owned answers like missing", async () => {
    const ua = await as();
    const aEx = await addExercise(ua.userId, 'A lift');
    const [aDay] = await addSplit(ua.userId, [
      { name: 'A day', exerciseIds: [aEx] },
      { name: 'A2' },
    ]);
    const aDays = (await getSplitEditor(ua.userId)).days.map((d) => d.id);

    const ub = await as();
    const bEx = await addExercise(ub.userId, 'B lift');
    const [bDay] = await addSplit(ub.userId, [{ name: 'B day' }]);
    const notFound = { ok: false, error: 'not_found' };

    expect(await a.renameSplitDay({ id: aDay!, name: 'Hacked' })).toEqual(notFound);
    expect(await a.renameSplitDay({ id: MISSING, name: 'Hacked' })).toEqual(notFound);
    expect(await a.deleteSplitDay({ id: aDay! })).toEqual(notFound);
    expect(await a.addDayExercise({ dayId: aDay!, exerciseId: bEx })).toEqual(notFound);
    expect(await a.addDayExercise({ dayId: aDay!, catalogKey: 'bench-press' })).toEqual(notFound);
    expect(await a.addDayExercise({ dayId: bDay!, exerciseId: aEx })).toEqual(notFound);
    expect(await a.removeDayExercise({ dayId: aDay!, exerciseId: aEx })).toEqual(notFound);
    expect(await a.reorderDayExercises({ dayId: aDay!, exerciseIds: [aEx] })).toEqual(notFound);
    expect(await a.reorderSplitDays({ ids: aDays })).toEqual({ ok: false, error: 'invalid' });

    // B's own view shows only B's data; A's data is untouched.
    expect(names(await getSplitEditor(ub.userId))).toEqual(['B day']);
    const after = await getSplitEditor(ua.userId);
    expect(names(after)).toEqual(['A day', 'A2']);
    expect(after.days[0]!.exercises.map((e) => e.name)).toEqual(['A lift']);
    const bDays = await db.select().from(splitDay).where(eq(splitDay.userId, ub.userId));
    expect(bDays).toHaveLength(1);
  });
});

describe('guards', () => {
  it('refuses a signed-out caller', async () => {
    acting.user = null;
    expect((await a.createSplitDay({ name: 'X', isRest: false })).ok).toBe(false);
  });
});
