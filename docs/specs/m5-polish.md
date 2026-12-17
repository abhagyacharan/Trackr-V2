# Spec: M5 polish (haptics, motion fixes, exercise subgroups, day-1 PRs)

> **Status:** approved 2026-12-17 (the maker asked for it before Launch and chose every option below); building on `feat/m5-polish`.

## Goal

Trackr feels better in the hand before Launch: important taps answer with a haptic (with a toggle), the log sheet slides up instead of appearing, data fades in over its skeleton instead of jumping in, finding an exercise in a long muscle list takes one more tap instead of a long scroll, and the first day of an exercise can show a PR.

Exit criteria: haptics on the listed touchpoints with a toggle in 4a; the 1b log sheet opens with its slide every time; every skeleton screen fades its data in; subgroup chips in 1d (log and 4c pickers) and an optional subgroup in 1e; day-1 best set is a PR, stored flags backfilled; e2e for subgroup picking and the day-1 PR; checked on the maker's S24 Ultra.

## Decided (2026-12-17, the maker)

1. **Day 1:** the best set of an exercise's first day is a PR (by estimated 1RM; warm-ups are not). From day 2, PRs work as now.
2. **Haptics:** Android through `navigator.vibrate` with patterns; iPhone through the hidden-switch technique (one kind of tap, progressive enhancement, may not work on iOS 26.5+). Toggle in 4a, on by default. The maker's phone is a Samsung Galaxy S24 Ultra, so Android is what gets tuned and checked.
3. **Milestone:** a new M5 before Launch.
4. **Your own exercises:** 1e gets an optional subgroup; without one they show under Other.

Decided by the orchestrator:

- The haptics setting is per device (`localStorage`, key `trackr:haptics`), not in the profile: it describes the phone, works offline and needs no server round trip.
- Patterns (Android, ms): `tick` 8 (steppers, chips, toggles), `select` 12 (a choice made: pick an exercise, a habit tick), `success` [12, 60, 18] (a set saved), `pr` [18, 50, 18, 50, 30] (a PR lands), `warning` 30 (a destructive confirm: delete a set, a day, disconnect, delete account). iPhone plays one tap for each.
- Haptics fire only on the user's own action, never on load, sync or a toast.
- The skeleton fade (base 200 ms, ease-out, opacity only) runs only when a skeleton was actually on screen; an instant render (cached tab, data already there) does not fade. Reduced motion: no fade.
- Subgroups live in the catalogue (code) and in a nullable `exercise.subgroup` column (own exercises; adopted ones copy the catalogue's).

## Subgroups (the catalogue, 149 exercises: farmer's walk, missed here, went to Core · Stability)

| Muscle | Subgroups (key: label) |
| --- | --- |
| chest | `upper`: Upper · `middle`: Middle · `lower`: Lower |
| back | `lats`: Lats · `mid_back`: Mid back · `traps`: Traps · `lower_back`: Lower back |
| shoulders | `presses`: Presses · `front_delt`: Front delt · `side_delt`: Side delt · `rear_delt`: Rear delt |
| arms | `biceps`: Biceps · `triceps`: Triceps · `forearms`: Forearms |
| legs | `quads`: Quads · `hamstrings`: Hamstrings · `glutes`: Glutes & hips · `single_leg`: Single-leg · `calves`: Calves |
| core | `abs`: Abs · `obliques`: Obliques · `stability`: Stability |

`null` shows as **Other**, last. Assignment:

- **chest** upper: incline bench press, incline dumbbell press, incline dumbbell fly, low-to-high cable fly, incline machine press, smith machine incline press, decline push-up · lower: decline bench press, decline dumbbell press, high-to-low cable fly, chest dip, incline push-up · middle: the rest · Other: dumbbell pullover.
- **back** lats: pull-up, chin-up, neutral-grip pull-up, wide-grip pull-up, lat pulldown, close-grip lat pulldown, single-arm lat pulldown, straight-arm pulldown · mid_back: inverted row and every row (barbell, Pendlay, dumbbell, chest-supported dumbbell, seated cable, single-arm cable, T-bar, machine, Meadows, seal) · traps: barbell shrug, dumbbell shrug · lower_back: back extension · Other: deadlift, sumo deadlift, rack pull, muscle-up.
- **shoulders** presses: overhead press, push press, dumbbell shoulder press, Arnold press, machine shoulder press, smith machine shoulder press, landmine press, pike push-up, handstand push-up · front_delt: the three front raises · side_delt: lateral raise, cable lateral raise, machine lateral raise, upright row · rear_delt: rear delt fly, cable rear delt fly, reverse pec deck, face pull.
- **arms** forearms: hammer curl, rope hammer curl, Zottman curl, reverse curl, wrist curl · biceps: the other curls · triceps: pushdowns, extensions, skull crusher, close-grip bench press, JM press, kickback, triceps dip, bench dip, diamond push-up.
- **legs** quads: back, front, box, goblet, hack, belt, smith machine and bodyweight squat, pistol squat, leg press, leg extension · hamstrings: Romanian deadlift, dumbbell Romanian deadlift, stiff-leg deadlift, good morning, lying and seated leg curl, Nordic curl · glutes: hip thrust, glute bridge, cable glute kickback, hip abduction, hip adduction · single_leg: Bulgarian split squat, the three lunges, dumbbell step-up, Cossack squat · calves: the three calf raises · Other: trap bar deadlift.
- **core** abs: crunch, sit-up, decline sit-up, V-up, cable crunch, machine crunch, hanging leg raise, hanging knee raise, lying leg raise, dragon flag · obliques: side plank, Russian twist, Pallof press, cable woodchop · stability: plank, hollow hold, ab wheel rollout, dead bug, mountain climber.

## In scope

### 1. Data (wp1)

- Catalogue: `Subgroup` type, `SUBGROUPS`, `SUBGROUP_LABEL`, `subgroup` on every catalogue entry as above (a test pins the six Other entries and that each subgroup belongs to its muscle).
- Migration: `exercise.subgroup text null` with a check of the allowed keys. Zod: a subgroup must belong to the exercise's muscle (no muscle → no subgroup). `exercise.adopt` copies the catalogue's subgroup. `createExercise`/`updateExercise` take `subgroup?: Subgroup | null`. Every exercise DTO the pickers read carries `subgroup` (Today bootstrap, exercise list, split editor). Export picks it up (schema-driven).
- PRs: `computePrs` marks the first day's best set (highest e1RM, ties to the earliest; over 12 reps by weight then reps; bodyweight at 0 g by reps) with `prKind` `e1rm` (or `reps` at 0 g); every first-day set keeps `firstLog: true`. Server and client preview use the same function. A one-off, idempotent backfill recomputes stored flags for every exercise that has sets (runs once at start-up under an advisory lock, records that it ran).

### 2. Haptics (wp2)

- `src/lib/haptics.ts` and a hook; the 4a Training group gets a **Haptics** row with a switch ("Taps and buzzes on important actions"; hidden when the device can do neither). Wire the touchpoints listed in wp2.

### 3. Pickers (wp3)

- 1d (log) and the 4c add-exercise sheet: with a muscle chip chosen, a second row of subgroup chips (All · each subgroup that has entries · Other); All lists the muscle under subgroup headings. Search ignores the subgroup row. 1e: an optional subgroup choice after the muscle. 4e may show the subgroup in the row's sub line.

### 4. Motion (wp4)

- 1b and 1e sheets mount closed and then open, so the slide runs every time (today they remount already open: `key={`log-${opens}`}` in today-view.tsx).
- One `FadeIn` (or equivalent) used by every screen that has a skeleton: route `loading.tsx` screens and the client skeletons (Today, Progress, 2b, Activity).

## Frozen contracts

```ts
// src/modules/exercises/catalog.ts
export type Subgroup =
  | 'upper' | 'middle' | 'lower'
  | 'lats' | 'mid_back' | 'traps' | 'lower_back'
  | 'presses' | 'front_delt' | 'side_delt' | 'rear_delt'
  | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'single_leg' | 'calves'
  | 'abs' | 'obliques' | 'stability';
export const SUBGROUPS: Record<Muscle, readonly Subgroup[]>; // in the table's order
export const SUBGROUP_LABEL: Record<Subgroup, string>;
export function subgroupFits(muscle: Muscle | null, subgroup: Subgroup | null): boolean;
// CatalogExercise gains: subgroup: Subgroup | null

// Exercise DTOs used by pickers and lists gain: subgroup: Subgroup | null
// PickEntry / list entries gain: subgroup: Subgroup | null
// filterEntries(entries, { muscle, subgroup, query }) where subgroup: Subgroup | 'other' | null (null = All)

// src/lib/haptics.ts (client only)
export type HapticKind = 'tick' | 'select' | 'success' | 'pr' | 'warning';
export function haptic(kind: HapticKind): void; // no-op when off or unsupported
export function hapticsSupported(): boolean;
export function useHapticsEnabled(): [enabled: boolean, setEnabled: (on: boolean) => void];
// localStorage 'trackr:haptics' = 'off' | absent (on)
```

## Out of scope

Custom haptic patterns per user; subgroups as a filter on 2a Progress; renaming or splitting muscles; a native app.

## Build plan

Order: wp1, wp2 and wp4 at once (no shared files); I update the prototypes 1d, 1e, 4c and 4a meanwhile; wp3 after wp1 is merged. Then the e2e, review, browser check, docs.

### wp1: subgroups data and day-1 PRs

Model: opus (migration, backfill, PR rule)
Depends on: none
Files: `src/modules/exercises/catalog.ts` (+ test), `src/server/db/schema/lifts.ts`, `drizzle/` (generated), `src/modules/lifts/pr.ts` (+ test), the server data and action files that build or change exercises and their DTOs (`src/server/data/{exercises,today,split,sync}.ts`, `src/modules/exercises/actions.ts`, `src/modules/exercises/schema.ts`), a backfill module under `src/server/` and its call in `src/instrumentation.ts`, the shared DTO types, and tests.
Done when: catalogue test, migration applies, adopt copies the subgroup, actions validate muscle/subgroup pairs, DTOs carry it, PR tests for day 1 (warm-ups, ties, >12 reps, bodyweight, a later heavier set on day 1 moves the badge, day 2 unchanged), backfill test (idempotent, once); checks pass.
Out of scope: UI.

### wp2: haptics

Model: sonnet
Depends on: none
Files: `src/lib/haptics.ts` (+ test), `src/modules/settings/components/training-section.tsx` (+ test), and haptic calls (+ tests) in: `src/modules/lifts/components/{dial,log-sheet,set-chip}.tsx`, `src/modules/habits/components/habit-tile.tsx`, `src/modules/today/components/day-switcher.tsx`, `src/modules/split/components/day-dialogs.tsx`, `src/modules/settings/google/disconnect-sheet.tsx`, `src/modules/settings/components/delete-account-sheet.tsx`, `docs/design/components.md`. The pick in the add-exercise sheets is wp3's.
Touchpoints: weight and reps +/− `tick`; unit/days stepper and segmented toggles `tick`; choosing a habit tick or a split day chip `select`; set saved `success`; PR shown `pr` (instead of `success`); confirming a delete, disconnect or account delete `warning`.
Out of scope: `today-view.tsx`, the pickers, `loading.tsx` and page files.

### wp3: subgroup pickers and 1e

Model: sonnet
Depends on: wp1
Files: `src/modules/exercises/components/{add-exercise-sheet,exercise-list,exercise-form-sheet,exercise-list-page}.tsx|ts` (+ tests), `src/modules/split/components/add-exercise-sheet.tsx` (+ test), haptic `select` on picking (with wp2's `haptic`), the kit entries.
Done when: the prototypes' states (chips, headings, Other, search, empty), keyboard and screen-reader names; tests; checks pass.

### wp4: sheet slide and skeleton fade

Model: sonnet
Depends on: none
Files: `src/modules/today/today-view.tsx`, `src/modules/today/today-skeleton.tsx`, `src/components/ui/fade-in.tsx` (new), every `loading.tsx` under `src/app/` and the `page.tsx` beside each (only to wrap the content), `src/modules/progress/components/{progress-view,progress-skeleton,lift-view}.tsx`, `src/modules/activity/components/{activity-view,activity-skeleton}.tsx`, `docs/design/components.md` is wp2's (tell me the row to add), tests. Not `src/app/(app)/(tabs)/settings/page.tsx` content beyond the wrapper.
Done when: 1b and 1e slide up every time they open (test that the sheet first renders closed); data fades in only after a skeleton showed; no fade on an instant render or with reduced motion; checks pass.
Out of scope: haptics, pickers, settings components.
