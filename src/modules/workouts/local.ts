// What the phone works out on its own until the server answers (spec m8-workouts wp2): the
// running workout with the queue applied, and the row and summary of a workout from what is
// cached. Pure. Each value is made as src/server/data/workouts.ts makes it, so an answer
// replaces the local copy without anything jumping; the server's answer always wins.
import { nameKey } from '@/modules/exercises/catalog';
import { e1rmG } from '@/modules/lifts/pr';
import type { Mutation } from '@/modules/sync/schema';
import { todayIn } from '@/modules/today/dates';
import type { ExerciseDto, SetDto, TodayBootstrap } from '@/modules/today/types';
import { activeMs } from './clock';
import { HEART_STEP_S } from './heart-state';
import type { WorkoutInput } from './schema';
import { sameTitle, workoutTitle } from './titles';
import type {
  MuscleSets,
  Pause,
  WorkoutDto,
  WorkoutHeart,
  WorkoutRow,
  WorkoutSummary,
} from './types';

/** A finish is capped here, never refused (the server uses this file's limits and clipping too). */
export const MAX_WORKOUT_MS = 24 * 3_600_000;

const ms = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();

// ---- One workout as the server stores it

/** An end the server keeps: after the start, at most 24 hours later. */
export function clampEnd(startMs: number, endMs: number): number {
  return Math.min(Math.max(endMs, startMs + 1), startMs + MAX_WORKOUT_MS);
}

/** Pauses clipped to the workout, empty ones dropped, an open one closed at the finish. */
export function normalisePauses(
  pauses: readonly Pause[],
  startMs: number,
  endMs: number | null,
): Pause[] {
  return pauses.flatMap((p) => {
    const from = Math.max(ms(p.from), startMs);
    const to = Math.min(p.to === null ? Infinity : ms(p.to), endMs ?? Infinity);
    return to <= from ? [] : [{ from: iso(from), to: to === Infinity ? null : iso(to) }];
  });
}

/** A workout.upsert's body as the server will store it. */
export function storedWorkout(input: WorkoutInput, date: string): WorkoutDto {
  const start = ms(input.startedAt);
  const end = input.endedAt === null ? null : clampEnd(start, ms(input.endedAt));
  return {
    id: input.id,
    kind: input.kind,
    // Left out when it is not known here (an older copy), as it is then sent.
    ...(input.name === undefined ? {} : { name: input.name }),
    date,
    startedAt: iso(start),
    endedAt: end === null ? null : iso(end),
    pauses: normalisePauses(input.pauses, start, end),
  };
}

/** The upsert body of a workout. */
export const inputOf = ({
  id,
  kind,
  name,
  startedAt,
  endedAt,
  pauses,
}: WorkoutDto): WorkoutInput => ({
  id,
  kind,
  ...(name === undefined ? {} : { name }),
  startedAt,
  endedAt,
  pauses,
});

/**
 * `w` ended because one that started later takes over: at its last own set before that start,
 * else at that start (at most 24 hours in).
 */
export function endedBy(
  w: WorkoutDto,
  newerStartedAt: string,
  sets: Iterable<Pick<SetDto, 'loggedAt'>>,
): WorkoutDto {
  const start = ms(w.startedAt);
  const newer = ms(newerStartedAt);
  let last = -Infinity;
  for (const s of sets) {
    const at = ms(s.loggedAt);
    if (at > start && at < newer && at <= start + MAX_WORKOUT_MS) last = Math.max(last, at);
  }
  const endedAt = iso(clampEnd(start, last === -Infinity ? newer : last));
  return storedWorkout({ ...inputOf(w), endedAt }, w.date);
}

// ---- The queue on top of what is stored

/** Workouts changed by mutations, by id, as they will be stored; null: deleted. */
export type WorkoutChanges = Map<string, WorkoutDto | null>;

const newerThan = (a: WorkoutDto, b: WorkoutDto) =>
  ms(a.startedAt) - ms(b.startedAt) || (a.id > b.id ? 1 : a.id < b.id ? -1 : 0);

/**
 * `mutations` applied in order to the running workout, by the server's rules: one runs, the one
 * started last (the greater id when they started together), and the other ends (endedBy).
 */
export function reduceWorkouts(
  running: WorkoutDto | null,
  mutations: readonly Mutation[],
  ctx: { timeZone: string; sets: readonly Pick<SetDto, 'loggedAt'>[] },
): { running: WorkoutDto | null; changed: WorkoutChanges } {
  const changed: WorkoutChanges = new Map();
  for (const m of mutations) {
    if (m.type === 'workout.delete') {
      changed.set(m.id, null);
      if (running?.id === m.id) running = null;
      continue;
    }
    if (m.type !== 'workout.upsert') continue;
    const w = m.workout;
    const old = changed.get(w.id) ?? (running?.id === w.id ? running : null);
    // A change of time zone does not move a workout already stored.
    const sameStart = old !== null && ms(old.startedAt) === ms(w.startedAt);
    let next = storedWorkout(
      // Without a name it keeps the one it has.
      w.name === undefined && old?.name !== undefined ? { ...w, name: old.name } : w,
      sameStart ? old.date : todayIn(ctx.timeZone, new Date(w.startedAt)),
    );
    if (next.endedAt !== null) {
      if (running?.id === w.id) running = null;
    } else if (running === null || running.id === w.id) {
      running = next;
    } else if (newerThan(next, running) > 0) {
      changed.set(running.id, endedBy(running, next.startedAt, ctx.sets));
      running = next;
    } else {
      next = endedBy(next, running.startedAt, ctx.sets);
    }
    changed.set(w.id, next);
  }
  return { running, changed };
}

// ---- Rows and summaries from what is cached

export type LocalSource = {
  /** Cached bootstraps with the queue applied, the freshest first. */
  boots: readonly TodayBootstrap[];
  /** The queued mutations (and the failed sets), in order. */
  mutations: readonly Mutation[];
  /** Finished workouts known on this device, for `previous`. */
  rows?: readonly WorkoutRow[];
  /** `rows` goes back to the first workout: one that is not in it does not exist. */
  rowsComplete?: boolean;
  /** The server's last summary of this workout. */
  base?: WorkoutSummary | null;
  /** The server's last row of this workout, when there is no `base`. */
  baseRow?: WorkoutRow | null;
  /** The heart grant; null without a Google connection; undefined when not known here. */
  heartGranted?: boolean | null;
};

/** `previousUnknown`: no earlier one is known here, but there may be one (see howItWent). */
export type LocalSummary = WorkoutSummary & { previousUnknown?: boolean };

const inLoggedOrder = (a: SetDto, b: SetDto) =>
  ms(a.loggedAt) - ms(b.loggedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Every set known on this device, whatever its date, with the queue applied: the cached days'
 * sets, those of `extra` (a summary's) not in them, and queued ones on days not cached.
 */
export function knownSets(
  boots: readonly Pick<TodayBootstrap, 'todaySets'>[],
  mutations: readonly Mutation[],
  extra: readonly SetDto[] = [],
): SetDto[] {
  const byId = new Map(extra.map((s) => [s.id, s]));
  const onDays = new Set<string>();
  // The freshest day comes first and wins.
  for (const s of [...boots].reverse().flatMap((b) => b.todaySets)) {
    byId.set(s.id, s);
    onDays.add(s.id);
  }
  const last = new Map<string, Mutation>();
  for (const m of mutations) {
    if (m.type === 'set.upsert') last.set(m.set.id, m);
    else if (m.type === 'set.delete') last.set(m.id, m);
  }
  for (const [id, m] of last) {
    if (m.type === 'set.delete') byId.delete(id);
    else if (m.type === 'set.upsert' && !onDays.has(id)) {
      const old = byId.get(id);
      byId.set(id, { ...m.set, prKind: old?.prKind ?? null, firstLog: old?.firstLog ?? false });
    }
  }
  return [...byId.values()].sort(inLoggedOrder);
}

/** started_at <= logged_at <= ended_at (no end while it runs). */
export function setIsInside(
  w: Pick<WorkoutDto, 'startedAt' | 'endedAt'>,
  s: Pick<SetDto, 'loggedAt'>,
): boolean {
  const at = ms(s.loggedAt);
  return at >= ms(w.startedAt) && (w.endedAt === null || at <= ms(w.endedAt));
}

/** The split day recorded for the bootstrap's date; null when none is, or on a Rest day. */
export function recordedDay(
  boot: Pick<TodayBootstrap, 'splitDays' | 'chosenDayId'> | undefined,
): string | null {
  const day = boot?.splitDays.find((d) => d.id === boot.chosenDayId);
  return day && !day.isRest ? day.name : null;
}

function exerciseById(src: LocalSource, date: string): Map<string, ExerciseDto> {
  const byId = new Map<string, ExerciseDto>();
  for (const e of src.base?.exercises ?? []) byId.set(e.id, e);
  // The workout's own day last, so it wins: its `lastSession` is before that date.
  const days = [
    ...src.boots.filter((b) => b.date !== date),
    ...src.boots.filter((b) => b.date === date),
  ];
  for (const b of days) for (const e of b.exercises) byId.set(e.id, e);
  return byId;
}

/** An exercise as of `date`: no session on or after it, and the bests with `sets` counted. */
function asOf(e: ExerciseDto, date: string, sets: readonly SetDto[]): ExerciseDto {
  const bestByReps = { ...e.bestByReps };
  let bestE1rmG = e.bestE1rmG;
  for (const s of sets) {
    if (s.exerciseId !== e.id || s.date > date) continue;
    bestByReps[s.reps] = Math.max(bestByReps[s.reps] ?? 0, s.weightG);
    const est = e1rmG(s.weightG, s.reps);
    if (est !== null) bestE1rmG = Math.max(bestE1rmG ?? 0, est);
  }
  const lastSession = e.lastSession && e.lastSession.date < date ? e.lastSession : null;
  return { ...e, lastSession, bestByReps, bestE1rmG };
}

/** A PR the summary counts: a lift's first day is marked when it is logged, and has nothing to beat. */
export const isCountedPr = (s: Pick<SetDto, 'prKind' | 'firstLog'>): boolean =>
  s.prKind !== null && !s.firstLog;

/** What sets add up to: both dumbbells counted, bodyweight left out of the weight. */
export function totalsOf(
  sets: readonly SetDto[],
  exercises: ReadonlyMap<string, Pick<ExerciseDto, 'kind' | 'perDumbbell' | 'muscle'>>,
): Required<Pick<WorkoutRow, 'sets' | 'totalG' | 'prs' | 'muscles'>> {
  let totalG = 0;
  const muscles: MuscleSets = {};
  for (const s of sets) {
    const e = exercises.get(s.exerciseId);
    if (e?.kind === 'weights') totalG += s.weightG * s.reps * (e.perDumbbell ? 2 : 1);
    const muscle = e?.muscle ?? 'none';
    muscles[muscle] = (muscles[muscle] ?? 0) + 1;
  }
  return { sets: sets.length, totalG, prs: sets.filter(isCountedPr).length, muscles };
}

const sameTimes = (a: WorkoutDto, b: WorkoutDto) =>
  a.startedAt === b.startedAt &&
  a.endedAt === b.endedAt &&
  a.pauses.length === b.pauses.length &&
  a.pauses.every((p, i) => p.from === b.pauses[i].from && p.to === b.pauses[i].to);

function build(w: WorkoutDto, src: LocalSource, nowMs: number) {
  const known = src.base?.workout ?? src.baseRow ?? null;
  const day = src.boots.find((b) => b.date === w.date);
  const exercises = exerciseById(src, w.date);
  const sets = knownSets(src.boots, src.mutations, src.base?.sets).filter((s) => setIsInside(w, s));
  // Its day was never cached here: the server's last numbers are better than none.
  const counted = day || src.base || !known;
  const { sets: n, totalG, prs, muscles } = counted ? totalsOf(sets, exercises) : known;
  const name = w.name === undefined ? known?.name : w.name;
  const row: WorkoutRow = {
    ...w,
    ...(name === undefined ? {} : { name }),
    title:
      name == null && w.kind === 'weights' && recordedDay(day) === null && known?.date === w.date
        ? known.title
        : workoutTitle({ kind: w.kind, name }, recordedDay(day)),
    activeMs: activeMs(w, nowMs),
    sets: n,
    totalG,
    prs,
    ...(muscles ? { muscles } : {}),
    // New times: the server drops the heart rate and reads it again.
    avgBpm: known && sameTimes(known, w) ? known.avgBpm : null,
  };
  return { row, sets, exercises, day };
}

/** A workout's row (3a, 3e) from what is on this device. */
export function localRow(w: WorkoutDto, src: LocalSource, nowMs: number): WorkoutRow {
  return build(w, src, nowMs).row;
}

/** The last finished one before `w` of the same kind and name. */
function previousOf(w: WorkoutRow, rows: readonly WorkoutRow[]): WorkoutRow | null {
  const earlier = rows.filter(
    (r) =>
      r.id !== w.id &&
      r.endedAt !== null &&
      r.kind === w.kind &&
      sameTitle(r.title, w.title) &&
      newerThan(w, r) > 0,
  );
  return earlier.reduce<WorkoutRow | null>(
    (best, r) => (best === null || newerThan(r, best) > 0 ? r : best),
    null,
  );
}

function localHeart(w: WorkoutDto, src: LocalSource): WorkoutHeart {
  const { base, heartGranted } = src;
  if (base && sameTimes(base.workout, w)) return base.heart;
  const before = base?.heart.state;
  const state =
    heartGranted === null
      ? 'none'
      : heartGranted === false
        ? 'denied'
        : heartGranted === undefined &&
            (before === 'none' || before === 'denied' || before === 'expired')
          ? before
          : 'waiting';
  return { state, avg: null, max: null, caloriesKcal: null, stepS: HEART_STEP_S, series: [] };
}

/** Rep count → heaviest weight over every set known here, whatever its date (WorkoutSummary.bests). */
function bestsOf(id: string, src: LocalSource, sets: readonly SetDto[]): Record<number, number> {
  const out: Record<number, number> = {};
  const add = (reps: number, weightG: number) => {
    out[reps] = Math.max(out[reps] ?? 0, weightG);
  };
  const known = [
    src.base?.bests?.[id],
    ...src.boots.map((b) => b.exercises.find((e) => e.id === id)?.bestByReps),
  ];
  for (const bests of known) {
    for (const [reps, weightG] of Object.entries(bests ?? {})) add(Number(reps), weightG);
  }
  for (const s of sets) if (s.exerciseId === id) add(s.reps, s.weightG);
  return out;
}

/** A workout's summary (3d) from what is on this device. */
export function localSummary(w: WorkoutDto, src: LocalSource, nowMs: number): LocalSummary {
  const { row, sets, exercises, day } = build(w, src, nowMs);
  const { base } = src;
  const previous = previousOf(row, src.rows ?? []);
  // The server looked already, for this start and name.
  const looked =
    !!base && base.workout.startedAt === w.startedAt && sameTitle(base.workout.title, row.title);
  const ids = [...new Set(sets.map((s) => s.exerciseId))];
  const out: LocalSummary = {
    workout: row,
    previous,
    ready: base?.workout.date === w.date ? base.ready : (day?.ready ?? null),
    sets,
    exercises: ids
      .flatMap((id) => exercises.get(id) ?? [])
      .map((e) => asOf(e, w.date, sets))
      .sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name))),
    bests: Object.fromEntries(ids.map((id) => [id, bestsOf(id, src, sets)])),
    heart: localHeart(w, src),
  };
  if (!previous && !src.rowsComplete && !looked) out.previousUnknown = true;
  return out;
}

/** Whether a queued set (new, edited or deleted) changes what this summary shows. */
export function setsTouch(summary: WorkoutSummary, mutations: readonly Mutation[]): boolean {
  const ids = new Set(summary.sets.map((s) => s.id));
  return mutations.some(
    (m) =>
      (m.type === 'set.delete' && ids.has(m.id)) ||
      (m.type === 'set.upsert' && (ids.has(m.set.id) || setIsInside(summary.workout, m.set))),
  );
}

/**
 * The server's finished workouts with the local changes merged in, newest first: changed ones
 * through `row`, deleted and running ones left out. While the server has older pages (`more`), a
 * changed one from before the last row waits for its page.
 */
export function mergeRows(
  server: readonly WorkoutRow[],
  more: boolean,
  changed: WorkoutChanges,
  runningId: string | null,
  row: (w: WorkoutDto, known: WorkoutRow | null) => WorkoutRow,
): WorkoutRow[] {
  const byId = new Map(server.map((r) => [r.id, r]));
  const last = server.at(-1);
  for (const [id, w] of changed) {
    const known = byId.get(id) ?? null;
    byId.delete(id);
    if (!w || w.endedAt === null) continue;
    if (more && last && newerThan(w, last) < 0) continue;
    byId.set(id, row(w, known));
  }
  if (runningId !== null) byId.delete(runningId);
  return [...byId.values()].sort((a, b) => newerThan(b, a));
}
