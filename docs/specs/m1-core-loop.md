# Spec: M1 core loop

> **Status:** approved 2026-12-14 with the recommended answers to the four questions (end of spec). Built on `feat/m1-core-loop` (wp1–wp6), reviewed and fixed 2026-12-15; waiting for the push, CI and the check on the phone at the gym.

## Goal

The reason Trackr exists: a new user sets up a split in under a minute, and from then on logging a lift takes two taps, shows a PR when there is one, and works with no signal in the gym. The UI is built from library components (`docs/design/components.md`) and matches the approved screens.

Exit criteria (CLAUDE.md, M1): onboarding 0h–0k; split rotation + next up; exercises, the built-in catalogue and 1d Log an exercise; Today 1a–1f; log sheet with PRs; offline queue + sync; e2e: sign up → onboard → log a set → PR shows, and a set logged offline syncs; checked on the phone at the gym.

Specs this follows: `docs/architecture.md` (data model, rules, contracts: the source of truth for names and shapes), flows `docs/design/flows/00-auth-onboarding.md` (flow 3) and `01-today-log.md`, screens `docs/design/screens/0h`–`0k`, `1a`–`1f` (and `4b`, `4c`, see Q1), tokens and motion in `docs/design/DESIGN.md`, components in `docs/design/components.md`.

## In scope

### 1. UI foundation (first, so every screen is built on it)

- shadcn/ui set up for Tailwind 4 (`components.json`), its CSS variables mapped onto our tokens in `globals.css`, so library components come out in Trackr's colours, radii and type with no raw values (`pnpm check:tokens` stays green).
- Installed once: `motion`, `@base-ui-components/react` (Drawer, NumberField), `sonner`, `@number-flow/react`, `cmdk`, `@dnd-kit/*` (Dice UI sortable). Each import checked for real once (`node -e "import('pkg')"`).
- The M0 kit is replaced by the library versions listed in `components.md` (button, field, password field, banner/alert, skeleton), keeping the props the auth screens use so they do not change.
- **The app shell moves into `src/app/(app)/layout.tsx`** and stays mounted across tabs. The island's active pill slides between tabs with Motion `layoutId` (200 ms ease-out, instant with reduced motion); icon 24 px over a one-line label, even columns, spacing on tokens; the + button turns on. Desktop panel nav uses the same component vertically. Tab pages stop rendering their own shell.
- `/dev/kit` shows every component in both themes.
- A responsive overlay wrapper: the same content as a bottom sheet on the phone (Base UI Drawer) and a dialog on desktop (shadcn Dialog); popover variant for 1c on desktop.

### 2. Data (server)

- Tables (architecture.md, data model): `exercise`, `split_day`, `split_day_exercise`, `workout_day`, `lift_set`, with the composite `(id, user_id)` keys and FKs, checks (names 1..60 / 1..30, reps 1..100, weight 0..1 000 000 g), `timestamptz`, `date` for floating days. One migration.
- **Catalogue** `src/modules/exercises/catalog.ts`: about 150 built-in exercises `{ key, name, kind, perDumbbell, muscle }` across the six muscles, in code (works offline). The maker skims the list in the PR.
- **Pure logic, tested:** `src/modules/lifts/units.ts` (g ↔ kg/lb, display precision 0.25 kg / 0.5 lb, steps 2.5 kg / 5 lb), `src/modules/lifts/pr.ts` (reps and e1RM PRs, first log, bodyweight at 0 g), `src/modules/today/next-up.ts` (rotation, rest entries, trained-today lock), `src/modules/onboarding/templates.ts` (Full body, Upper/Lower, PPL, Bro split, Empty; with Rest entries; built from catalogue keys).
- **`GET /api/today?date=`** → `TodayBootstrap` (architecture.md) minus habits, streak and week count (M2): profile (units, tz), split days with their exercises, chosen / next-up day, exercises with last session's sets and bests, today's sets, banners.
- **`POST /api/sync`** with `set.upsert`, `set.delete`, `day.choose`, `exercise.adopt` (`habit.tick` arrives in M2): idempotent by client UUIDv7, ownership checked on every id, PR flags recomputed on the server for the exercise, response lists applied, rejected and the server's PR flags.
- **Server actions** through `guarded`: `saveOnboarding` (about, week, split template, finish), `createExercise` / `updateExercise` / `setExerciseArchived`, `createSplitDay` / `renameSplitDay` / `deleteSplitDay` / `reorderSplitDays`, `addDayExercise` / `removeDayExercise` / `reorderDayExercises`. Adding a catalogue exercise to a day adopts it (creates the user's row).
- Integration tests: user B cannot read or change user A's sets, days or exercises through any endpoint or action; a not-owned id answers like a missing one.

### 3. Offline (client)

- Serwist service worker for the app shell (Today works with no network after one visit). Check Serwist with Next 16.5's build first; if it needs webpack, build the service worker with `@serwist/build` as a separate step (decisions entry either way).
- `idb` store: the last `TodayBootstrap` per user, and a mutation queue. Every logging write goes into the queue first, shows at once, and is sent to `/api/sync` when online (on load, on `online`, after each write, with backoff). The server's PR answer replaces the client's preview.
- A client hook gives Today and the sheets one state: cached bootstrap + queued mutations applied on top. "N waiting to sync" and the per-set waiting icon read from the queue.
- Signing out clears the cache and the queue for that user.

### 4. Onboarding (0h–0k)

- `/onboarding/[step]`: 0h About you (experience, goal), 0i Your week (days a week, units, time zone), 0j Pick a split (suggested from days a week: 2–3 Full body, 4 Upper/Lower, 5–6 PPL; Start empty), 0k Your split (rename, reorder, add/remove days and their exercises). Saved after each step; Back on each; resumes at `profile.onboarding_step`; a signed-in, not-onboarded user is sent to their step from any app URL.
- Finishing lands on 1a with Day 1 and the 1f install hint (once, phone, not installed).

### 5. Today and the sheets (1a–1f)

- **1a Today**: date, day header ("Push · Day 1 of 6") with Change, Workout heading and count, one row per exercise in split order (last best set or "New", today's count and best, PR plate), exercises logged today outside the day appended; rest-day state with Train anyway; no split, no exercises, loading skeleton, offline and "N waiting to sync", error with retry; the email-verify banner from M0 stays. Habits keep M0's empty state until M2; no streak card until M2 (Q2).
- **1b Log sheet**: weight and reps steppers (Base UI NumberField; 2.5 kg / 5 lb steps; tap to type), unit label ("kg", "kg each", "reps + added kg"), date chip (today or earlier), Log set (each tap saves one set and keeps the sheet open, filled for the next), today's sets (a PR set turns red with the 120 ms pop; waiting-to-sync icon), edit a set, swipe or button to delete with Undo (Sonner), first log state, validation errors under the field. Enter logs, Esc closes on desktop.
- **1c Day switcher**: split days in order with exercise count and last trained date, next up and today marked; picking sends `day.choose`; Edit split link (4b).
- **1d Log an exercise**: Today · <day>, Recent (last 5 not in today's day), All A–Z; muscle chips; search (cmdk); catalogue merged with the user's exercises (a user row hides the catalogue row with the same name); no match → Create "name" (1e). Phone full-height sheet, search not focused; desktop dialog, search focused, arrows and Enter.
- **1e New / edit exercise**: name, weights / bodyweight, muscle (optional), per dumbbell; name taken error; Save opens 1b for a new one.
- **1f Install hint**: Android native prompt, iPhone Safari steps, other browser hint; never on desktop or when installed.

### 6. Tests

- Unit: units, PR, next-up, templates, catalogue (unique keys and names, six muscles), the client queue (replay, dedupe, PR override).
- Integration (real Postgres): sync idempotency and PR recompute after edit/delete; actions' validation and ownership; user B vs user A.
- e2e (Playwright + axe): sign up → onboard (PPL) → log a set on Today → log a heavier set at the same reps → PR shows; go offline → log a set → "waiting to sync" → back online → synced, survives a reload. Phone and desktop widths.

## Out of scope (later milestones)

Progress 2a–2c, streak and week count, habits and ticks (M2); Activity and Fitbit (M3); Settings beyond the split screens, export, delete account, 9a page (M4); the exercises list 4e (M2). AI splits, full sessions, rest timer (backlog).

## Questions (answered 2026-12-14: the maker took every recommendation in bold)

1. **Split editing after onboarding (4b Split, 4c Split day) is not in any milestone, yet 1c links to it.** Recommend: **build 4b and 4c in M1 from the same editor component as 0k**; otherwise a split cannot be changed once onboarding ends.
2. **Today's streak card and "3/4 this week"** come with M2's streak. Recommend: **leave them off 1a in M1** (no placeholder), and keep the M0 habits empty state.
3. **The ~150-exercise catalogue.** Recommend: **I draft it from common gym exercises** (names you would see on a machine or in a program), you skim it in the PR; additions later are one line each.
4. **Budget.** M1 is the biggest milestone (six packages). Recommend: **M1 by 2026-12-19**, leaving M2–M4 and launch for the 20th–27th; if M1 runs over, the first cut is M2's habits, not anything in M1.

## Build plan

Order: **wp1 ∥ wp2** → **wp3 ∥ wp4** → **wp5 ∥ wp6**. The orchestrator owns `package.json` merges, `drizzle/` generation checks and the docs; each package lists the only files it may change.

### Frozen contracts

- `src/modules/sync/schema.ts` (wp2): `MutationSchema` (Zod discriminated union on `type`: `set.upsert`, `set.delete`, `day.choose`, `exercise.adopt`), `SyncRequest`, `SyncResponse` = `{ applied: string[]; rejected: { id: string; error: string }[]; sets: { id: string; prKind: PrKind | null; firstLog: boolean }[] }`.
- `src/modules/today/types.ts` (wp2): `TodayBootstrap` = `{ date; profile: { units; timeZone }; splitDays: SplitDayDto[]; chosenDayId: string | null; nextUp: { dayId: string | null; isRest: boolean; trainAnyway: string | null }; trainedToday: boolean; exercises: ExerciseDto[]; todaySets: SetDto[]; banners: { verifyEmail: boolean } }`; `ExerciseDto` = `{ id; name; kind; perDumbbell; muscle; catalogKey; lastSession: { date; sets: SetDto[] } | null; bestByReps: Record<number, number>; bestE1rmG: number | null }`; `SetDto` = `{ id; exerciseId; date; weightG; reps; prKind; firstLog; loggedAt }`; `SplitDayDto` = `{ id; name; isRest; position; exerciseIds: string[]; lastTrained: string | null }`.
- `src/modules/exercises/catalog.ts` (wp2): `CATALOG: CatalogExercise[]`, `CatalogExercise = { key; name; kind: 'weights' | 'bodyweight'; perDumbbell: boolean; muscle: Muscle }`, `Muscle = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core'`.
- Pure functions (wp2): `computePrs(sets)` in `lifts/pr.ts`; `nextUp(input)` in `today/next-up.ts`; `gToDisplay`, `displayToG`, `stepG` in `lifts/units.ts`; `TEMPLATES` in `onboarding/templates.ts`.
- Server actions (wp3): names and inputs exactly as architecture.md "Server actions", in `src/modules/onboarding/actions.ts`, `src/modules/exercises/actions.ts`, `src/modules/split/actions.ts`.
- Client store (wp4): `useToday(date)` → `{ data: TodayBootstrap | null; status: 'loading' | 'ready' | 'offline' | 'error'; pending: number; pendingIds: Set<string>; logSet(input); deleteSet(id); undoDelete(id); chooseDay(dayId); retry() }` in `src/modules/offline/use-today.ts`; `newId()` (UUIDv7) in `src/lib/id.ts`.
- UI kit (wp1): `src/components/ui/*` per components.md; `ResponsiveSheet` (`{ open, onOpenChange, title, variant?: 'sheet' | 'full' | 'popover', children }`) in `src/components/ui/responsive-sheet.tsx`; `AppShell` in `(app)/layout.tsx` taking no `active` prop (reads the path).

### wp1: UI foundation and the shell
Model: opus · Depends on: none · Worktree
Files: `components.json`, `package.json` (UI deps only), `src/app/globals.css`, `src/components/**`, `src/app/(app)/layout.tsx`, the four tab pages' shell usage (`src/app/(app)/{today,progress,activity,settings}/page.tsx` only to drop their own `AppShell`), `src/app/dev/kit/**`, `src/modules/auth/components/**` only if a kit prop changes.
Do: spec §1. Done when: kit page renders every component in both themes at 390 and 1280 px; tabs keep one mounted island, the pill slides, reduced motion snaps; auth screens look unchanged or better; typecheck, lint, tokens, unit and e2e pass.
Out of scope: any M1 screen.

### wp2: data, logic, today and sync
Model: opus · Depends on: none · Worktree (test db `trackr_wp2_test`)
Files: `src/server/db/schema/**`, `drizzle/**`, `src/modules/{lifts,today,sync,exercises,onboarding}/` (logic, schema, types, catalog, templates only; no components), `src/server/data/**`, `src/app/api/{today,sync}/**`, tests beside them.
Do: spec §2 except server actions. Done when: migration applies on an empty and an M0 database; unit tests for units, PR, next-up, templates, catalogue; integration tests for sync idempotency, PR recompute, ownership (B vs A, not-owned = missing).
Out of scope: actions, UI, client code.

### wp3: server actions
Model: sonnet · Depends on: wp2 · Worktree (test db `trackr_wp3_test`)
Files: `src/modules/{onboarding,exercises,split}/actions.ts` and their tests, `src/server/data/**` additions only in new files.
Do: spec §2 server actions; onboarding saves step by step and applies the chosen template; adding a catalogue exercise adopts it. Done when: every action validated, ownership-checked and integration-tested, including B vs A.

### wp4: offline client
Model: opus · Depends on: wp2 · Worktree
Files: `package.json` (serwist, idb, uuidv7 only), `next.config.ts`, `src/app/sw.ts` (or the Serwist build step), `src/modules/offline/**`, `src/lib/id.ts`, `public/` (manifest icons untouched).
Do: spec §3. Done when: unit tests for the queue (order, replay, dedupe, server PR override, sign-out clears); the service worker serves the shell offline in a production build (checked with Playwright offline mode).

### wp5: onboarding and split editing
Model: sonnet · Depends on: wp1, wp3 · Worktree
Files: `src/app/(app)/onboarding/**`, `src/app/(app)/settings/split/**`, `src/modules/onboarding/components/**`, `src/modules/split/components/**`, the proxy/route guard only for the "not onboarded → your step" redirect.
Do: spec §4 and 4b/4c (Q1), screens 0h–0k, 4b, 4c. Done when: every state in the prototypes exists at phone and desktop in both themes; resume works; e2e sign up → onboarding → Today.

### wp6: Today and the sheets
Model: opus · Depends on: wp1, wp3, wp4 · Worktree
Files: `src/app/(app)/today/**`, `src/modules/today/components/**` (and the M0 today files), `src/modules/lifts/components/**`, `src/modules/exercises/components/**`, `tests/e2e/m1-*.spec.ts`.
Do: spec §5, screens 1a–1f, using `useToday`. Done when: every prototype state exists at phone and desktop in both themes; e2e log → PR and offline → sync pass with axe clean.

After the packages: reviewer, then the orchestrator checks every screen in a browser next to its prototype (phone and desktop, both themes), then docs, then stop point 2.
