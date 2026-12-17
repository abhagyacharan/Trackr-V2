import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { GUARD_ERRORS } from '@/lib/action-errors';
import { exercise } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { acting } from '../../../tests/setup/action-kit';
import { addExercise, makeUser, type TestUser } from '../../../tests/setup/lift-kit';

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { createExercise, updateExercise, setExerciseArchived } = await import('./actions');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));
const as = async (): Promise<TestUser> => (acting.user = await makeUser(ips, userIds));

const base = { kind: 'weights', perDumbbell: false, muscle: null } as const;

describe('createExercise', () => {
  it('refuses a signed-out caller and bad input', async () => {
    acting.user = null;
    expect((await createExercise({ name: 'X', ...base })).ok).toBe(false);
    await as();
    for (const name of ['', '   ', 'x'.repeat(61)]) {
      expect((await createExercise({ name, ...base })).ok, name).toBe(false);
    }
    // @ts-expect-error bad muscle on purpose
    expect((await createExercise({ name: 'Ok', ...base, muscle: 'neck' })).ok).toBe(false);
  });

  it('creates with a trimmed name; per-dumbbell only for weights', async () => {
    await as();
    const a = await createExercise({
      name: '  Cable   curl ',
      kind: 'weights',
      perDumbbell: true,
      muscle: 'arms',
    });
    expect(a).toEqual({
      ok: true,
      data: {
        id: expect.any(String),
        name: 'Cable   curl',
        kind: 'weights',
        perDumbbell: true,
        muscle: 'arms',
        subgroup: null,
        catalogKey: null,
      },
    });
    const b = await createExercise({
      name: 'Dead hang',
      kind: 'bodyweight',
      perDumbbell: true,
      muscle: null,
    });
    expect(b.ok && b.data.perDumbbell).toBe(false);
  });

  it('answers name_taken for a name in use, per user only', async () => {
    const a = await as();
    await addExercise(a.userId, 'Zercher squat');
    expect(await createExercise({ name: ' zercher  SQUAT', ...base })).toEqual({
      ok: false,
      error: 'name_taken',
    });
    await as(); // user B may use the same name
    expect((await createExercise({ name: 'Zercher squat', ...base })).ok).toBe(true);
  });

  it('brings back an archived exercise of that name, keeping its id and history', async () => {
    const a = await as();
    const id = await addExercise(a.userId, 'Zercher squat', { archived: true });
    const r = await createExercise({ name: ' zercher  SQUAT', ...base });
    expect(r.ok && r.data.id).toBe(id);
    const [row] = await db.select().from(exercise).where(eq(exercise.id, id));
    expect(row?.archivedAt).toBeNull();
    expect(row?.name).toBe('Zercher squat');
  });

  it('refuses a name whose key would pass 60 characters', async () => {
    await as();
    expect(await createExercise({ name: 'İ'.repeat(40), ...base })).toEqual({
      ok: false,
      error: GUARD_ERRORS.invalidInput,
    });
  });
});

describe('updateExercise', () => {
  it('edits, allows keeping its own name, refuses another exercise name', async () => {
    const a = await as();
    const one = await addExercise(a.userId, 'One');
    await addExercise(a.userId, 'Two');
    expect(
      await updateExercise({
        id: one,
        name: 'One',
        kind: 'bodyweight',
        perDumbbell: true,
        muscle: 'core',
      }),
    ).toEqual({
      ok: true,
      data: {
        id: one,
        name: 'One',
        kind: 'bodyweight',
        perDumbbell: false,
        muscle: 'core',
        subgroup: null,
        catalogKey: null,
      },
    });
    expect(await updateExercise({ id: one, name: 'two', ...base })).toEqual({
      ok: false,
      error: 'name_taken',
    });
    const renamed = await updateExercise({ id: one, name: 'Uno', ...base });
    expect(renamed.ok && renamed.data.name).toBe('Uno');
  });

  it("user B cannot change or archive user A's exercise; answers like a missing one", async () => {
    const a = await as();
    const id = await addExercise(a.userId, 'Private lift');
    await as();
    const missing = '0190aaaa-0000-7000-8000-000000000000';
    expect(await updateExercise({ id, name: 'Hacked', ...base })).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await updateExercise({ id: missing, name: 'Hacked', ...base })).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await setExerciseArchived({ id, archived: true })).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await setExerciseArchived({ id: missing, archived: true })).toEqual({
      ok: false,
      error: 'not_found',
    });
    const [row] = await db
      .select()
      .from(exercise)
      .where(and(eq(exercise.id, id), eq(exercise.userId, a.userId)));
    expect(row?.name).toBe('Private lift');
    expect(row?.archivedAt).toBeNull();
  });
});

describe('subgroups', () => {
  const stored = async (id: string) =>
    (await db.select({ s: exercise.subgroup }).from(exercise).where(eq(exercise.id, id)))[0]?.s;

  it('creates with a subgroup of the muscle; none when left out', async () => {
    await as();
    const a = await createExercise({
      name: 'Spider curl',
      ...base,
      muscle: 'arms',
      subgroup: 'biceps',
    });
    expect(a.ok && a.data.subgroup).toBe('biceps');
    const b = await createExercise({ name: 'Landmine row', ...base, muscle: 'back' });
    expect(b.ok && b.data.subgroup).toBeNull();
  });

  it('refuses a subgroup of another muscle, or one without a muscle', async () => {
    await as();
    const invalid = { ok: false, error: GUARD_ERRORS.invalidInput };
    expect(
      await createExercise({ name: 'Odd', ...base, muscle: 'chest', subgroup: 'biceps' }),
    ).toEqual(invalid);
    expect(await createExercise({ name: 'Odd', ...base, muscle: null, subgroup: 'upper' })).toEqual(
      invalid,
    );
    const pecs = { name: 'Odd', ...base, muscle: 'chest', subgroup: 'pecs' };
    // @ts-expect-error unknown subgroup on purpose
    expect(await createExercise(pecs)).toEqual(invalid);
    const id = (await createExercise({ name: 'Fine', ...base, muscle: 'chest' })) as {
      ok: true;
      data: { id: string };
    };
    expect(
      await updateExercise({
        id: id.data.id,
        name: 'Fine',
        ...base,
        muscle: 'legs',
        subgroup: 'upper',
      }),
    ).toEqual(invalid);
  });

  it('updates the subgroup; without one keeps it while it fits and clears it when the muscle changes', async () => {
    await as();
    const r = await createExercise({
      name: 'Svend press',
      ...base,
      muscle: 'chest',
      subgroup: 'middle',
    });
    const id = r.ok ? r.data.id : '';
    const up = await updateExercise({
      id,
      name: 'Svend press',
      ...base,
      muscle: 'chest',
      subgroup: 'upper',
    });
    expect(up.ok && up.data.subgroup).toBe('upper');
    // Renamed, same muscle, no subgroup given: kept.
    const kept = await updateExercise({ id, name: 'Plate press', ...base, muscle: 'chest' });
    expect(kept.ok && kept.data.subgroup).toBe('upper');
    // Moved to another muscle, no subgroup given: cleared (Other).
    const moved = await updateExercise({ id, name: 'Plate press', ...base, muscle: 'shoulders' });
    expect(moved.ok && moved.data.subgroup).toBeNull();
    expect(await stored(id)).toBeNull();
    // Explicit null clears too.
    await updateExercise({
      id,
      name: 'Plate press',
      ...base,
      muscle: 'shoulders',
      subgroup: 'presses',
    });
    const cleared = await updateExercise({
      id,
      name: 'Plate press',
      ...base,
      muscle: 'shoulders',
      subgroup: null,
    });
    expect(cleared.ok && cleared.data.subgroup).toBeNull();
  });

  it('sets the subgroup given when an archived name comes back', async () => {
    const a = await as();
    const id = await addExercise(a.userId, 'Zercher squat', { archived: true });
    const r = await createExercise({
      name: 'Zercher squat',
      ...base,
      muscle: 'legs',
      subgroup: 'quads',
    });
    expect(r.ok && r.data).toMatchObject({ id, subgroup: 'quads' });
  });
});

describe('setExerciseArchived', () => {
  it('archives and unarchives', async () => {
    const a = await as();
    const id = await addExercise(a.userId, 'Archivable');
    expect((await setExerciseArchived({ id, archived: true })).ok).toBe(true);
    let [row] = await db.select().from(exercise).where(eq(exercise.id, id));
    expect(row?.archivedAt).not.toBeNull();
    expect((await setExerciseArchived({ id, archived: false })).ok).toBe(true);
    [row] = await db.select().from(exercise).where(eq(exercise.id, id));
    expect(row?.archivedAt).toBeNull();
    expect((await setExerciseArchived({ id: 'nope', archived: true })).ok).toBe(false);
  });
});
