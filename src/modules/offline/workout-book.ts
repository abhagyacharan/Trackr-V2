// The running workout and what this device knows of finished ones (spec m8-workouts wp2). One
// per engine; not React: use-workouts.ts reads it. It only adds to the engine's queue: every
// change is a whole-state `workout.upsert` (or a `workout.delete`), and what shows is the
// server's last state with the queue applied (workouts/local.ts).
//
// Kept in the user's offline database under `workouts-local` (the `progress` store), so it
// survives a reload and goes with the rest on sign-out:
// - `known`: workouts that finished or were deleted in a batch the server applied. A bootstrap
//   only has the running one, so without this a workout would vanish between its sync and the
//   next answer of the list or the summary. An answer asked for later wins.
// - `kept`: the last "Keep going" answer, and the workout it was given for.
// - `refused`: the last workout change the server refused, until dismissed or a later change to
//   that workout is applied.
//
// Times come from the phone's clock at the tap. The server refuses for good an end before the
// start or a pause that ends before it begins, so if the clock went back they are moved forward
// to the last moment known (never lost, at most 24 hours after the start).
import type { ActivityDto } from '@/modules/activity/types';
import { newId } from '@/lib/id';
import type { Mutation, SyncError } from '@/modules/sync/schema';
import { todayIn } from '@/modules/today/dates';
import type { TodayBootstrap } from '@/modules/today/types';
import { isPaused } from '@/modules/workouts/clock';
import {
  clampEnd,
  endedBy,
  inputOf,
  knownSets,
  MAX_WORKOUT_MS,
  mergeRows,
  localRow,
  recordedDay,
  reduceWorkouts,
  setIsInside,
  storedWorkout,
  type LocalSource,
  type WorkoutChanges,
} from '@/modules/workouts/local';
import { MAX_PAUSES } from '@/modules/workouts/schema';
import { workoutTitle } from '@/modules/workouts/titles';
import type {
  Pause,
  WorkoutDto,
  WorkoutKind,
  WorkoutPage,
  WorkoutRow,
  WorkoutSummary,
} from '@/modules/workouts/types';
import type { OfflineEngine } from './engine';
import type { CacheRecord, TodayStatus } from './types';

export const WORKOUTS_LOCAL_KEY = 'workouts-local';
/** GET /api/workouts, the first page. */
export const WORKOUTS_KEY = 'workouts';
/** GET /api/workouts/[id]. */
export const summaryKey = (id: string) => `workout:${id}`;
/** 3a's cached read (activity-read.ts), for the heart grant. */
const ACTIVITY_KEY = 'activity';

const MAX_KNOWN = 30;

type WorkoutMutation = Extract<Mutation, { type: 'workout.upsert' | 'workout.delete' }>;

/** `at`: when it was applied (ms). `mark`: the engine's appliedMark then; 0 after a reload. */
export type KnownWorkout = { id: string; w: WorkoutDto | null; at: number; mark: number };

/** A change the server refused for good (SyncError); the workout shows as the server has it. */
export type RefusedWorkout = {
  id: string;
  /** Null when the refused change was a delete. */
  kind: WorkoutKind | null;
  startedAt: string | null;
  error: SyncError | (string & {});
};

type Saved = {
  known: Omit<KnownWorkout, 'mark'>[];
  kept: { id: string; at: string } | null;
  refused: RefusedWorkout | null;
};

export type WorkoutView = {
  running: WorkoutDto | null;
  /** The running one's name; null when none runs. */
  title: string | null;
  /** The last set logged inside the running one. */
  lastSetAt: string | null;
  /** Its last set it can end at: no later than 24 hours after the start. */
  endAt: string | null;
  /** The last "Keep going" for the running one. */
  keptAt: string | null;
  refused: RefusedWorkout | null;
  status: TodayStatus;
  /** The profile's (the device's until a bootstrap is known). */
  timeZone: string;
};

const ms = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();

export class WorkoutBook {
  private known: KnownWorkout[] = [];
  private kept: Saved['kept'] = null;
  private refusedOne: RefusedWorkout | null = null;
  /** As it was before finish(), for Undo. */
  private beforeFinish = new Map<string, WorkoutDto>();
  /** Copies read from the database for the local summary (the cached list, 3a's read). */
  private side = new Map<string, CacheRecord>();
  private writes: Promise<unknown> = Promise.resolve();
  private seen: { revision: number; view: WorkoutView } | null = null;
  private reduced: { revision: number; value: ReturnType<typeof reduceWorkouts> } | null = null;

  constructor(private readonly engine: OfflineEngine) {}

  // ---- What the engine tells it

  /** What was kept in the database, read when it opened. */
  restore(data: unknown): void {
    const saved = data as Partial<Saved> | undefined;
    if (!saved) return;
    const have = new Set(this.known.map((k) => k.id));
    for (const k of saved.known ?? []) {
      if (!have.has(k.id)) this.known.push({ ...k, mark: 0 });
    }
    this.kept ??= saved.kept ?? null;
    this.refusedOne ??= saved.refused ?? null;
  }

  /** The server refused this change; it has left the queue. */
  refused(m: WorkoutMutation, error: string): void {
    this.refusedOne =
      m.type === 'workout.upsert'
        ? { id: m.workout.id, kind: m.workout.kind, startedAt: m.workout.startedAt, error }
        : { id: m.id, kind: null, startedAt: null, error };
    this.save();
  }

  /** The server applied this change: an earlier refusal of the same workout no longer matters. */
  accepted(m: Mutation): void {
    const id =
      m.type === 'workout.upsert' ? m.workout.id : m.type === 'workout.delete' ? m.id : null;
    if (id === null || this.refusedOne?.id !== id) return;
    this.refusedOne = null;
    this.save();
  }

  /**
   * The server applied these (in order), and they leave the queue: remember what finished or was
   * deleted. Called before they are folded into the bootstraps.
   */
  settle(applied: readonly Mutation[]): void {
    if (!applied.some((m) => m.type === 'workout.upsert' || m.type === 'workout.delete')) return;
    const days = this.engine.cachedDays();
    const { changed } = reduceWorkouts(days[0]?.workout ?? null, applied, {
      timeZone: this.timeZone(days),
      sets: knownSets(days, this.engine.overlay()),
    });
    const at = this.engine.time().getTime();
    const mark = this.engine.appliedMark;
    const rest = this.known.filter((k) => !changed.has(k.id));
    const now = [...changed].flatMap(([id, w]) =>
      w !== null && w.endedAt === null ? [] : [{ id, w, at, mark }],
    );
    this.known = [...rest, ...now].slice(-MAX_KNOWN);
    this.save();
  }

  private save(): void {
    const saved: Saved = {
      known: this.known.map(({ id, w, at }) => ({ id, w, at })),
      kept: this.kept,
      refused: this.refusedOne,
    };
    this.engine.writeCache(WORKOUTS_LOCAL_KEY, saved);
  }

  // ---- What shows

  private timeZone(days: readonly TodayBootstrap[]): string {
    return days[0]?.profile.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  /** The server's running workout (from the freshest bootstrap) with the queue applied. */
  private current(): ReturnType<typeof reduceWorkouts> {
    const { revision } = this.engine;
    if (this.reduced?.revision !== revision) {
      const days = this.engine.cachedDays();
      const queue = this.engine.overlay();
      const value = reduceWorkouts(days[0]?.workout ?? null, queue, {
        timeZone: this.timeZone(days),
        sets: knownSets(days, queue),
      });
      this.reduced = { revision, value };
    }
    return this.reduced.value;
  }

  /** The running workout and its clocks' inputs: the same object until one of them changes. */
  view(): WorkoutView {
    const { revision } = this.engine;
    if (this.seen?.revision === revision) return this.seen.view;
    const { running } = this.current();
    const days = this.engine.cachedDays();
    const timeZone = this.timeZone(days);
    const day = this.engine.view(todayIn(timeZone, this.engine.time()));
    const next: WorkoutView = {
      running,
      title: running && this.titleOf(running),
      lastSetAt: running && this.lastSetAt(running),
      endAt: running && this.lastSetAt(running, ms(running.startedAt) + MAX_WORKOUT_MS),
      keptAt: running && this.kept?.id === running.id ? this.kept.at : null,
      refused: this.refusedOne,
      // Another day's copy says what runs while today's is on its way.
      status: day.status === 'loading' && days.length > 0 ? 'ready' : day.status,
      timeZone,
    };
    const last = this.seen?.view;
    const same = last !== undefined && JSON.stringify(last) === JSON.stringify(next);
    this.seen = { revision, view: same ? last : next };
    return this.seen.view;
  }

  private titleOf(w: WorkoutDto): string {
    const day = this.engine.view(w.date).data ?? undefined;
    // Before the first set no day is recorded: the one Today shows, which that set will record.
    const planned = day?.nextUp.isRest
      ? undefined
      : day?.splitDays.find((d) => d.id === day.nextUp.dayId && !d.isRest);
    return workoutTitle(w, recordedDay(day) ?? planned?.name ?? null);
  }

  private lastSetAt(w: WorkoutDto, until = Infinity): string | null {
    const sets = knownSets(this.engine.cachedDays(), this.engine.overlay());
    return sets.findLast((s) => setIsInside(w, s) && ms(s.loggedAt) <= until)?.loggedAt ?? null;
  }

  /** Whether a change to this workout still waits in the queue. */
  isQueued(id: string): boolean {
    return this.engine
      .overlay()
      .some((m) =>
        m.type === 'workout.upsert'
          ? m.workout.id === id
          : m.type === 'workout.delete' && m.id === id,
      );
  }

  /**
   * What changed on this device since a server answer: the applied changes `isNewer` lets
   * through, then the queue. Null: deleted.
   */
  changes(isNewer: (k: KnownWorkout) => boolean): {
    running: WorkoutDto | null;
    changed: WorkoutChanges;
  } {
    const { running, changed } = this.current();
    const all: WorkoutChanges = new Map(this.known.filter(isNewer).map((k) => [k.id, k.w]));
    for (const [id, w] of changed) all.set(id, w);
    return { running, changed: all };
  }

  /** Read what the local summary also uses (the cached list, the heart grant). Never throws. */
  async loadSide(): Promise<void> {
    const keys = [WORKOUTS_KEY, ACTIVITY_KEY];
    const read = await Promise.all(keys.map((k) => this.engine.readCacheRecord(k)));
    read.forEach((r, i) => {
      if (r) this.side.set(keys[i], r);
    });
    if (read.some(Boolean)) this.engine.touch();
  }

  private copy<T>(key: string): { data: T; fetchedAt: string } | undefined {
    const rec = this.engine.peekCacheRecord(key) ?? this.side.get(key);
    return rec as { data: T; fetchedAt: string } | undefined;
  }

  /** The finished workouts known here: the cached first page with the local changes. */
  rows(also: readonly WorkoutRow[] = []): { rows: WorkoutRow[]; complete: boolean } {
    const page = this.copy<WorkoutPage>(WORKOUTS_KEY);
    const since = page ? ms(page.fetchedAt) : -Infinity;
    const { running, changed } = this.changes((k) => k.at > since);
    const items = page?.data.items ?? [];
    const have = new Set(items.map((r) => r.id));
    const src = this.source();
    const now = this.engine.time().getTime();
    return {
      rows: mergeRows(
        [...items, ...also.filter((r) => !have.has(r.id))],
        false,
        changed,
        running?.id ?? null,
        (w, baseRow) => localRow(w, { ...src, baseRow }, now),
      ),
      complete: page !== undefined && page.data.next === null,
    };
  }

  /** What local rows and summaries are made from. */
  source(): LocalSource {
    const activity = this.copy<ActivityDto>(ACTIVITY_KEY)?.data;
    return {
      boots: this.engine.cachedDays().flatMap((b) => this.engine.view(b.date).data ?? []),
      mutations: this.engine.overlay(),
      heartGranted: !activity
        ? undefined
        : activity.connection.status === 'none'
          ? null
          : activity.grants?.heart === true,
    };
  }

  // ---- Changes

  /** One change at a time, each from the latest state (other tabs' writes included). */
  private change<T>(fn: () => T | Promise<T>): Promise<T> {
    const run = this.writes.then(() => this.engine.refreshFromStore()).then(fn);
    this.writes = run.catch(() => undefined);
    return run;
  }

  /** Another session of its date takes its name from the split, so that day is not this one's. */
  sharesDay(w: Pick<WorkoutDto, 'id' | 'date'>): boolean {
    const { running } = this.current();
    return [...this.rows().rows, ...(running ? [running] : [])].some(
      (r) => r.id !== w.id && r.date === w.date && r.kind === 'weights' && r.name == null,
    );
  }

  /**
   * Another name for a running or finished one (null: none of its own), and for weight training the
   * split day its date now counts as (rename.ts; left out: not touched). False when the workout is
   * not known on this device.
   */
  rename(id: string, name: string | null, splitDayId?: string | null): Promise<boolean> {
    return this.change(async () => {
      const w = await this.find(id);
      if (!w) return false;
      // Undo after this brings back the clock, not the old name.
      const before = this.beforeFinish.get(id);
      if (before) this.beforeFinish.set(id, { ...before, name });
      const day = splitDayId === undefined || this.sharesDay(w) ? {} : { splitDayId };
      const workout = { ...inputOf(storedWorkout(inputOf({ ...w, name }), w.date)), ...day };
      this.engine.queueWorkouts([{ type: 'workout.upsert', mid: newId(), workout }]);
      return true;
    });
  }

  private upsert(...workouts: WorkoutDto[]): void {
    this.engine.queueWorkouts(
      workouts.map((w) => ({
        type: 'workout.upsert',
        mid: newId(),
        // As the server will store it: pauses inside the workout, in order.
        workout: inputOf(storedWorkout(inputOf(w), w.date)),
      })),
    );
  }

  /** When it ends by the clock: now, or the last moment known in it if the clock went back. */
  private endNow(w: WorkoutDto, nowMs: number): number {
    const start = ms(w.startedAt);
    const moments = w.pauses.flatMap((p) => (p.to === null ? [ms(p.from)] : [ms(p.to)]));
    const lastSet = this.lastSetAt(w, start + MAX_WORKOUT_MS);
    if (lastSet !== null) moments.push(ms(lastSet));
    return clampEnd(start, Math.max(nowMs, ...moments));
  }

  /**
   * Starts one now. One that still runs ends by the spec's rule (its last set, else this start),
   * sent first, so the server agrees whatever it has.
   */
  start(kind: WorkoutKind): Promise<WorkoutDto> {
    const now = this.engine.time();
    return this.change(() => {
      const other = this.current().running;
      const days = this.engine.cachedDays();
      const startedAt = now.toISOString();
      const date = todayIn(this.timeZone(days), now);
      const next: WorkoutDto = { id: newId(), kind, date, startedAt, endedAt: null, pauses: [] };
      if (!other) this.upsert(next);
      else if (ms(startedAt) > ms(other.startedAt)) {
        this.upsert(endedBy(other, startedAt, knownSets(days, this.engine.overlay())), next);
      } else {
        // The clock went back past the other one's start.
        this.upsert({ ...other, endedAt: iso(this.endNow(other, now.getTime())) }, next);
      }
      return next;
    });
  }

  /** The running one when this runs, if it is still the one that showed at the tap. */
  private stillRunning(shown: string | undefined): WorkoutDto | null {
    const { running } = this.current();
    return running && (shown === undefined || running.id === shown) ? running : null;
  }

  pause(): Promise<void> {
    const now = this.engine.time().getTime();
    const shown = this.view().running?.id;
    return this.change(() => {
      const w = this.stillRunning(shown);
      // At the server's limit of pauses the clock goes on rather than the change be refused.
      if (!w || isPaused(w) || w.pauses.length >= MAX_PAUSES) return;
      const from = Math.max(now, ms(w.startedAt), ...w.pauses.map((p) => ms(p.to ?? p.from)));
      this.upsert({ ...w, pauses: [...w.pauses, { from: iso(from), to: null }] });
    });
  }

  resume(): Promise<void> {
    const now = this.engine.time().getTime();
    const shown = this.view().running?.id;
    return this.change(() => {
      const w = this.stillRunning(shown);
      const open = w?.pauses.at(-1);
      if (!w || !open || open.to !== null) return;
      const to = iso(Math.max(now, ms(open.from)));
      this.upsert({ ...w, pauses: [...w.pauses.slice(0, -1), { from: open.from, to }] });
    });
  }

  /**
   * Ends the running one now, or at `at` (the last set, from "Still going?"). Returns its id, also
   * when it had already ended elsewhere. Rejects when none runs.
   */
  finish(at?: string): Promise<string> {
    const now = this.engine.time().getTime();
    const shown = this.view().running?.id;
    return this.change(() => {
      const w = this.stillRunning(shown);
      if (!w) {
        if (shown !== undefined) return shown;
        throw new Error('No activity is running');
      }
      const given = at === undefined ? NaN : ms(at);
      const end = Number.isNaN(given) ? this.endNow(w, now) : clampEnd(ms(w.startedAt), given);
      this.beforeFinish.set(w.id, w);
      this.upsert({ ...w, endedAt: iso(end) });
      return w.id;
    });
  }

  /**
   * Runs again as before the finish (paused if it was). Nothing happens when another one runs by
   * now: the server would only end this one again, at a guess.
   */
  undoFinish(id: string): Promise<void> {
    return this.change(async () => {
      if (this.current().running) return;
      const before = this.beforeFinish.get(id);
      const w = before ?? (await this.find(id));
      if (!w || (!before && w.endedAt === null)) return;
      this.beforeFinish.delete(id);
      // After a reload: a pause that lasts to the very end was open when it finished.
      const pauses = w.pauses.map<Pause>((p, i) =>
        w.endedAt !== null && i === w.pauses.length - 1 && p.to === w.endedAt
          ? { from: p.from, to: null }
          : p,
      );
      this.upsert({ ...w, endedAt: null, pauses });
    });
  }

  /**
   * New times for a finished workout: a start in the future becomes now, a length over 24 hours
   * 24 hours. False, and nothing changes, when the end is not after the start, a time cannot be
   * read, or the workout is not known on this device.
   */
  setTimes(id: string, startedAt: string, endedAt: string): Promise<boolean> {
    const start = Math.min(ms(startedAt), this.engine.time().getTime());
    const end = ms(endedAt);
    return this.change(async () => {
      if (!(end > start)) return false;
      const w = await this.find(id);
      if (!w) return false;
      const sameStart = ms(w.startedAt) === start;
      const zone = this.timeZone(this.engine.cachedDays());
      this.beforeFinish.delete(id);
      this.upsert({
        ...w,
        date: sameStart ? w.date : todayIn(zone, new Date(start)),
        startedAt: iso(start),
        endedAt: iso(clampEnd(start, end)),
      });
      return true;
    });
  }

  /** Deletes it, running or finished; its sets stay. */
  remove(id: string): Promise<void> {
    return this.change(() => {
      this.beforeFinish.delete(id);
      this.engine.queueWorkouts([{ type: 'workout.delete', mid: newId(), id }]);
    });
  }

  /** "Keep going": do not ask again for 4 hours. */
  keepGoing(): void {
    const { running } = this.view();
    if (!running) return;
    this.kept = { id: running.id, at: this.engine.time().toISOString() };
    this.save();
    this.engine.touch();
  }

  /** The user saw that a change was refused. */
  dismissRefused(): void {
    if (!this.refusedOne) return;
    this.refusedOne = null;
    this.save();
    this.engine.touch();
  }

  /** A workout by id as last known here: the queue, then the newest of the cached copies. */
  private async find(id: string): Promise<WorkoutDto | null> {
    const { running, changed } = this.current();
    if (changed.has(id)) return changed.get(id) ?? null;
    if (running?.id === id) return running;
    const [summary, list] = await Promise.all([
      this.engine.readCacheRecord(summaryKey(id)),
      this.engine.readCacheRecord(WORKOUTS_KEY),
    ]);
    const known = this.known.find((k) => k.id === id);
    const row = (list?.data as WorkoutPage | undefined)?.items.find((r) => r.id === id);
    const copies: { w: WorkoutDto | null; at: number }[] = [
      ...(known ? [known] : []),
      ...(summary
        ? [{ w: (summary.data as WorkoutSummary).workout, at: ms(summary.fetchedAt) }]
        : []),
      ...(row ? [{ w: row, at: ms(list!.fetchedAt) }] : []),
    ];
    copies.sort((a, b) => b.at - a.at);
    return copies[0]?.w ?? null;
  }
}
