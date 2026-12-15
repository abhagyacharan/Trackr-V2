import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../../../tests/setup/uuidv7';
import { MutationSchema, SyncRequest } from './schema';

const upsert = (over: Record<string, unknown> = {}) => ({
  mid: uuidv7(),
  type: 'set.upsert',
  set: {
    id: uuidv7(),
    exerciseId: randomUUID(),
    date: '2026-12-14',
    weightG: 100_000,
    reps: 5,
    loggedAt: '2026-12-14T18:30:00.000Z',
    ...over,
  },
});

const ok = (m: unknown) => MutationSchema.safeParse(m).success;

describe('MutationSchema', () => {
  it('accepts each mutation type', () => {
    expect(ok(upsert())).toBe(true);
    expect(ok({ mid: uuidv7(), type: 'set.delete', id: uuidv7() })).toBe(true);
    expect(ok({ mid: uuidv7(), type: 'day.choose', date: '2026-12-14', splitDayId: null })).toBe(
      true,
    );
    expect(
      ok({ mid: uuidv7(), type: 'day.choose', date: '2026-12-14', splitDayId: randomUUID() }),
    ).toBe(true);
    expect(
      ok({ mid: uuidv7(), type: 'exercise.adopt', id: uuidv7(), catalogKey: 'bench-press' }),
    ).toBe(true);
    const tick = { mid: uuidv7(), type: 'habit.tick', habitId: randomUUID(), date: '2026-12-14' };
    expect(ok({ ...tick, done: true })).toBe(true);
    expect(ok({ ...tick, done: false })).toBe(true);
    expect(ok(tick)).toBe(false);
    expect(ok({ ...tick, done: 'yes' })).toBe(false);
    expect(ok({ ...tick, habitId: 'nope', done: true })).toBe(false);
  });

  it('accepts an exercise id of any UUID version (server-made rows) and an offset loggedAt', () => {
    expect(ok(upsert({ exerciseId: uuidv7() }))).toBe(true);
    expect(ok(upsert({ loggedAt: '2026-12-14T20:30:00+05:30' }))).toBe(true);
  });

  it('requires UUIDv7 for client-made ids', () => {
    expect(ok(upsert({ id: randomUUID() }))).toBe(false);
    expect(ok({ ...upsert(), mid: randomUUID() })).toBe(false);
    expect(ok({ mid: uuidv7(), type: 'set.delete', id: randomUUID() })).toBe(false);
    expect(
      ok({ mid: uuidv7(), type: 'exercise.adopt', id: randomUUID(), catalogKey: 'bench-press' }),
    ).toBe(false);
    expect(ok({ type: 'set.delete', id: uuidv7() })).toBe(false);
  });

  it('checks weight (integer grams 0..1 000 000) and reps (1..100)', () => {
    expect(ok(upsert({ weightG: 0 }))).toBe(true);
    expect(ok(upsert({ weightG: 1_000_000 }))).toBe(true);
    expect(ok(upsert({ weightG: 1_000_001 }))).toBe(false);
    expect(ok(upsert({ weightG: -1 }))).toBe(false);
    expect(ok(upsert({ weightG: 100.5 }))).toBe(false);
    expect(ok(upsert({ reps: 0 }))).toBe(false);
    expect(ok(upsert({ reps: 101 }))).toBe(false);
    expect(ok(upsert({ reps: 5.5 }))).toBe(false);
  });

  it('checks dates and timestamps', () => {
    expect(ok(upsert({ date: '2026-02-30' }))).toBe(false);
    expect(ok(upsert({ date: '14/12/2026' }))).toBe(false);
    expect(ok(upsert({ loggedAt: 'yesterday' }))).toBe(false);
    expect(ok(upsert({ loggedAt: '2026-12-14T18:30:00' }))).toBe(false);
  });

  it('refuses an unknown type', () => {
    expect(ok({ mid: uuidv7(), type: 'habit.tick', habitId: uuidv7() })).toBe(false);
  });
});

describe('SyncRequest', () => {
  it('takes 1..100 mutations', () => {
    expect(SyncRequest.safeParse({ mutations: [] }).success).toBe(false);
    expect(SyncRequest.safeParse({ mutations: [upsert()] }).success).toBe(true);
    const many = Array.from({ length: 101 }, () => upsert());
    expect(SyncRequest.safeParse({ mutations: many.slice(0, 100) }).success).toBe(true);
    expect(SyncRequest.safeParse({ mutations: many }).success).toBe(false);
  });
});
