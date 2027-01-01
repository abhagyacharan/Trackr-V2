# Spec: M7 insights (your lifts next to your sleep, heart and activity)

> **Status:** built 2026-12-18 on `feat/m7-insights` (wp1–wp4, review fixed). M7 comes before Launch (the maker, 2026-12-18). Questions answered and screens approved 2026-12-18 (1a Ready card, 1g Ready sheet, 2a stalled mark, 2b stalled and sleep notes; review page `docs/design/m7-review.html`). Left: the phone checks (#39, #40).

## Goal

Google's own app already shows steps, sleep and heart rate. Only Trackr also knows your lifts, so M7 joins the two and answers the brief's question in plain words: **am I getting stronger, and why (not)?** Each insight is a short sentence built from your own numbers, with the numbers behind it one tap away. No score from a black box, no advice dressed as medicine.

Exit criteria (proposed for CLAUDE.md, M7): a "ready to train" card on Today from last night's sleep, HRV and resting heart rate against your own normal; a "why it stalled" note on a lift that has gone 3 weeks without a PR; "sleep and this lift" on the lift page once there is enough data; every insight says when there is not enough data yet; works without Fitbit where it can; unit tests on made-up histories; e2e with the faked Health API; checked on the phone.

Follows: brief (the one job: stronger, and why), backlog 2026-12-13 (readiness card, recovery vs lifting insights), spec `m6-sleep-heart.md` (the data), `m2-progress-habits.md` (2a, 2b, e1RM per day).

## What we have to work with (no new data)

- `lift_set`: every logged set with date, weight, reps and `e1rm_g` (Epley, sets of 12 reps or fewer). `dayBests()` in `src/modules/progress/lift-stats.ts` gives each exercise's best e1RM per day.
- `workout_day`: which split day was trained on which date (sessions per week).
- `health_day`: per date, minutes asleep, stages, bed and wake times; resting heart rate; HRV. A night belongs to the date it ends, so `health_day[D].sleep_min` is the night before training on D.
- `activity_day`: steps, active minutes, calories, distance.
- `profile.time_zone` for "today", `profile.units` for kg or lb.

Insights are computed when read, from these tables: **no migration, no new table, nothing new on the VM** (no env var, no scope, no outside service). Fitbit data still never leaves the server and Google (CLAUDE.md), so no AI model writes the sentences: they are templates filled from plain calculations, which also keeps them testable.

## In scope (proposed)

### 1. Ready to train (Today, 1a)

A card on Today under Next up, only for someone with sleep or heart data:

- Also the sixth tile of 3a since 2027-01-02 (`ready-tile.tsx`): the same answer in `GET /api/activity` (`ready`), a shorter word ("Below normal"), the first two reasons, the same sheet.
- Compares **last night's sleep**, **today's HRV** and **today's resting heart rate** with **your normal**: the median of the previous 30 days (today excluded), needing at least 14 of them (Q2).
- Each of the three is _above_, _normal_ or _below_ your normal by a fixed band (sleep ±45 min, HRV ±10 %, resting HR ±3 bpm; resting HR higher is the worse side). Together they make one word: **Well rested**, **Normal** or **Below your normal** (Q3), with one line of reasons: "Slept 5 h 40 (your normal 7 h 10) · HRV 31 ms (normal 42)".
- Tap opens the three values, your normal for each, and a 14-day strip.
- Not enough history: "Ready to train starts after 14 nights (9 so far)". Today's values not synced yet: "Waiting for last night's sleep". No Fitbit: no card (Q6).

### 2. Why it stalled (lift page 2b, and a dot on its 2a row)

- A lift **has stalled** when it has at least 4 training days in the last 21 days and no PR of any kind in them (e1RM, reps or both, whatever the lift's metric, so the note never contradicts a PR badge in the history; decided 2026-12-18) (Q4).
- Then 2b shows "No PR in 3 weeks" and what changed between those 21 days and the 21 before, keeping only real differences:
  - training: sessions of this lift per week (±0.5), average reps of the top set (±2);
  - with Fitbit: average sleep (±20 min), resting heart rate (±3 bpm), HRV (±10 %), steps (±15 %).
- When nothing moved: "Nothing in your sleep or training changed much. A change of rep range or a lighter week often helps." (Q5: the one line of advice allowed.)
- 2a's row for a stalled lift gets a small "stalled" mark (not colour alone).

### 3. Sleep and this lift (lift page 2b)

- For one exercise, each training day's best e1RM is compared with **its own trend** (the median of the previous 5 training days of that lift), so normal progress does not count as "good sleep".
- Days are split by the night before: **longer half vs shorter half** of your own nights (your median, not a fixed 7 h).
- Shown when each half has at least 6 training days: "After your longer nights (7 h 30+) your top sets were 4 % above trend; after shorter ones, 1 % below." With "no clear difference" when the gap is under 2 %, said plainly.
- Below the threshold: "Needs 12 training days with sleep data (5 so far)".

### 4. Screens (to draw first: `/screens`)

- **1a Today:** the Ready card in its states: well rested, normal, below, not enough history, waiting for last night, offline (cached), loading. Nothing for someone without Fitbit.
- **1a detail:** a sheet (phone) / side panel (desktop) with the three values, your normal, and the 14-day strip.
- **2b Lift:** the stalled note and "Sleep and this lift", each with its not-enough-data state; with and without Fitbit.
- **2a Progress:** the stalled mark on a row.

### 5. Wording rules

- Say what was seen, never why it happened: "after shorter nights", never "because you slept badly".
- No medical words (no "recovery score", "strain", "overtraining"). The only advice is the one stalled line in §2.
- Every number has its unit and your normal next to it; every insight says how many days it is based on.

## Out of scope (backlog)

- Weekly summary ("this week: 3 sessions, 2 PRs, sleep −25 min").
- Recovery per muscle group (resting heart rate after heavy days).
- Steps or active minutes vs leg days.
- Notifications or a morning push.
- Any AI-written text.

## Decided (the maker, 2026-12-18: every recommended answer)

The first answer of each is the decision.

1. **Which insights in M7?** Recommended: the three above (Ready, Stalled, Sleep and this lift); weekly summary and recovery per muscle stay in the backlog. Else: add the weekly summary (about one more day).
2. **"Your normal" for Ready:** recommended the median of the previous 30 days, at least 14 nights. Else: 14-day median, at least 7 (sooner, jumpier).
3. **Ready as one word or no word?** Recommended one word (Well rested / Normal / Below your normal) plus the reasons line. Else: only the three values against your normal, no summary word. No number score either way.
4. **When is a lift stalled?** Recommended: 4+ training days of it in 21 days and no PR. Else: 3 weeks with any number of days.
5. **The one line of advice on a stall:** recommended keep it ("A change of rep range or a lighter week often helps"). Else: say only what changed, no advice at all.
6. **Without Fitbit:** recommended no Ready card; the stalled note still shows its training reasons and says "Connect Fitbit to see sleep and heart next to this". Else: a Ready card that asks to connect.
7. **Offline:** recommended Ready and the 2b insights come with the cached Today / lift data and say "as of <time>" offline. Else: online only.

## Rules that change

None: no new scope, table, env var or outside service. Insights are read-only views of the user's own rows and take `userId` like every data function.

## Frozen contracts

Pure logic lives in `src/modules/insights/` (no I/O, no dates from the clock: `today` is passed in). Server data functions add the results to the DTOs that the screens already load, so the offline cache carries them for free.

```ts
// src/modules/insights/types.ts
export type Side = 'better' | 'normal' | 'worse';
export type ReadyKey = 'sleep' | 'hrv' | 'rhr';
export type ReadyMetric = {
  key: ReadyKey;
  today: number | null;          // sleep: minutes asleep last night; hrv: ms; rhr: bpm
  normal: number | null;         // median of the previous 30 days (today excluded); null under 14 values
  band: [number, number] | null; // normal ± band (sleep 45 min, hrv 10 %, rhr 3 bpm)
  side: Side | null;             // null when today or normal is missing; rhr higher = worse
  strip: { date: string; value: number | null }[]; // the 14 days ending today, oldest first
};
export type ReadyDto =
  | { state: 'history'; nights: number; need: 14 }   // fewer than 14 nights with any value in the previous 30
  | { state: 'waiting'; keys?: ReadyKey[] }          // no granted metric for today yet; keys: what it waits for (added 2026-12-18)
  | { state: 'ready'; word: 'well' | 'normal' | 'below'; metrics: ReadyMetric[]; basedOn: number };
// metrics: one per granted metric (sleep grant: sleep; heart grant: hrv, rhr), so 1 to 3 (2026-12-18).
// word: worse > better → 'below'; better > 0 and worse = 0 → 'well'; else 'normal'.

export type StallKey = 'sleep' | 'sessions' | 'reps' | 'rhr' | 'hrv' | 'steps';
export type StallRow = { key: StallKey; before: number; now: number }; // per-week for sessions; averages otherwise
export type StallDto = {
  lastPr: { date: string; value: number } | null;
  window: { from: string; to: string };   // the last 21 days, today included
  prev: { from: string; to: string };     // the 21 days before
  changed: StallRow[];                     // only rows past their threshold (sessions ±0.5/wk, reps ±2, sleep ±20 min, rhr ±3, hrv ±10 %, steps ±15 %)
  same: StallKey[];                        // checked and within threshold
  fitbit: boolean;                         // false: sleep, rhr, hrv, steps were not checked
  basedOn: { days: number; liftDays: number; nights: number };
};
export type SleepLiftDto =
  | { state: 'need'; have: number; need: 12 }
  | { state: 'shown'; splitMin: number; longer: { pct: number; days: number }; shorter: { pct: number; days: number }; clear: boolean; basedOn: number };
// pct: mean of (day best e1RM / median of the lift's previous 5 training days − 1) × 100, one decimal; clear when |longer − shorter| ≥ 2.
export type LiftInsightsDto = { stall: StallDto | null; sleep: SleepLiftDto | null };

// src/modules/insights/ready.ts
export function computeReady(days: HealthPoint[], today: string, grants?: HealthGrants): ReadyDto; // grants default to both
// src/modules/insights/stall.ts
export function computeStall(input: { today: string; metric: Metric; sets: StatSet[]; health: HealthPoint[] | null; steps: { date: string; steps: number | null }[] | null }): StallDto | null;
// src/modules/insights/sleep-lift.ts
export function computeSleepLift(input: { sets: StatSet[]; health: HealthPoint[] }): SleepLiftDto | null; // null for a reps-only lift
// HealthPoint = { date: string; sleepMin: number | null; hrvMs: number | null; restingHr: number | null }
```

A lift **is stalled** (`computeStall` returns non-null) when it has at least 4 training days in the window, no PR of any kind in the window (`e1rm`, `reps` or `both`, for every lift; decided 2026-12-18), and at least one training day before the window. `lastPr` is the latest day with a PR of any kind, valued by the lift's metric.

DTO additions (fields are added, never renamed):

- `TodayBootstrap.ready: ReadyDto | null`: null when neither sleep nor heart is granted (no card).
- `LiftDto.insights: LiftInsightsDto`: `sleep` is null without the sleep grant or for a reps-only lift; computed from all of the lift's sets whatever the range.
- `LiftSummaryDto.stalledSince: string | null`: the last PR date of a stalled lift (2a: "no PR since 16 Nov").
- Offline: old cached copies normalise to `ready: null`, `insights: { stall: null, sleep: null }`, `stalledSince: null`. `useToday` and `useLift` expose `fetchedAt: string | null` for "as of 07:40" when offline.

## Build plan

Order: wp1 alone and committed; then wp2, wp3 and wp4 in parallel worktrees. The orchestrator writes the e2e (`tests/e2e/m7-insights.spec.ts`), `docs/design/components.md` rows, the kit page entries and the docs.

### wp1: insights logic
Model: opus
Depends on: none
Files: `src/modules/insights/**` (types.ts, ready.ts, stall.ts, sleep-lift.ts, median helper, their `*.test.ts`)
Contracts: provides everything in "Frozen contracts" above.
Do: §1–§3 as pure functions; medians, bands, thresholds, splits exactly as above.
Done when: unit tests on made-up histories cover every state (history / waiting / well / normal / below; missing HRV; stalled vs not, new lift, reps lift, nothing changed, no Fitbit; sleep-lift need / shown / no clear difference / reps lift null), time-zone free, typecheck and lint clean.
Out of scope: database, routes, UI.

### wp2: data and offline
Model: sonnet
Depends on: wp1
Files: `src/server/data/today.ts`, `src/server/data/progress.ts`, `src/modules/today/types.ts`, `src/modules/progress/types.ts`, `src/modules/offline/{store.ts,progress-read.ts,engine.ts,use-today.ts,use-progress.ts}` and their tests, `src/server/data/*.integration.test.ts` for these.
Contracts: the DTO additions and `fetchedAt` above.
Do: read `health_day` (31 days for Ready, 42 + all lift days for 2b), `activity_day.steps` (42 days) and the grants; call wp1; normalise old caches.
Done when: integration tests prove the values on seeded data, that user B never sees user A's health or lift data through any of the three, and that a user without grants gets `ready: null` and `sleep: null`; offline unit tests for normalising.
Out of scope: UI.

### wp3: Today Ready card and 1g sheet
Model: opus
Depends on: wp1 (types only)
Files: `src/modules/today/components/ready-*.tsx` (new), `src/modules/today/today-view.tsx` (placement only), their tests.
Contracts: reads `TodayBootstrap.ready` and `fetchedAt`.
Do: screens 1a (`ready-*` states) and 1g; phone under the streak card, desktop under Next up; sheet on phone (Base UI Drawer like 1b), side panel on desktop; 14-day strip as our own SVG; state shown by word and the 3-step mark, never colour alone.
Done when: component tests for every state; tokens only (`pnpm check:tokens`); keyboard and screen reader labels.
Out of scope: data functions, 2a/2b.

### wp4: lift notes (2b) and the stalled mark (2a)
Model: sonnet
Depends on: wp1 (types only)
Files: `src/modules/progress/components/{lift-view.tsx,lift-row.tsx}`, new `src/modules/progress/components/{stall-note.tsx,sleep-lift.tsx}`, their tests.
Contracts: reads `LiftDto.insights`, `LiftSummaryDto.stalledSince`, `fetchedAt`.
Do: screen 2b states (stalled, stalled-same, stalled-nofit, sleep shown / flat / need, offline) between the chart and Best by reps; 2a stalled chip.
Done when: component tests for every state; tokens only; wording as spec §5.
Out of scope: data functions, Today.
