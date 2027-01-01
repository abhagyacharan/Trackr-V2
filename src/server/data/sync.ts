import { and, asc, eq, gte, isNull } from 'drizzle-orm';
import { catalogExercise, nameKey } from '@/modules/exercises/catalog';
import { isAcceptedDate } from '@/modules/today/dates';
import {
  MutationSchema,
  type Mutation,
  type SyncError,
  type SyncResponse,
} from '@/modules/sync/schema';
import { db } from '../db';
import { exercise, habit, habitTick, liftSet, splitDay, workoutDay } from '../db/schema';
import { getProfile } from './profile';
import { ensureWorkoutDay, recomputePrs, type Q } from './lifts';
import { deleteWorkout, upsertWorkout } from './workouts';

class Reject extends Error {
  /** `after` runs once the mutation's transaction has rolled back (a change the rejection keeps). */
  constructor(
    readonly code: SyncError,
    readonly after?: () => Promise<unknown>,
  ) {
    super(code);
    this.name = 'Reject';
  }
}

type Ctx = {
  userId: string;
  timeZone: string;
  now: Date;
  /** exerciseId → earliest date the mutation touched (PR flags can change from there on). */
  touched: Map<string, string>;
};

const touch = (t: Map<string, string>, exerciseId: string, date: string) => {
  const prev = t.get(exerciseId);
  if (prev === undefined || date < prev) t.set(exerciseId, date);
};

function checkDate(ctx: Ctx, date: string) {
  if (!isAcceptedDate(date, ctx.timeZone, ctx.now)) throw new Reject('invalid_date');
}

async function apply(q: Q, ctx: Ctx, m: Mutation): Promise<void> {
  const { userId } = ctx;
  switch (m.type) {
    case 'set.upsert': {
      const s = m.set;
      checkDate(ctx, s.date);
      const [ex] = await q
        .select({ id: exercise.id })
        .from(exercise)
        .where(and(eq(exercise.id, s.exerciseId), eq(exercise.userId, userId)));
      if (!ex) throw new Reject('not_found');

      const [old] = await q
        .select({ exerciseId: liftSet.exerciseId, date: liftSet.date })
        .from(liftSet)
        .where(and(eq(liftSet.id, s.id), eq(liftSet.userId, userId)));

      const values = {
        exerciseId: s.exerciseId,
        date: s.date,
        weightG: s.weightG,
        reps: s.reps,
        loggedAt: new Date(s.loggedAt),
      };
      // Updates only the user's own row: an id that belongs to someone else returns nothing
      // and is rejected exactly like a missing exercise.
      const written = await q
        .insert(liftSet)
        .values({ id: s.id, userId, ...values })
        .onConflictDoUpdate({
          target: liftSet.id,
          set: values,
          setWhere: eq(liftSet.userId, userId),
        })
        .returning({ id: liftSet.id });
      if (written.length === 0) throw new Reject('not_found');

      await ensureWorkoutDay(q, userId, s.date);
      await recomputePrs(q, userId, s.exerciseId);
      touch(ctx.touched, s.exerciseId, s.date);
      if (old) {
        if (old.exerciseId !== s.exerciseId) await recomputePrs(q, userId, old.exerciseId);
        touch(ctx.touched, old.exerciseId, old.date);
      }
      return;
    }

    case 'set.delete': {
      const [old] = await q
        .delete(liftSet)
        .where(and(eq(liftSet.id, m.id), eq(liftSet.userId, userId)))
        .returning({ exerciseId: liftSet.exerciseId, date: liftSet.date });
      // Missing (or not the user's): nothing to do, and a replay is harmless.
      if (!old) return;
      await recomputePrs(q, userId, old.exerciseId);
      touch(ctx.touched, old.exerciseId, old.date);
      return;
    }

    case 'day.choose': {
      checkDate(ctx, m.date);
      if (m.splitDayId !== null) {
        const [day] = await q
          .select({ id: splitDay.id })
          .from(splitDay)
          .where(and(eq(splitDay.id, m.splitDayId), eq(splitDay.userId, userId)));
        if (!day) throw new Reject('not_found');
      }
      // The trained-day lock (flows 01): once a date has sets under a split day, that day stays.
      const [current] = await q
        .select({ splitDayId: workoutDay.splitDayId })
        .from(workoutDay)
        .where(and(eq(workoutDay.userId, userId), eq(workoutDay.date, m.date)));
      if (current?.splitDayId != null && current.splitDayId !== m.splitDayId) {
        const [trained] = await q
          .select({ id: liftSet.id })
          .from(liftSet)
          .where(and(eq(liftSet.userId, userId), eq(liftSet.date, m.date)))
          .limit(1);
        if (trained) throw new Reject('day_trained');
      }
      await q
        .insert(workoutDay)
        .values({ userId, date: m.date, splitDayId: m.splitDayId })
        .onConflictDoUpdate({
          target: [workoutDay.userId, workoutDay.date],
          set: { splitDayId: m.splitDayId },
        });
      return;
    }

    case 'exercise.adopt': {
      const entry = catalogExercise(m.catalogKey);
      if (!entry) throw new Reject('not_found');
      const [mine] = await q
        .select({ id: exercise.id })
        .from(exercise)
        .where(and(eq(exercise.id, m.id), eq(exercise.userId, userId)));
      if (mine) return; // replay
      const key = nameKey(entry.name);
      const [sameName] = await q
        .select({ id: exercise.id, archivedAt: exercise.archivedAt })
        .from(exercise)
        .where(and(eq(exercise.userId, userId), eq(exercise.nameKey, key)));
      if (sameName) {
        // An archived one is brought back, so the client's reload of /api/today lists it and
        // the queued sets can be re-pointed to it instead of failing (offline client, wp4).
        const unarchive = () =>
          db
            .update(exercise)
            .set({ archivedAt: null })
            .where(and(eq(exercise.id, sameName.id), eq(exercise.userId, userId)));
        throw new Reject('exercise_exists', sameName.archivedAt ? unarchive : undefined);
      }
      const created = await q
        .insert(exercise)
        .values({
          id: m.id,
          userId,
          name: entry.name,
          nameKey: key,
          kind: entry.kind,
          perDumbbell: entry.perDumbbell,
          muscle: entry.muscle,
          subgroup: entry.subgroup,
          catalogKey: entry.key,
        })
        .onConflictDoNothing()
        .returning({ id: exercise.id });
      if (created.length === 0) throw new Reject('id_taken');
      return;
    }

    case 'habit.tick': {
      checkDate(ctx, m.date);
      // Missing, not the user's, or archived: all answer not_found.
      const [h] = await q
        .select({ id: habit.id })
        .from(habit)
        .where(and(eq(habit.id, m.habitId), eq(habit.userId, userId), isNull(habit.archivedAt)));
      if (!h) throw new Reject('not_found');
      if (m.done) {
        await q
          .insert(habitTick)
          .values({ habitId: m.habitId, userId, date: m.date })
          .onConflictDoNothing();
      } else {
        await q
          .delete(habitTick)
          .where(
            and(
              eq(habitTick.habitId, m.habitId),
              eq(habitTick.userId, userId),
              eq(habitTick.date, m.date),
            ),
          );
      }
      return;
    }

    case 'workout.upsert': {
      const error = await upsertWorkout(q, userId, m.workout, ctx.timeZone, ctx.now);
      if (error) throw new Reject(error);
      return;
    }

    case 'workout.delete': {
      await deleteWorkout(q, userId, m.id);
      return;
    }
  }
}

const midOf = (item: unknown): string | null => {
  const mid = (item as { mid?: unknown } | null)?.mid;
  return typeof mid === 'string' ? mid : null;
};

/**
 * Applies a /api/sync batch for the signed-in user, in order, each mutation in its own
 * transaction (one rejected mutation does not undo the others).
 * - Each item is checked against MutationSchema here; a bad one is rejected as 'invalid'.
 * - Rejections (`rejected`) are final: the client should drop those mutations.
 * - If the server itself fails on a mutation, processing stops there: that mutation and the
 *   ones after it are in neither list, so the client keeps them queued and sends them again
 *   in order (a later set.upsert may need an earlier exercise.adopt).
 * - `sets`: for each exercise touched, every set dated on or after the earliest touched date,
 *   with the server's PR flags.
 */
export async function applyMutations(
  userId: string,
  items: readonly unknown[],
  now: Date = new Date(),
): Promise<SyncResponse> {
  const profile = await getProfile(userId);
  const ctx: Ctx = { userId, timeZone: profile.timeZone, now, touched: new Map() };
  const applied: string[] = [];
  const rejected: SyncResponse['rejected'] = [];

  for (const item of items) {
    const parsed = MutationSchema.safeParse(item);
    if (!parsed.success) {
      const mid = midOf(item);
      if (mid) rejected.push({ id: mid, error: 'invalid' });
      continue;
    }
    const m = parsed.data;
    const touched = new Map<string, string>();
    try {
      await db.transaction((tx) => apply(tx, { ...ctx, touched }, m));
      applied.push(m.mid);
      for (const [id, date] of touched) touch(ctx.touched, id, date);
    } catch (err) {
      if (err instanceof Reject) {
        try {
          await err.after?.();
        } catch (afterErr) {
          // Stop like any server failure: this mutation is resent and decided again.
          console.error(
            '[sync] mutation failed:',
            afterErr instanceof Error ? afterErr.name : 'unknown error',
          );
          break;
        }
        rejected.push({ id: m.mid, error: err.code });
        continue;
      }
      console.error('[sync] mutation failed:', err instanceof Error ? err.name : 'unknown error');
      break;
    }
  }

  const sets: SyncResponse['sets'] = [];
  for (const [exerciseId, from] of ctx.touched) {
    const rows = await db
      .select({ id: liftSet.id, prKind: liftSet.prKind, firstLog: liftSet.firstLog })
      .from(liftSet)
      .where(
        and(
          eq(liftSet.userId, userId),
          eq(liftSet.exerciseId, exerciseId),
          gte(liftSet.date, from),
        ),
      )
      .orderBy(asc(liftSet.date), asc(liftSet.loggedAt), asc(liftSet.id));
    sets.push(...rows);
  }

  return { applied, rejected, sets };
}
