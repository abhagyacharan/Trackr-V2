# Spec: M2 progress and habits

> **Status:** approved 2026-12-15; built on `feat/m2-progress-habits` (wp1–wp5), reviewed and fixed 2026-12-16 (decisions 2026-12-16). Waiting for the push, CI and the check on the phone.

## Goal

The second half of the loop: after logging, the user sees whether they are getting stronger (2a, 2b), fixes a past day (2c), keeps a forgiving weekly streak (on 1a and 2a), and ticks daily habits on Today (4d, ticks on 1a). 4e lists and manages their exercises.

Exit criteria (CLAUDE.md, M2): 2a–2c, streak, habits (4d + ticks on 1a), exercises list 4e; e2e: log over two days → chart and streak; checked on the phone.

Specs this follows: `docs/architecture.md` (data model `habit`, `habit_tick`; `habit.tick` sync op; actions `createHabit` / `renameHabit` / `setHabitArchived` / `reorderHabits`; streak rule; routes `/progress`, `/progress/[exerciseId]`, `/settings/habits`, `/settings/exercises`), flows `docs/design/flows/02-progress.md`, `01-today-log.md` (flow 3), `04-settings.md` (4d, 4e), screens `2a`, `2b`, `2c`, `4d`, `4e`, `1a` (streak card, habits grid), tokens and motion in `docs/design/DESIGN.md`, components in `docs/design/components.md`.

## Where M1 left things (2026-12-15)

- No `habit` / `habit_tick` tables; next migration is `0002`.
- `TodayBootstrap` has no habits, streak, week count or target; `HabitsArea` is a static empty state; no streak card.
- `/progress` is an empty `TabRootPage`; no `/progress/[exerciseId]`; Settings has only the Split row.
- `e1rmG` and `computePrs` exist in `src/modules/lifts/pr.ts`; no chart components.
- The 1b log sheet already logs on a past date (date chip, `useToday(date)`), edits and deletes sets with Undo.

## In scope

### 1. Data (server)

- Migration `0002`: `habit` (`id`, `user_id`, `name` 1..30, `position`, `archived_at`, timestamps; composite `(id, user_id)`; unique `(user_id, lower(name))` among active) and `habit_tick` (`habit_id`, `user_id`, `date`; PK `(habit_id, date)`; FK `(habit_id, user_id)` cascade). At most 10 active habits (checked in the action).
- **Pure logic, tested:**
  - `src/modules/progress/streak.ts`: `computeStreak({ gymDates, today, target })` → `{ weeks, thisWeek: { done, target, days: boolean[7] }, last8: { start, met | 'now' }[] }`. ISO weeks (Monday) in the user's time zone; a week counts when gym days ≥ target; the current week never breaks it, only adds when met (flows area 2).
  - `src/modules/progress/lift-stats.ts`: per-day best e1RM (or most reps at 0 g for bodyweight), change over 4 weeks, sparkline of the last 8 logged days, best by reps (1–12, then 13+), last PR date. Reuses `e1rmG`.
- **Data functions** (`src/server/data/progress.ts`, `habits.ts`), each taking `userId`: `getProgress(userId)` (streak, last 8 weeks, this month's gym days and PR count, habits this week, lifts logged in the last 90 days + total count), `getLift(userId, exerciseId, range, cursor)` (chart points, PR days, best e1RM, best by reps, history 20 days a page; not owned → null → 404 / 9a), `getHabits(userId)`, `getExerciseList(userId)` (A–Z, days logged, last logged date, archived).
- **`TodayBootstrap`** gains (fields added, none renamed): `profile.daysPerWeek`, `habits: { id; name; position; doneToday: boolean }[]` (active, in order), `week: { gymDates: string[] /* this ISO week */; streakWeeks: number; target: number }`. The client adds today's date to `gymDates` when it logs a set offline, so the plate fills at once.
- **`POST /api/sync`** gains `habit.tick` `{ id, habitId, date, done }`: insert or delete the tick, ownership checked, archived habit rejected, idempotent.
- **Server actions** (`src/modules/habits/actions.ts`, through `guarded`): `createHabit`, `renameHabit`, `setHabitArchived`, `reorderHabits` (architecture.md shapes; name taken / over 10 → error with words). Exercise actions also revalidate `/settings/exercises` and `/progress`.
- Integration tests: user B cannot read A's progress, lift, habits or exercise list, nor tick or edit A's habits (not owned = missing); `habit.tick` replay is harmless.

### 2. Offline (client)

- `view.ts` applies `habit.tick` optimistically; `OfflineEngine.tickHabit(date, habitId, done)`; `useToday` returns `tickHabit`. Logging a set adds the day to `week.gymDates`.
- Progress screens offline: see Q2.

### 3. Today (1a)

- Streak card: the loaded bar (`DESIGN.md` signature; plates per streak week, this week's plate filling done / target, the seven day dots) between the day header and Habits, on phone and in the desktop panel; "Streak starts this week" at 0.
- Habits: the 2×2 grid of the first four active habits (checkbox tiles, tick 120 ms), "Show all N" when more (opens a sheet with all active habits; see Q4), offline tick saved on the phone; the empty state links to 4d.

### 4. Progress (2a, 2b, 2c)

- **2a** `/progress`: streak and last 8 weeks, this month in one line, Lifts (sort Recent / PRs / A–Z; last 90 days, "Show all N"), habits this week. Phone one column; desktop panel (streak, weeks, habits) + lifts. States: loading, empty (Log your first lift → Today), filled, offline, error.
- **2b** `/progress/[exerciseId]`: header (name, type, Log → 1b, pencil → 1e), line chart (our own SVG, PR days red, range 3M / 1Y / All, tap or hover for crosshair and value), best e1RM and date, best by reps, history by day newest first (20 per page, best set marked, PR chips). States: loading, one day only (no chart), filled, bodyweight (reps), offline, error; unknown or not-owned id → 9a.
- **2c** day entry: see Q3.

### 5. Settings (4d, 4e)

- Settings gets two rows under "Your plan": Habits, Exercises (4a in full stays M4).
- **4d** `/settings/habits`: active habits in order with the last 7 days as dots and in words; add (inline field), rename, reorder (as 4b: drag handle + Move up/down), archive with Undo; archived collapsed (restore); empty: suggestion chips Creatine, Protein, Water, Stretch; errors (empty, taken, 10 active); read-only offline ("Needs a connection").
- **4e** `/settings/exercises`: the user's exercises A–Z (type icon, days logged, last logged), search (no match state), archived collapsed; tap → 1e edit (existing `ExerciseFormSheet`); New exercise (1e create) as the bottom primary. Catalogue exercises appear only once adopted.

### 6. Tests

- Unit: streak (Monday boundaries in a non-UTC zone, current week never breaks, target change, empty), lift stats (bodyweight, 13+, 4-week change with gaps, ranges), habit tick view.
- Integration: migration on an M1 database; data functions; actions; `habit.tick`; B vs A for every new read and write.
- e2e (Playwright + axe): log on two days (yesterday through the date chip, then today) → 2b shows a two-point chart and 2a's streak card; tick a habit offline → reload online → still ticked. Phone and desktop.

## Out of scope

Activity and Fitbit (M3); 4a in full, export, delete account, 9a page polish (M4); XP and levels (backlog); per-week streak targets history (architecture: current target for all weeks in MVP).

## Questions (answered 2026-12-15 by the maker)

1. **Budget:** no time limit; nothing in M2 is cut (2c and the 2a sort stay).
2. **Progress offline:** as M1 does for Today: 2a and 2b load from `GET /api/progress` and `GET /api/progress/[exerciseId]` on the client and keep the last answer in the per-user IndexedDB store, cleared on sign-out. **Sign-out needs a connection:** offline, the Sign out row is disabled with "Needs a connection" (no tap-then-error); online, everything waiting (sets, day choices, habit ticks) syncs first and the offline data is deleted only after the server signed out. Only items the server rejected can still be dropped, behind the existing "Sign out anyway?" question.
3. **2c** is the 1b log sheet opened at that day's date (title "Bench press · Mon 8 Dec", Done instead of the date chip; edit, delete with Undo, add set), writing through `/api/sync`.
4. **"Show all N" habits on 1a:** a sheet listing every active habit as the same checkbox tiles (one column), with "Edit habits" → 4d at the bottom.
5. **Change over 4 weeks:** best e1RM (or most reps for bodyweight) in the last 4 weeks minus the best in the 4 weeks before, in the user's units ("+5 kg", "same", "−2.5 kg"); "New" when the lift has nothing in the 4 weeks before; nothing shown when it has nothing in the last 4 weeks.

## Build plan

Order: **wp1** alone (this checkout, committed first) → **wp2 ∥ wp3** (worktrees) → **wp4 ∥ wp5** (worktrees). The orchestrator owns `package.json` merges, the `drizzle/` check, `/dev/kit` wiring if two packages need it, and the docs.

### Frozen contracts

Changed during the build (additive): `LiftSummaryDto.best` is `number | null`; `bestByReps[]` gains `repsDone`; `useLift` status adds `'not_found'`; `LogSheet` takes `date` with `mode: 'day'`; `setHabitArchived` takes an optional `position`; `SubPage` takes an optional `lede`; `HabitLists` lives in `progress/types.ts`.


- **`src/modules/progress/types.ts`** (wp1 creates; wp2 fills the server side, wp3–wp5 read it):
  - `StreakDto = { weeks: number; target: number; thisWeek: { start: string; done: number; days: boolean[] /* Mon..Sun */; todayIndex: number }; last8: { start: string; state: 'met' | 'missed' | 'now' }[] }`
  - `WeekDto = { start: string /* this ISO week's Monday */; gymDates: string[] /* this week, sorted */; streakBefore: number /* met weeks in a row ending last week */ }`; `streakFrom(week, target, today): StreakDto`-compatible pieces come from `computeStreak` in `progress/streak.ts`.
  - `Metric = 'e1rm' | 'reps'`
  - `LiftSummaryDto = { id; name; kind; perDumbbell; muscle; metric: Metric; best: number /* g or reps */; change: { delta: number } | 'new' | null; spark: number[] /* ≤ 8, oldest first */; lastPrDate: string | null; lastLogged: string; prCount: number }`
  - `ProgressDto = { profile: { units; timeZone }; streak: StreakDto; month: { gymDays: number; prs: number }; habitsWeek: { id; name; last7: boolean[] /* oldest first, today last */ }[]; lifts: LiftSummaryDto[] /* all, newest lastLogged first */; recentCutoff: string /* today − 90 days */ }`
  - `LiftRange = '3m' | '1y' | 'all'`; `LiftDto = { profile: { units }; exercise: { id; name; kind; perDumbbell; muscle }; metric: Metric; range: LiftRange; points: { date: string; value: number; pr: boolean }[]; best: { value: number; date: string } | null; bestByReps: { reps: number | '13+'; weightG: number; date: string }[]; history: { date: string; sets: SetDto[]; bestSetId: string }[]; nextCursor: string | null }`
  - `HabitDto = { id; name; position: number; archived: boolean; last7: boolean[] }`; `HabitTodayDto = { id; name; position: number; doneToday: boolean }`
  - `ExerciseListItem = { id; name; kind; perDumbbell; muscle; daysLogged: number; lastLogged: string | null; archived: boolean }`
- **`TodayBootstrap`** (wp1, fields added): `profile.daysPerWeek: number`, `habits: HabitTodayDto[]` (active, in order), `week: WeekDto`.
- **Sync** (wp1): `HabitTick = { mid, type: 'habit.tick', habitId: RowId, date: FloatingDate, done: boolean }`; errors reuse `not_found` (missing, not owned or archived) and the date-range error.
- **Routes** (wp2): `GET /api/progress` → `{ ok: true, data: ProgressDto }`; `GET /api/progress/[exerciseId]?range=3m|1y|all&cursor=<date>` → `{ ok: true, data: LiftDto }`, not owned or missing → 404 `{ ok: false, error: 'not_found' }`. Both signed-in, 60 / min, `Cache-Control: no-store`.
- **Data functions** (`src/server/data/`, all take `userId`): `getHabits(userId) → { active: HabitDto[]; archived: HabitDto[] }` and `getExerciseList(userId) → ExerciseListItem[]` (wp1); `getProgress(userId)`, `getLift(userId, exerciseId, range, cursor)` (wp2).
- **Actions** (wp1, `src/modules/habits/actions.ts`): `createHabit({ name })`, `renameHabit({ id, name })`, `setHabitArchived({ id, archived })`, `reorderHabits({ ids })`, each → `Result<{ active: HabitDto[]; archived: HabitDto[] }>`.
- **Client** (wp3): `OfflineEngine.tickHabit(date, habitId, done)`; `useToday(date)` adds `tickHabit(habitId: string, done: boolean): void`; `useProgress() → { data: ProgressDto | null; status: 'loading' | 'ready' | 'offline' | 'error'; retry(): void }` and `useLift(exerciseId, range) → { data: LiftDto | null; status; loadMore(): void; loadingMore: boolean; retry(): void }` in `src/modules/offline/use-progress.ts`; both refetch after a sync batch applies.
- **Streak components** (wp2): `StreakCard({ streak: StreakDto, compact?: boolean })` (the loaded bar for 1a) and `WeeksStrip({ streak: StreakDto })` (2a's last 8 weeks) in `src/modules/progress/components/`.
- **Log sheet day mode** (wp4): `LogSheet` gains `mode?: 'today' | 'day'` (default `'today'`); `'day'` locks the date, titles "<name> · <weekday d MMM>" and hides the date chip.

### wp1: data, habits, sync and Today's bootstrap
Model: opus · Depends on: none · This checkout (test db `trackr_wp1_test`)
Files: `src/server/db/schema/**` (new `habits.ts` + index), `drizzle/**` (0002 via `pnpm db:generate`), `src/modules/progress/{types,streak}.ts` + `streak.test.ts`, `src/modules/habits/{schema,actions}.ts` + tests, `src/modules/sync/schema.ts`, `src/server/data/{sync,today,habits,exercises}.ts` (`exercises.ts` new for `getExerciseList`), `src/modules/today/types.ts`, `src/modules/exercises/actions.ts` (revalidate paths only), `src/app/api/{sync,today}/*.test.ts`, `tests/setup/lift-kit.ts` (habit helpers).
Do: spec §1 except progress/lift reads. Done when: migration applies on an M1 database; streak unit tests (Monday boundary in `Pacific/Auckland` and `America/Los_Angeles`, current week never breaks, empty); `habit.tick` idempotent, rejects archived/not-owned; Today bootstrap returns habits, week and target; actions validated (empty, taken case-insensitively among active, 10 active) and B-vs-A tested; all checks pass.
Out of scope: UI, client code, progress reads.

### wp2: progress reads and streak components
Model: opus · Depends on: wp1 · Worktree (test db `trackr_wp2_test`)
Files: `src/modules/progress/lift-stats.ts` + tests, `src/server/data/progress.ts` + tests, `src/app/api/progress/**`, `src/modules/progress/components/{streak-card,weeks-strip}.tsx`.
Do: spec §1 progress reads (Q5 for change), the two routes, the streak components from the 1a and 2a prototypes (`_app.js` `loadedBar`, `weeksStrip`; DESIGN.md signature; tokens only; plate colours red, blue, yellow, green in turn; this week dashed and filling; screen-reader text per week). Done when: lift-stats unit tests (bodyweight reps, added weight e1RM, 13+, change with gaps, New, ranges, PR days); routes tested incl. 404 for B's id and pagination; components render met/missed/now and 0 weeks.
Out of scope: pages, client hooks.

### wp3: offline client
Model: opus · Depends on: wp1 · Worktree
Files: `src/modules/offline/**`, `src/modules/settings/sign-out-button.tsx`.
Do: spec §2 and Q2: `habit.tick` in `view.ts` (optimistic) and the engine; logging a set adds its date to `week.gymDates` when in this week; `useProgress` / `useLift` with a per-user IDB store (DB version bump, cleared with the rest); sign-out disabled offline with "Needs a connection", syncs everything first (habit ticks and day choices count as waiting). Done when: unit tests for tick replay/dedupe, gym date added once, progress cache read offline and cleared on sign-out, sign-out refusing offline.
Out of scope: screens.

### wp4: Progress screens 2a, 2b, 2c
Model: opus · Depends on: wp2, wp3 · Worktree
Files: `src/app/(app)/(tabs)/progress/**` (incl. `[exerciseId]`), `src/modules/progress/components/**` except the two streak files, `src/components/charts/**` (line chart, sparkline), `src/modules/lifts/components/log-sheet.tsx` (day mode only), `src/app/dev/kit/**` (charts and streak sections), `tests/e2e/m2-progress.spec.ts`.
Do: spec §4, screens 2a, 2b, 2c with every state, phone and desktop, both themes; sort Recent / PRs / A–Z; Show all; chart crosshair by tap and hover, keyboard-reachable points or the numbers as text; 1e from the pencil, 1b from Log. Done when: every prototype state exists; e2e log on two days → 2b chart with two points and 2a streak, axe clean.
Out of scope: Today, settings.

### wp5: Today streak and habits, 4d, 4e
Model: sonnet · Depends on: wp2, wp3 · Worktree
Files: `src/modules/today/**` (habits area, today-view placement, Show all sheet), `src/app/(app)/(tabs)/settings/page.tsx`, `src/app/(app)/(tabs)/settings/{habits,exercises}/**`, `src/modules/habits/components/**`, `src/modules/exercises/components/exercise-list-page*`, `tests/e2e/m2-habits.spec.ts`.
Do: spec §3 and §5, screens 1a (streak card, habits grid, Show all sheet, empty → 4d), 4d (all states), 4e (all states), Settings rows. Done when: every prototype state exists at phone and desktop in both themes; e2e: add a habit on 4d → tick on Today offline → reload online → still ticked; 4e search and archived; axe clean.
Out of scope: Progress screens, log sheet.

After the packages: reviewer, then the orchestrator checks every screen in a browser next to its prototype (phone and desktop, both themes), then docs, then stop point 2.
