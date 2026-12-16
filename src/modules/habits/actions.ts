'use server';

import { and, desc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { ActionError, guarded } from '@/server/actions/guarded';
import { createLimiter } from '@/server/rate-limit';
import { db } from '@/server/db';
import { habit } from '@/server/db/schema';
import { getHabits } from '@/server/data/habits';
import type { HabitLists } from '@/modules/progress/types';
import type { Q } from '@/server/data/lifts';
import { lockUser } from '@/server/data/split';
import {
  CreateHabitInput,
  HABIT_ERRORS,
  MAX_ACTIVE_HABITS,
  RenameHabitInput,
  ReorderHabitsInput,
  SetHabitArchivedInput,
} from './schema';

// 4d's actions. Each returns both lists ({ active, archived }, as getHabits). Errors are copy
// for the user (HABIT_ERRORS); a habit that is missing or not the user's answers notFound.

const revalidate = () => {
  revalidatePath('/today');
  revalidatePath('/progress');
  revalidatePath('/settings/habits');
};

// Reordering is several quick taps (Move up/down) or drags: a higher limit than the shared 30.
const HABITS_LIMITER = createLimiter({ limit: 120, windowMs: 60_000 });
const guardedHabits: typeof guarded = (schema, fn) =>
  guarded(schema, fn, { limiter: HABITS_LIMITER });

/** Runs `fn` in a transaction holding the user's lock (count and name checks hold), then reads. */
async function edit(userId: string, fn: (tx: Q) => Promise<void>): Promise<HabitLists> {
  const data = await db.transaction(async (tx) => {
    await lockUser(tx, userId);
    await fn(tx);
    return getHabits(userId, new Date(), tx);
  });
  revalidate();
  return data;
}

const activeOf = (q: Q, userId: string) =>
  q
    .select({ id: habit.id, name: habit.name, position: habit.position })
    .from(habit)
    .where(and(eq(habit.userId, userId), isNull(habit.archivedAt)));

/** Throws `taken` if another active habit has this name, ignoring case. */
async function checkName(q: Q, userId: string, name: string, exceptId?: string) {
  const [same] = await q
    .select({ name: habit.name })
    .from(habit)
    .where(
      and(
        eq(habit.userId, userId),
        isNull(habit.archivedAt),
        sql`lower(${habit.name}) = lower(${name})`,
        exceptId ? ne(habit.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  if (same) throw new ActionError(HABIT_ERRORS.taken(same.name));
}

const nextPosition = (active: { position: number }[]) =>
  active.reduce((max, h) => Math.max(max, h.position + 1), 0);

/**
 * Adds an active habit at the end. The name of an archived habit (ignoring case) brings that
 * one back instead (same id, ticks kept, the new spelling), as createExercise does; with
 * several, the most recently archived.
 */
export const createHabit = guardedHabits(CreateHabitInput, ({ userId, input }) =>
  edit(userId, async (tx) => {
    const active = await activeOf(tx, userId);
    await checkName(tx, userId, input.name);
    if (active.length >= MAX_ACTIVE_HABITS) throw new ActionError(HABIT_ERRORS.tooMany);
    const position = nextPosition(active);
    const [archived] = await tx
      .select({ id: habit.id })
      .from(habit)
      .where(
        and(
          eq(habit.userId, userId),
          isNotNull(habit.archivedAt),
          sql`lower(${habit.name}) = lower(${input.name})`,
        ),
      )
      .orderBy(desc(habit.archivedAt), desc(habit.id))
      .limit(1);
    if (archived) {
      await tx
        .update(habit)
        .set({ archivedAt: null, name: input.name, position })
        .where(and(eq(habit.id, archived.id), eq(habit.userId, userId)));
      return;
    }
    await tx.insert(habit).values({ userId, name: input.name, position });
  }),
);

/** Renames one of the user's habits (active or archived). */
export const renameHabit = guardedHabits(RenameHabitInput, ({ userId, input }) =>
  edit(userId, async (tx) => {
    const [h] = await tx
      .select({ archivedAt: habit.archivedAt })
      .from(habit)
      .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
    if (!h) throw new ActionError(HABIT_ERRORS.notFound);
    // Only active names must be unique; an archived one is checked when it comes back.
    if (h.archivedAt == null) await checkName(tx, userId, input.name, input.id);
    await tx
      .update(habit)
      .set({ name: input.name })
      .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
  }),
);

/**
 * Archives (ticks are kept) or brings back one of the user's habits. Brought back, it goes to
 * the end of the active list (or at `position`, the others renumbered), if its name is free and there are fewer than 10 active.
 */
export const setHabitArchived = guardedHabits(SetHabitArchivedInput, ({ userId, input }) =>
  edit(userId, async (tx) => {
    const [h] = await tx
      .select({ name: habit.name, archivedAt: habit.archivedAt })
      .from(habit)
      .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
    if (!h) throw new ActionError(HABIT_ERRORS.notFound);
    const isArchived = h.archivedAt != null;
    if (input.archived === isArchived) return; // already so: harmless
    if (input.archived) {
      await tx
        .update(habit)
        .set({ archivedAt: new Date() })
        .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
      return;
    }
    const active = await activeOf(tx, userId);
    await checkName(tx, userId, h.name, input.id);
    if (active.length >= MAX_ACTIVE_HABITS) throw new ActionError(HABIT_ERRORS.tooMany);
    if (input.position === undefined) {
      await tx
        .update(habit)
        .set({ archivedAt: null, position: nextPosition(active) })
        .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
      return;
    }
    // Back in its old place: the others keep their order and are numbered 0..n-1 around it.
    const ordered = [...active].sort((a, b) => a.position - b.position).map((a) => a.id);
    ordered.splice(Math.min(input.position, ordered.length), 0, input.id);
    await tx
      .update(habit)
      .set({ archivedAt: null })
      .where(and(eq(habit.id, input.id), eq(habit.userId, userId)));
    for (const [position, id] of ordered.entries()) {
      await tx
        .update(habit)
        .set({ position })
        .where(and(eq(habit.id, id), eq(habit.userId, userId)));
    }
  }),
);

/** Sets the order of the active habits. `ids` must be exactly the active habits. */
export const reorderHabits = guardedHabits(ReorderHabitsInput, ({ userId, input }) =>
  edit(userId, async (tx) => {
    const active = await activeOf(tx, userId);
    const ids = input.ids;
    const same =
      ids.length === active.length &&
      new Set(ids).size === ids.length &&
      active.every((h) => ids.includes(h.id));
    if (!same) throw new ActionError(HABIT_ERRORS.stale);
    for (const [position, id] of ids.entries()) {
      await tx
        .update(habit)
        .set({ position })
        .where(and(eq(habit.id, id), eq(habit.userId, userId)));
    }
  }),
);
