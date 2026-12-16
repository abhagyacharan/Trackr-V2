import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { GUARD_ERRORS } from '@/lib/action-errors';
import { todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { habit } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { acting } from '../../../tests/setup/action-kit';
import { addHabit, addTicks, makeUser, type TestUser } from '../../../tests/setup/lift-kit';
import { HABIT_ERRORS } from './schema';

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath }));

const { createHabit, renameHabit, setHabitArchived, reorderHabits } = await import('./actions');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));
const as = async (): Promise<TestUser> => (acting.user = await makeUser(ips, userIds));

const names = (r: Awaited<ReturnType<typeof createHabit>>) =>
  r.ok
    ? { active: r.data.active.map((h) => h.name), archived: r.data.archived.map((h) => h.name) }
    : r;

async function make(n: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await createHabit({ name: `Habit ${i + 1}` });
    if (!r.ok) throw new Error(r.error);
    ids.push(r.data.active.at(-1)!.id);
  }
  return ids;
}

describe('createHabit', () => {
  it('refuses a signed-out caller and bad names', async () => {
    acting.user = null;
    expect(await createHabit({ name: 'Water' })).toEqual({
      ok: false,
      error: GUARD_ERRORS.unauthenticated,
    });
    await as();
    for (const name of ['', '   ', 'x'.repeat(31)]) {
      expect(await createHabit({ name }), name).toEqual({
        ok: false,
        error: GUARD_ERRORS.invalidInput,
      });
    }
    // @ts-expect-error missing name on purpose
    expect((await createHabit({})).ok).toBe(false);
  });

  it('adds trimmed names at the end and returns both lists; revalidates', async () => {
    await as();
    revalidatePath.mockClear();
    expect(names(await createHabit({ name: '  Water ' }))).toEqual({
      active: ['Water'],
      archived: [],
    });
    const r = await createHabit({ name: 'x'.repeat(30) });
    expect(r.ok && r.data.active.map((h) => [h.position, h.archived, h.last7.length])).toEqual([
      [0, false, 7],
      [1, false, 7],
    ]);
    expect(revalidatePath.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining(['/today', '/progress', '/settings/habits']),
    );
  });

  it('refuses a name already active, ignoring case, in words', async () => {
    await as();
    await createHabit({ name: 'Water' });
    expect(await createHabit({ name: ' WATER' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.taken('Water'),
    });
    expect(HABIT_ERRORS.taken('Water')).toBe('You already have Water.');
  });

  it('brings back an archived habit of that name: same id, ticks kept, new spelling, at the end', async () => {
    const u = await as();
    const [first] = await make(1);
    const old = await addHabit(u.userId, 'Water', { archived: true });
    await addTicks(u.userId, old, [todayIn('UTC')]);
    const r = await createHabit({ name: ' water' });
    expect(r.ok && r.data.active.map((h) => [h.id, h.name, h.position, h.last7.at(-1)])).toEqual([
      [first, 'Habit 1', 0, false],
      [old, 'water', 1, true],
    ]);
    expect(r.ok && r.data.archived).toEqual([]);
    expect(await db.select().from(habit).where(eq(habit.userId, u.userId))).toHaveLength(2);
  });

  it('brings back the most recently archived when several share the name', async () => {
    const u = await as();
    const older = await addHabit(u.userId, 'Water', { archived: true });
    const newer = await addHabit(u.userId, 'WATER', { archived: true });
    await db
      .update(habit)
      .set({ archivedAt: new Date(Date.now() - 86_400_000) })
      .where(eq(habit.id, older));
    const r = await createHabit({ name: 'Water' });
    expect(r.ok && r.data.active.map((h) => [h.id, h.name])).toEqual([[newer, 'Water']]);
    expect(r.ok && r.data.archived.map((h) => h.id)).toEqual([older]);
    // Now taken among active: a second create is refused, the older stays archived.
    expect(await createHabit({ name: 'water' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.taken('Water'),
    });
  });

  it('brings one back only under 10 active', async () => {
    const u = await as();
    const old = await addHabit(u.userId, 'Water', { archived: true });
    await make(10);
    expect(await createHabit({ name: 'Water' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.tooMany,
    });
    const [row] = await db.select().from(habit).where(eq(habit.id, old));
    expect(row.archivedAt).not.toBeNull();
  });

  it('allows at most 10 active habits', async () => {
    await as();
    await make(10);
    expect(await createHabit({ name: 'Eleven' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.tooMany,
    });
  });

  it('lets user B use a name user A has', async () => {
    await as();
    await createHabit({ name: 'Water' });
    await as();
    expect((await createHabit({ name: 'Water' })).ok).toBe(true);
  });
});

describe('renameHabit', () => {
  it('renames, keeps its own name in another case, refuses another active name', async () => {
    await as();
    const [a, b] = await make(2);
    expect(names(await renameHabit({ id: a, name: ' Creatine ' }))).toEqual({
      active: ['Creatine', 'Habit 2'],
      archived: [],
    });
    expect((await renameHabit({ id: a, name: 'CREATINE' })).ok).toBe(true);
    expect(await renameHabit({ id: b, name: 'creatine' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.taken('CREATINE'),
    });
    expect((await renameHabit({ id: b, name: '' })).ok).toBe(false);
  });

  it('renames an archived habit to an active name (checked when it comes back)', async () => {
    const u = await as();
    await createHabit({ name: 'Water' });
    const old = await addHabit(u.userId, 'Old', { archived: true });
    expect(names(await renameHabit({ id: old, name: 'Water' }))).toEqual({
      active: ['Water'],
      archived: ['Water'],
    });
    expect(await setHabitArchived({ id: old, archived: false })).toEqual({
      ok: false,
      error: HABIT_ERRORS.taken('Water'),
    });
  });

  it('answers notFound for a missing id', async () => {
    await as();
    expect(await renameHabit({ id: randomUUID(), name: 'X' })).toEqual({
      ok: false,
      error: HABIT_ERRORS.notFound,
    });
  });
});

describe('setHabitArchived', () => {
  it('archives keeping ticks, and brings back at the end of the list', async () => {
    const u = await as();
    const [a] = await make(3);
    await addTicks(u.userId, a, [todayIn('UTC')]);
    let r = await setHabitArchived({ id: a, archived: true });
    expect(names(r)).toEqual({ active: ['Habit 2', 'Habit 3'], archived: ['Habit 1'] });
    expect(r.ok && r.data.archived[0]).toMatchObject({
      archived: true,
      last7: [false, false, false, false, false, false, true],
    });
    // Archiving twice is harmless.
    expect(names(await setHabitArchived({ id: a, archived: true }))).toEqual(names(r));

    r = await setHabitArchived({ id: a, archived: false });
    expect(names(r)).toEqual({ active: ['Habit 2', 'Habit 3', 'Habit 1'], archived: [] });
    expect(r.ok && r.data.active.at(-1)!.last7.at(-1)).toBe(true);
    expect((await setHabitArchived({ id: a, archived: false })).ok).toBe(true);
  });

  it('brings one back at its old position, renumbering the others, clamped to the end', async () => {
    const u = await as();
    const [a, b] = await make(3);
    await setHabitArchived({ id: b!, archived: true });
    let r = await setHabitArchived({ id: b!, archived: false, position: 1 });
    expect(names(r)).toEqual({ active: ['Habit 1', 'Habit 2', 'Habit 3'], archived: [] });
    expect(r.ok && r.data.active.map((h) => h.position)).toEqual([0, 1, 2]);
    await setHabitArchived({ id: a!, archived: true });
    r = await setHabitArchived({ id: a!, archived: false, position: 9 });
    expect(names(r)).toEqual({ active: ['Habit 2', 'Habit 3', 'Habit 1'], archived: [] });
    expect(r.ok && r.data.active.map((h) => h.position)).toEqual([0, 1, 2]);
    // Still refused over 10 active.
    const old = await addHabit(u.userId, 'Old', { archived: true });
    for (let i = 0; i < 7; i++) await createHabit({ name: `Extra ${i}` });
    expect(await setHabitArchived({ id: old, archived: false, position: 0 })).toEqual({
      ok: false,
      error: HABIT_ERRORS.tooMany,
    });
  });

  it('refuses to bring one back over 10 active', async () => {
    const u = await as();
    const old = await addHabit(u.userId, 'Old', { archived: true });
    await make(10);
    expect(await setHabitArchived({ id: old, archived: false })).toEqual({
      ok: false,
      error: HABIT_ERRORS.tooMany,
    });
  });
});

describe('reorderHabits', () => {
  it('sets the order of exactly the active habits', async () => {
    const u = await as();
    const [a, b, c] = await make(3);
    const archived = await addHabit(u.userId, 'Old', { archived: true });
    const r = await reorderHabits({ ids: [c, a, b] });
    expect(r.ok && r.data.active.map((h) => [h.id, h.position])).toEqual([
      [c, 0],
      [a, 1],
      [b, 2],
    ]);
    for (const ids of [
      [c, a],
      [c, a, b, b],
      [c, a, b, archived],
      [c, a, randomUUID()],
    ]) {
      expect(await reorderHabits({ ids }), ids.join()).toEqual({
        ok: false,
        error: HABIT_ERRORS.stale,
      });
    }
    expect((await reorderHabits({ ids: ['nope'] })).ok).toBe(false);
  });
});

describe('ownership: user B against user A', () => {
  it('cannot rename, archive, restore or reorder A’s habits; answers like a missing one', async () => {
    const a = await as();
    const [h1, h2] = await make(2);
    const archivedA = await addHabit(a.userId, 'Old', { archived: true });
    const before = await db.select().from(habit).where(eq(habit.userId, a.userId));

    await as();
    const [mine] = await make(1);
    const missing = randomUUID();
    for (const id of [h1, missing]) {
      expect(await renameHabit({ id, name: 'Mine' })).toEqual({
        ok: false,
        error: HABIT_ERRORS.notFound,
      });
      expect(await setHabitArchived({ id, archived: true })).toEqual({
        ok: false,
        error: HABIT_ERRORS.notFound,
      });
    }
    expect(await setHabitArchived({ id: archivedA, archived: false })).toEqual({
      ok: false,
      error: HABIT_ERRORS.notFound,
    });
    for (const ids of [
      [h1, h2],
      [mine, h1],
      [mine, missing],
    ]) {
      expect(await reorderHabits({ ids })).toEqual({ ok: false, error: HABIT_ERRORS.stale });
    }
    const r = await reorderHabits({ ids: [mine] });
    expect(r.ok && r.data.active.map((h) => h.id)).toEqual([mine]);
    expect(r.ok && r.data.archived).toEqual([]);

    expect(await db.select().from(habit).where(eq(habit.userId, a.userId))).toEqual(before);
  });
});
