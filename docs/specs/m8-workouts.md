# Spec: M8 workouts (start an activity, then see how it went)

> **Status:** draft 2027-01-01, screens approved by the maker 2027-01-01 with changes, now drawn (3b, 3c, 3d, 3e and the changed 3a; review page `docs/design/m8-review.html`). Build plan below, approved by the maker 2027-01-01; built, reviewed, merged (PR #45) and live the same day. Not checked yet: a real workout on the S24 Ultra (#43), and real heart rate and calories from Google (#44). Live heart rate is out (decisions 2027-01-01). Renaming and the fuller summary (section "Added 2027-01-02") were drawn, approved and built 2027-01-02; not checked on the phone yet.

## Goal

Start an activity in Trackr, train, finish, and get a summary Google Health cannot give: **your heart rate against the sets you logged**, and whether this session beat your last one of the same kind. Google knows your pulse but not what you lifted; Trackr knows both.

Follows: specs `m1-core-loop.md` (sets, sync), `m3-activity.md` and `m6-sleep-heart.md` (Google connection, 3a), `m7-insights.md` (Ready, wording rules).

## In scope (proposed)

### 1. Start and run

- **Start activity** on Activity (3a). Presets: weight training (first, the default), running, walking, cycling, swimming, badminton, other.
- **Running screen:** elapsed time, pause, finish, delete activity (asks first; the same words as on the summary). One activity at a time.
- **Weight training** also shows the day's lifts with last time's numbers and opens the existing log sheet; time since the last set; sets done and total weight so far.
- The timer is worked out from saved start and pause times, so closing the app, locking the phone or a restart never loses it. Starting, pausing and finishing work offline.
- While one is running, every tab shows a small bar that leads back to it.
- Forgotten activity: after 4 hours Trackr asks "Still going?" and offers to end it at the last logged set.

### 2. Summary

- **At once, without Fitbit:** duration, sets, total weight, PRs, average rest between sets, and each lift next to last time.
- **After the Fitbit syncs:** average and highest heart rate, a heart rate graph with each set marked on it, how far the heart rate fell in the minute after each set, calories for a run or a ride if Google gives them for that time range.
- **How it went:** one plain sentence with its reasons, judged on lifts first (against the last session of the same split day), then heart rate, then that morning's Ready. Fixed rules, no score, no AI, no medical claims. Not enough history says so.
- Waiting for data: "Heart rate arrives after your Fitbit syncs", with a Check now button. No Fitbit or no heart permission: the summary stands without it.
- **History:** past activities on 3a, newest first; each opens its summary; edit the times, delete.

### 3. Activity page tidy-up (3a)

- Steps, active minutes, calories, distance, resting heart rate and Ready to train in one grid of six (2 across on the phone, 3 on desktop); sleep below on a row of its own. (Ready to train took HRV's tile on 2027-01-02; HRV stays in the chart, the day card and Ready's sheet.)
- The chart's metric chips become a drop-down; 7 / 30 days stays a switch.

## Data (proposed)

- New table `workout`: client-made UUIDv7 `id`, `user_id`, `kind`, `started_at`, `ended_at` (null while running), pauses, `date` (floating). Written only through new `POST /api/sync` mutations, ownership-checked, idempotent. At most one running per user.
- Sets are matched to a workout by `lift_set.logged_at` falling inside it: no change to sets. A set logged later at home is not placed on the graph.
- Heart rate for a finished workout: read from the Health API `heart-rate` type with the heart scope already granted, reduced to one value per 15 seconds and stored with the workout. This reverses M6's "no intraday heart rate", only for the time of a workout.
- Heart rate rows are deleted on Google disconnect and when the heart scope is withdrawn; workouts stay. Export, account delete and /privacy cover both.

## Check after the first real workout

The maker starts training 2027-01-02. The build does not wait for it: the app decides per workout whether the readings are dense enough to place on sets ("Rules fixed for the build"). Then read one real workout from the Health API: how dense are the Air's readings while lifting, and how long after a sync do they arrive? Tune the 60 % if needed.

**Answer (2027-01-02, one session):** 316 of 318 steps had a reading (99 %), complete at the sync 13 seconds after Finish; average and highest the same as Google Health shows. The 60 % stays. Still open: active calories for a run or a ride.

## Out of scope

Live heart rate, heart rate zones (Trackr has no age or maximum heart rate), GPS routes, AI-written summaries, writing workouts back to Google (needs a new scope), automatic detection.

## Exit criteria (proposed)

Start, log sets, finish and see the summary, also offline; the timer survives a restart; heart rate fills in from the faked Health API in e2e; user B cannot read or change user A's workouts; 3a tidy-up; checked at the gym on the S24 Ultra.

## Answers (2027-01-01)

1. M8 is built now, next to the launch checks, which are the maker's.
2. Logging a set with no activity running stays as today, with no prompt.
3. Every tall button in the app becomes square with soft corners, not only the new ones.

## Rules fixed for the build

- **One running activity per user is a database rule** (partial unique index on `user_id` where `ended_at is null`). If a second one arrives (another device, or an old queued write), nothing is rejected: the one started last keeps running and the other ends at its last set, or at the new one's start when it has none. Losing a timer at the gym is worse than a guessed end, which can be edited.
- **Time** = end (or now) minus start minus pauses. Both are saved times, never a counter.
- **Limits:** a start more than 5 minutes in the future is refused (`invalid_date`). A finish is capped at 24 hours after the start, by the client and the server, never refused. Pauses are in order, inside the activity and do not overlap; finishing closes an open pause.
- **Finish asks first** ("Finish this activity?", 3c; the maker, 2027-01-02), every time, so a stray touch never ends an activity. The clock runs on behind the question; it ends when Finish activity is tapped. Undo stays.
- **Undo finish** is the same `workout.upsert` with `endedAt: null`.
- **Heart state** (server): no Google connection `none`; no heart scope `denied`; readings `full` or `sparse`; none yet and ended under 48 hours ago `waiting`; else `missing`.
- **Sets belong by time:** `started_at <= logged_at <= ended_at`, own sets only. Editing the times changes which sets belong.
- **The name:** the one given to it ("Added 2027-01-02"); without one, weight training shows the split day recorded for its date (Push), else "Weight training".
- **How it went** (pure function, fixed rules, first match):
  1. no earlier finished activity of the same kind (and split day, for weights): _Your first timed Push_;
  2. weights, a PR, or total weight up 5 % or more: _Stronger than your last Push_;
  3. weights, total weight down 5 % or more: _Lighter than your last Push_;
  4. weights, otherwise: _About the same as your last Push_;
  5. other kinds: the length, and the difference from last time.

  Reasons under it, three at most: PRs, the total against last time, then that morning's Ready. Total weight counts both dumbbells and leaves bodyweight reps out. No medical words.

- **Heart rate picks its own version:** a workout is `full` when at least 60 % of its 15-second steps have a reading (pauses left out), else `sparse` (average and highest only). So the build does not wait for the first real workout; that workout only tunes the 60 %.
- **Fell in a minute** = the highest value from the set's `logged_at` minus 30 s to plus 15 s, less the value 60 s after that peak. No value within 15 s of either: nothing is shown for that set.
- **When heart rate is read:** after every successful Google sync, for own workouts that ended in the last 3 days and are not complete. Complete means readings reach the last minute of the workout, or 48 hours have passed. Changing the times reads it again, however long ago it ended. When Google has ended the connection, a heart rate not read yet says so and offers Reconnect (`expired`). Check now is the existing sync (1 per 5 minutes).
- **Calories for a run** show only if Google answers them for a time range (checked in wp3 against the docs and the first real run); otherwise the card has two numbers, not an empty third.

## Contracts (frozen)

```ts
// src/modules/workouts/types.ts
type WorkoutKind =
  | 'weights' | 'running' | 'walking' | 'cycling' | 'swimming' | 'badminton' | 'other';
type Pause = { from: string; to: string | null }; // ISO; an open pause has to: null and is last
type WorkoutDto = {
  id: string; kind: WorkoutKind; date: string;
  startedAt: string; endedAt: string | null; pauses: Pause[];
};
type WorkoutRow = WorkoutDto & {
  title: string; activeMs: number; sets: number; totalG: number; prs: number; avgBpm: number | null;
};
type HeartState = 'full' | 'sparse' | 'waiting' | 'missing' | 'expired' | 'none' | 'denied';
type WorkoutHeart = {
  state: HeartState; avg: number | null; max: number | null; caloriesKcal: number | null;
  stepS: 15; series: (number | null)[]; // from startedAt; empty unless full
};
type WorkoutSummary = {
  workout: WorkoutRow; previous: WorkoutRow | null; ready: ReadyDto | null;
  sets: SetDto[]; exercises: ExerciseDto[]; heart: WorkoutHeart;
};

// POST /api/sync, added mutations (src/modules/sync/schema.ts)
{ mid, type: 'workout.upsert', workout: { id, kind, startedAt, endedAt, pauses } } // whole state
{ mid, type: 'workout.delete', id }
// the server works out `date` from startedAt in the profile's time zone

// Reads
TodayBootstrap.workout: WorkoutDto | null            // the running one, whatever its date
GET /api/workouts?before=<startedAt>  -> { ok, data: { items: WorkoutRow[]; next: string | null } } // 20
GET /api/workouts/[id]                -> { ok, data: WorkoutSummary }, 404 when missing or not owned

// Pages: /activity/now (3c), /activity/history (3e), /activity/[workoutId] (3d)
```

Tables (migration `0006`):

- `workout`: `id` uuid pk (client-made), `user_id`, `kind`, `date`, `started_at`, `ended_at` null, `pauses` jsonb; unique `(id, user_id)`; the partial unique index; checks on kind, `ended_at > started_at` and at most 24 hours.
- `workout_heart`: `workout_id` pk with a composite FK `(workout_id, user_id)` on delete cascade, `avg_bpm`, `max_bpm`, `calories_kcal`, `series` smallint[], `complete`, `synced_at`. Apart from `workout` so disconnecting Google, or withdrawing the heart scope, deletes it on its own.

## Added 2027-01-02: rename, and a summary that says more

From the maker's first gym day; screens 3c and 3d, approved 2027-01-02.

- **Rename** (More menu on 3c and 3d): for weights the split's days and Full body as chips, or own words (40 characters at most); other kinds have only the words. A line above Save says what it does.
  - A day of the split: the session is that day, and next up follows it. No name is stored.
  - Full body or own words: the name is stored and the date counts as no split day, so next up is what it was before the session. If another weights session without a name has the same date, the day stays.
  - Sessions are compared with the last one of the same kind and name, whatever its capitals.
  - Works offline, as part of `workout.upsert`.
- **New lifts are not PRs here.** A lift's first session counts as "new lifts"; the PR count on a summary and in the list leaves those sets out. Today and Progress keep their day-1 PR badge.
- **Steady cardio after the sets** (`steady-cardio.ts`): after the last set, at least 10 minutes with readings within about 10 bpm of their average, no gap or pause over a minute, and an average no lower than during the sets (so resting with the clock on is not cardio). The climb and the cool-down are left out. Shown in the sentence, on the chart and under it. Only with `full` heart rate, and worked out on read, never stored.
- **Sets per muscle**, next to last time's when there is one.
- **Next, try** (`next-try.ts`) on each lift: the step that beats its best over every date: one rep more; once the best has 12 reps, the next weight up if beating the best with it takes at least 6 reps. Bodyweight: always one rep more.

Contract, all added: `WorkoutDto.name`, `WorkoutRow.muscles`, `WorkoutSummary.bests`, `SplitDayDto.trainedBefore`; `name` and `splitDayId` in `workout.upsert` (left out by an older app: the stored name stays). Migration `0007`: `workout.name`.

## Build plan

Order: wp1 alone; then wp2 and wp3 at the same time; then wp4 and wp5 at the same time. The orchestrator does the shared pieces first (button shape, the milestone row) and last (e2e `tests/e2e/m8-workouts.spec.ts`, `/privacy` text, components.md rows, kit page, docs, browser check next to the prototypes).

### wp1: data and sync

Model: opus (ownership, sync replays, the one-running rule)
Depends on: none
Files: `src/server/db/schema/{workouts,index}.ts`, `drizzle/0006_*`, `src/modules/workouts/{types,schema}.ts`, `src/modules/sync/schema.ts`, `src/server/data/{sync,workouts,today,export,activity}.ts`, `src/modules/today/types.ts`, `src/app/api/workouts/**`, `src/server/google/sync.ts` (deletion on disconnect and withdrawal only), and their tests
Do: the tables, both mutations, the reads above, export (JSON and CSV), deletion.
Done when: integration tests prove that replays are harmless; a second start leaves one running; user B cannot read, change or delete user A's workout (404 or `not_found`); disconnect and a withdrawn heart scope delete `workout_heart` and keep `workout`; deleting a workout keeps its sets; export has both tables.
Out of scope: reading heart rate, any UI.

### wp2: offline client and the summary rules

Model: opus
Depends on: wp1
Files: `src/modules/offline/**`, `src/modules/workouts/{clock,summary,heart-sets}.ts` and tests
Provides: `useWorkout()` (`running`, `start(kind)`, `pause()`, `resume()`, `finish(at?)`, `setTimes(id, start, end)`, `remove(id)`, `undoFinish()`), `useWorkouts()` (the list), `useWorkoutSummary(id)`; `activeMs(w, now)`, `howItWent(summary)`, `setHeart(series, startedAt, set)`.
Done when: unit tests cover start, pause, resume, finish and delete offline and after a reload; a just-finished workout has a summary with no network; each rule above; a day change at midnight; old cached bootstraps without `workout`.
Out of scope: UI, server.

### wp3: heart rate from Google

Model: opus
Depends on: wp1
Files: `src/server/google/{health-client,sync,workout-heart}.ts`, `src/modules/activity/health.ts`, `tests/fake-google/**`, and their tests
Do: read `heart-rate` samples for a workout's time range with the scope already granted, reduce to 15-second values, store, mark complete. Check the field names, page size and the calories question in Google's docs first.
Done when: tests cover full, sparse, late, empty and paged answers, a 403 (scope withdrawn), a reading outside the range and another user's workout; a failed read never fails the daily sync; no reading is ever logged.
Out of scope: UI, new scopes.

### wp4: Activity page, Start, the list, the running bar

Model: sonnet
Depends on: wp2
Files: `src/modules/activity/components/**`, `src/modules/workouts/components/{start-sheet,run-bar,workout-row,history-view}.tsx`, `src/app/(app)/(tabs)/activity/{page,history/**}`, `src/components/shell/app-shell.tsx`, and tests
Do: 3a (six tiles, sleep row, metric menu with the blurred page behind it, Start, last three, Show all), 3b, 3e, the bar on every tab.
Done when: every state in the three prototypes exists; the menu works by keyboard and closes on Esc or a tap outside; phone and desktop.

### wp5: While training, and the summary

Model: opus (the heart rate chart with sets, the clocks)
Depends on: wp2
Files: `src/modules/workouts/components/{running-view,summary-view,heart-chart,edit-times-sheet,delete-sheet}.tsx`, `src/app/(app)/(tabs)/activity/{now,[workoutId]}/**`, `src/app/sw.ts`, and tests
Do: 3c and 3d in every state; the log sheet is the existing one, unchanged. `/activity/now` opens offline; the phone hides the tab bar there.
Done when: every state in both prototypes exists; closing and reopening mid-workout shows the right time; a set can be picked on the chart by touch and keyboard; "Still going?" after 4 hours.

**Checked by the maker after the build:** one real session at the gym on the S24 Ultra, then whether the heart rate came in full or sparse.
