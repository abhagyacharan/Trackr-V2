import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MutationSchema } from '@/modules/sync/schema';
import { uuidv7 } from '../../../tests/setup/uuidv7';
import { cursorOf, MAX_PAUSES, WorkoutCursor } from './schema';
import { WORKOUT_KINDS } from './types';

const T = '2026-12-20T10:00:00.000Z';
const t = (min: number) => new Date(Date.parse(T) + min * 60_000).toISOString();
const ok = (over: Record<string, unknown> = {}) =>
  MutationSchema.safeParse({
    mid: uuidv7(),
    type: 'workout.upsert',
    workout: { id: uuidv7(), kind: 'weights', startedAt: T, endedAt: null, pauses: [], ...over },
  }).success;

describe('workout.upsert', () => {
  it('accepts every kind, running or finished, and offsets', () => {
    for (const kind of WORKOUT_KINDS) expect(ok({ kind }), kind).toBe(true);
    expect(ok({ endedAt: t(60) })).toBe(true);
    expect(ok({ startedAt: '2026-12-20T15:30:00+05:30', endedAt: t(1) })).toBe(true);
  });

  it('refuses an unknown kind, a client id that is not UUIDv7, missing fields and bad times', () => {
    expect(ok({ kind: 'yoga' })).toBe(false);
    expect(ok({ id: randomUUID() })).toBe(false);
    expect(ok({ endedAt: undefined })).toBe(false);
    expect(ok({ pauses: undefined })).toBe(false);
    expect(ok({ startedAt: '2026-12-20' })).toBe(false);
    expect(ok({ startedAt: '2026-12-20T10:00:00' })).toBe(false);
    expect(ok({ endedAt: t(-1) })).toBe(false);
  });

  it('takes pauses in order, touching or not, the last one open', () => {
    expect(
      ok({
        pauses: [
          { from: t(1), to: t(2) },
          { from: t(2), to: t(3) },
        ],
      }),
    ).toBe(true);
    expect(
      ok({
        pauses: [
          { from: t(1), to: t(2) },
          { from: t(5), to: null },
        ],
      }),
    ).toBe(true);
  });

  it('refuses pauses that overlap, run backwards or leave an open one in the middle', () => {
    expect(
      ok({
        pauses: [
          { from: t(1), to: t(3) },
          { from: t(2), to: t(4) },
        ],
      }),
    ).toBe(false);
    expect(
      ok({
        pauses: [
          { from: t(5), to: t(6) },
          { from: t(1), to: t(2) },
        ],
      }),
    ).toBe(false);
    expect(ok({ pauses: [{ from: t(2), to: t(1) }] })).toBe(false);
    expect(
      ok({
        pauses: [
          { from: t(1), to: null },
          { from: t(2), to: t(3) },
        ],
      }),
    ).toBe(false);
  });

  it(`allows ${MAX_PAUSES} pauses and no more`, () => {
    const pauses = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ from: t(i), to: t(i + 0.5) }));
    expect(ok({ pauses: pauses(MAX_PAUSES) })).toBe(true);
    expect(ok({ pauses: pauses(MAX_PAUSES + 1) })).toBe(false);
  });
});

describe('workout.delete', () => {
  it('needs a UUIDv7', () => {
    const del = (id: string) =>
      MutationSchema.safeParse({ mid: uuidv7(), type: 'workout.delete', id }).success;
    expect(del(uuidv7())).toBe(true);
    expect(del(randomUUID())).toBe(false);
  });
});

describe('WorkoutCursor', () => {
  it('reads a cursor the server made, and a plain startedAt', () => {
    const id = uuidv7();
    expect(WorkoutCursor.parse(cursorOf({ startedAt: T, id }))).toEqual({
      startedAt: new Date(T),
      id,
    });
    expect(WorkoutCursor.parse(T)).toEqual({ startedAt: new Date(T), id: null });
  });

  it('refuses anything else', () => {
    for (const s of ['', 'yesterday', '2026-12-20', `${T}_`, `${T}_nope`, `_${uuidv7()}`]) {
      expect(WorkoutCursor.safeParse(s).success, s).toBe(false);
    }
  });
});
