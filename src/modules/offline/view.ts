// Pure helpers of the offline client (spec m1-core-loop §3): the optimistic view of Today
// (the cached bootstrap with the queued mutations applied on top) and the client's PR preview.
// The server's answer always wins: these only decide what shows until it arrives.
import { catalogExercise, nameKey } from '@/modules/exercises/catalog';
import { computePrs, prKindAfter, prOrder } from '@/modules/lifts/pr';
import type { Mutation, SyncResponse } from '@/modules/sync/schema';
import { addDays, todayIn } from '@/modules/today/dates';
import { nextUp } from '@/modules/today/next-up';
import type { ExerciseDto, PrKind, SetDto, TodayBootstrap } from '@/modules/today/types';
import { reduceWorkouts } from '@/modules/workouts/local';
import type { PrPreview } from './types';

type NewSet = Pick<SetDto, 'id' | 'exerciseId' | 'date' | 'weightG' | 'reps' | 'loggedAt'>;

/**
 * The client's PR preview for `set` (same rules as computePrs in lifts/pr.ts), from what the
 * bootstrap knows: the exercise's bests up to its date (`bestByReps`), whether it has earlier sessions (`lastSession`), and the date's sets logged before this one.
 * - No earlier session: the date is the exercise's first day. Every set of it is a first log,
 *   and computePrs over the date's sets decides which one is the day's best set (its PR).
 * - Else prKindAfter against the bests and the date's earlier sets.
 * Bests include the date's server sets, so editing a set can compare it with its own old
 * value: the server recomputes on sync and its flags replace this.
 */
export function previewPr(
  exercise: Pick<ExerciseDto, 'lastSession' | 'bestByReps'>,
  todaySets: readonly SetDto[],
  set: NewSet,
): PrPreview {
  if (exercise.lastSession === null) {
    const day = todaySets.filter(
      (s) => s.exerciseId === set.exerciseId && s.date === set.date && s.id !== set.id,
    );
    const mine = computePrs([...day, set]).find((r) => r.id === set.id)!;
    return { prKind: mine.prKind, firstLog: true };
  }

  const before = new Map(Object.entries(exercise.bestByReps).map(([r, w]) => [Number(r), w]));
  let zeroBefore = [...before.values()].includes(0);

  // The date's sets of this exercise that come before `set` in PR order.
  const same = todaySets.filter(
    (s) => s.exerciseId === set.exerciseId && s.date === set.date && s.id !== set.id,
  );
  const ordered = prOrder([...same, set]);
  for (const s of ordered.slice(0, ordered.indexOf(set))) {
    before.set(s.reps, Math.max(before.get(s.reps) ?? 0, s.weightG));
    if (s.weightG === 0) zeroBefore = true;
  }
  return { prKind: prKindAfter(before, zeroBefore, set), firstLog: false };
}

/**
 * The first day's PR moves to whichever set is now the day's best, so the other sets of an
 * exercise with no earlier session are re-flagged with computePrs (the same function as the
 * server). Only exercises in `changed` (a set added, edited or deleted by a queued mutation the
 * server has not answered); the others keep the flags they have.
 */
function reflagFirstDays(
  exercises: readonly ExerciseDto[],
  todaySets: readonly SetDto[],
  changed: ReadonlySet<string>,
): SetDto[] {
  const fresh = new Map<string, { prKind: PrKind | null; firstLog: boolean }>();
  for (const id of changed) {
    const ex = exercises.find((e) => e.id === id);
    if (!ex || ex.lastSession !== null) continue;
    for (const r of computePrs(todaySets.filter((s) => s.exerciseId === id))) {
      fresh.set(r.id, { prKind: r.prKind, firstLog: r.firstLog });
    }
  }
  if (fresh.size === 0) return todaySets as SetDto[];
  return todaySets.map((s) => {
    const f = fresh.get(s.id);
    return f && (f.prKind !== s.prKind || f.firstLog !== s.firstLog) ? { ...s, ...f } : s;
  });
}

/** An ExerciseDto for a catalogue exercise adopted on the phone (no history yet). */
function adoptedExercise(id: string, catalogKey: string): ExerciseDto | null {
  const entry = catalogExercise(catalogKey);
  if (!entry) return null;
  return {
    id,
    name: entry.name,
    kind: entry.kind,
    perDumbbell: entry.perDumbbell,
    muscle: entry.muscle,
    subgroup: entry.subgroup,
    catalogKey: entry.key,
    lastSession: null,
    bestByReps: {},
    bestE1rmG: null,
    archived: false,
  };
}

const byName = (a: ExerciseDto, b: ExerciseDto) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/** The user's exercise with the same name as catalogue entry `catalogKey`, if the bootstrap has one. */
export function existingExerciseFor(
  boot: Pick<TodayBootstrap, 'exercises'>,
  catalogKey: string,
): ExerciseDto | undefined {
  const entry = catalogExercise(catalogKey);
  if (!entry) return undefined;
  const key = nameKey(entry.name);
  return boot.exercises.find((e) => nameKey(e.name) === key);
}

export type ApplyOptions = {
  /**
   * Server PR flags by set id (from a SyncResponse's `sets`). A set listed here takes the
   * server's flags; any other set applied from the queue gets the client's preview.
   */
  serverFlags?: ReadonlyMap<string, { prKind: PrKind | null; firstLog: boolean }>;
};

/**
 * The bootstrap with `mutations` applied on top, in order. Pure; the input is not changed.
 * - set.upsert on the bootstrap's date adds the set (or replaces it in place when it is an
 *   edit), with the preview's PR flags; on another date it removes the set from this date.
 *   The first set of the date records the day as the server does (next up, or the Train
 *   anyway day on Rest) when none was chosen.
 * - set.delete removes the set.
 * - day.choose on the date sets `chosenDayId` (and next up follows it).
 * - exercise.adopt adds the catalogue exercise to `exercises` unless the user already has
 *   one of that name (the server would refuse it with `exercise_exists`).
 * - habit.tick on the date sets that habit's `doneToday` (a habit not listed is ignored: it
 *   was archived or removed, and the server will reject the tick).
 * - a workout.upsert with `splitDayId` (a rename) on the date sets `chosenDayId` too; null leaves
 *   next up as it was, and a later set does not record a day again.
 * - workout.upsert / workout.delete (any date) change the running workout by the server's rule:
 *   the one started last runs (reduceWorkouts). Finished ones are not in a bootstrap.
 * - `week.gymDates` (the streak) follows the sets: a set.upsert adds its date when it falls
 *   in the week (any date, not only the bootstrap's). The bootstrap's own date is removed
 *   when its last set goes (its sets are all known here). Another date is removed only when
 *   it was added by this overlay and that set is deleted or moved again; a date the server
 *   listed stays until the next /api/today (its other sets are not known here).
 */
export function applyMutations(
  boot: TodayBootstrap,
  mutations: readonly Mutation[],
  opts: ApplyOptions = {},
): TodayBootstrap {
  if (mutations.length === 0 && !opts.serverFlags) return boot;
  let exercises = boot.exercises;
  let todaySets = boot.todaySets;
  let chosenDayId = boot.chosenDayId;
  let splitDays = boot.splitDays;
  let nextUpOut = boot.nextUp;
  let habits = boot.habits;
  /** Sets this overlay put on a date other than the bootstrap's: set id → date. */
  const otherDates = new Map<string, string>();
  /** Exercises whose sets on the date a queued, unanswered mutation changed (see reflagFirstDays). */
  const changed = new Set<string>();

  const running = boot.workout;
  /** The day was given up by a rename (the server has it stored as none): no set records one. */
  let noDay = running?.kind === 'weights' && running.name != null && running.date === boot.date;
  const trained = (dayId: string) => {
    splitDays = splitDays.map((d) =>
      d.id === dayId && (d.lastTrained === null || d.lastTrained < boot.date)
        ? { ...d, lastTrained: boot.date, trainedBefore: d.lastTrained }
        : d,
    );
  };
  const choose = (dayId: string | null) => {
    chosenDayId = dayId;
    if (dayId === null) return; // next up without a chosen day needs history only the server has
    const r = nextUp({
      date: boot.date,
      days: splitDays,
      chosenDayId: dayId,
      trainedToday: todaySets.length > 0,
      last: null,
    });
    if (r) nextUpOut = r;
  };

  for (const m of mutations) {
    switch (m.type) {
      case 'exercise.adopt': {
        if (exercises.some((e) => e.id === m.id)) break;
        const ex = adoptedExercise(m.id, m.catalogKey);
        if (!ex || existingExerciseFor({ exercises }, m.catalogKey)) break;
        exercises = [...exercises, ex].sort(byName);
        break;
      }
      case 'set.delete': {
        const gone = todaySets.find((s) => s.id === m.id);
        if (gone) changed.add(gone.exerciseId);
        todaySets = todaySets.filter((s) => s.id !== m.id);
        otherDates.delete(m.id);
        break;
      }
      case 'habit.tick': {
        if (m.date !== boot.date) break;
        if (!habits.some((h) => h.id === m.habitId && h.doneToday !== m.done)) break;
        habits = habits.map((h) => (h.id === m.habitId ? { ...h, doneToday: m.done } : h));
        break;
      }
      case 'day.choose': {
        if (m.date === boot.date) choose(m.splitDayId);
        break;
      }
      case 'workout.upsert': {
        const { kind, startedAt, splitDayId } = m.workout;
        if (kind !== 'weights' || splitDayId === undefined) break;
        if (todayIn(boot.profile.timeZone, new Date(startedAt)) !== boot.date) break;
        // The server follows only one of the user's training days.
        if (splitDayId && !splitDays.some((d) => d.id === splitDayId && !d.isRest)) break;
        choose(splitDayId);
        noDay = splitDayId === null;
        if (splitDayId && todaySets.length > 0) trained(splitDayId);
        break;
      }
      case 'set.upsert': {
        const s = m.set;
        const at = todaySets.findIndex((x) => x.id === s.id);
        if (!opts.serverFlags?.has(s.id)) {
          if (at >= 0) changed.add(todaySets[at]!.exerciseId);
          if (s.date === boot.date) changed.add(s.exerciseId);
        }
        if (s.date !== boot.date) {
          if (at >= 0) todaySets = todaySets.filter((x) => x.id !== s.id);
          otherDates.set(s.id, s.date);
          break;
        }
        otherDates.delete(s.id);
        const ex = exercises.find((e) => e.id === s.exerciseId);
        const flags =
          opts.serverFlags?.get(s.id) ??
          (ex ? previewPr(ex, todaySets, s) : { prKind: null, firstLog: false });
        const dto: SetDto = { ...s, prKind: flags.prKind, firstLog: flags.firstLog };
        const wasEmpty = todaySets.length === 0;
        todaySets = at >= 0 ? todaySets.map((x, i) => (i === at ? dto : x)) : [...todaySets, dto];
        if (wasEmpty && !noDay && chosenDayId === null && nextUpOut.dayId !== null) {
          const day = nextUpOut.isRest ? nextUpOut.trainAnyway : nextUpOut.dayId;
          if (day) choose(day);
        }
        if (chosenDayId) trained(chosenDayId);
        break;
      }
    }
  }

  if (opts.serverFlags) {
    const flags = opts.serverFlags;
    todaySets = todaySets.map((s) => {
      const f = flags.get(s.id);
      return f && (f.prKind !== s.prKind || f.firstLog !== s.firstLog) ? { ...s, ...f } : s;
    });
  }
  todaySets = reflagFirstDays(exercises, todaySets, changed);

  return {
    ...boot,
    exercises,
    todaySets,
    chosenDayId,
    splitDays,
    nextUp: nextUpOut,
    trainedToday: todaySets.length > 0,
    habits,
    week: weekWithSets(boot, todaySets, otherDates.values()),
    workout: reduceWorkouts(boot.workout ?? null, mutations, {
      timeZone: boot.profile.timeZone,
      sets: todaySets,
    }).running,
  };
}

/**
 * The bootstrap's week with the overlay's sets: `date` (the bootstrap's) is a gym day exactly
 * when it has sets; `extra` dates (sets put on other dates) are added. Same object when
 * nothing changed.
 */
function weekWithSets(
  boot: TodayBootstrap,
  todaySets: readonly SetDto[],
  extra: Iterable<string>,
): TodayBootstrap['week'] {
  const week = boot.week;
  const end = addDays(week.start, 6);
  const inWeek = (d: string) => d >= week.start && d <= end;
  const dates = new Set(week.gymDates);
  for (const d of extra) if (inWeek(d)) dates.add(d);
  if (inWeek(boot.date)) {
    if (todaySets.length > 0) dates.add(boot.date);
    // The overlay deleted (or moved) the date's last set.
    else if (boot.todaySets.length > 0) dates.delete(boot.date);
  }
  const gymDates = [...dates].sort();
  const same =
    gymDates.length === week.gymDates.length && gymDates.every((d, i) => d === week.gymDates[i]);
  return same ? week : { ...week, gymDates };
}

/** A SyncResponse's `sets` as a lookup by set id. */
export function serverFlagMap(
  sets: SyncResponse['sets'],
): Map<string, { prKind: PrKind | null; firstLog: boolean }> {
  return new Map(sets.map((s) => [s.id, { prKind: s.prKind, firstLog: s.firstLog }]));
}
