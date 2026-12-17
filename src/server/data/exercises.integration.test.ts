import { afterAll, describe, expect, it } from 'vitest';
import { addDays, todayIn } from '@/modules/today/dates';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import { getExerciseList, getOwnedExercise } from './exercises';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);
const today = () => todayIn('UTC');
const day = (n: number) => addDays(today(), n);

describe('getExerciseList', () => {
  it('is empty for a new user (catalogue entries appear only once adopted)', async () => {
    const u = await user();
    expect(await getExerciseList(u.userId)).toEqual([]);
    const adopt = m.adopt('bench-press');
    await sync(u, [adopt]);
    expect(await getExerciseList(u.userId)).toEqual([
      expect.objectContaining({ id: adopt.id, muscle: 'chest', subgroup: 'middle' }),
    ]);
  });

  it('lists every exercise A–Z ignoring case, with days logged and the last date', async () => {
    const u = await user();
    const squat = await addExercise(u.userId, 'squat');
    const bench = await addExercise(u.userId, 'Bench press');
    const curl = await addExercise(u.userId, 'Curl', { archived: true });
    const hang = await addExercise(u.userId, 'Dead hang', { kind: 'bodyweight' });
    const r = await sync(u, [
      m.upsert({ exerciseId: bench, date: day(-9), weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: bench, date: day(-2), weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: bench, date: day(-2), weightG: 62_500, reps: 5 }),
      m.upsert({ exerciseId: curl, date: day(-30), weightG: 10_000, reps: 10 }),
      m.upsert({ exerciseId: hang, date: today(), weightG: 0, reps: 30 }),
    ]);
    expect(r.rejected).toEqual([]);

    expect(await getExerciseList(u.userId)).toEqual([
      {
        id: bench,
        name: 'Bench press',
        kind: 'weights',
        perDumbbell: false,
        muscle: null,
        subgroup: null,
        daysLogged: 2,
        lastLogged: day(-2),
        archived: false,
      },
      {
        id: curl,
        name: 'Curl',
        kind: 'weights',
        perDumbbell: false,
        muscle: null,
        subgroup: null,
        daysLogged: 1,
        lastLogged: day(-30),
        archived: true,
      },
      {
        id: hang,
        name: 'Dead hang',
        kind: 'bodyweight',
        perDumbbell: false,
        muscle: null,
        subgroup: null,
        daysLogged: 1,
        lastLogged: today(),
        archived: false,
      },
      {
        id: squat,
        name: 'squat',
        kind: 'weights',
        perDumbbell: false,
        muscle: null,
        subgroup: null,
        daysLogged: 0,
        lastLogged: null,
        archived: false,
      },
    ]);
  });

  it('never shows A’s exercises or their sets to B', async () => {
    const a = await user();
    const b = await user();
    const exA = await addExercise(a.userId, 'Bench press');
    const exB = await addExercise(b.userId, 'Bench press');
    await sync(a, [m.upsert({ exerciseId: exA, date: today(), weightG: 60_000, reps: 5 })]);
    const seenByB = await getExerciseList(b.userId);
    expect(seenByB.map((e) => [e.id, e.daysLogged, e.lastLogged])).toEqual([[exB, 0, null]]);
  });
});

describe('getOwnedExercise', () => {
  it('gives the user’s exercise, archived too', async () => {
    const u = await user();
    const dips = await addExercise(u.userId, 'Dips', { kind: 'bodyweight', archived: true });
    expect(await getOwnedExercise(u.userId, dips)).toEqual({
      id: dips,
      name: 'Dips',
      kind: 'bodyweight',
      perDumbbell: false,
      muscle: null,
      archived: true,
    });
  });

  it('is null for a malformed, missing or not-owned id', async () => {
    const a = await user();
    const b = await user();
    const bench = await addExercise(a.userId, 'Bench press');
    expect(await getOwnedExercise(b.userId, bench)).toBeNull();
    expect(await getOwnedExercise(a.userId, crypto.randomUUID())).toBeNull();
    expect(await getOwnedExercise(a.userId, 'not-a-uuid')).toBeNull();
    expect(await getOwnedExercise(a.userId, bench)).not.toBeNull();
  });
});
