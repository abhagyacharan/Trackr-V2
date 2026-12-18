# Spec: M6 sleep and heart (Fitbit through the Google Health API)

> **Status:** draft 2026-12-18. M6 comes before Launch (the maker, 2026-12-18). Questions answered 2026-12-18. Screens approved 2026-12-18 (3a, 4f, 4g, 4h, 4i). Built 2026-12-18 on `feat/m6-sleep-heart` (wp1–wp4, review fixed); the phone check with the Fitbit Air is left.

## Goal

Next to steps and active minutes, Trackr shows how you slept and how your heart is doing: sleep last night, resting heart rate and heart rate variability (HRV), each with its 7-day average and a 7 / 30-day chart, so a lifter can see a bad night or a raised resting heart rate beside their gym days. The readiness and recovery insights ("slept badly, go lighter") stay in the backlog.

Exit criteria (proposed for CLAUDE.md, M6): two more Health API scopes asked for and handled when someone unticks them; sleep, resting heart rate and HRV synced with activity; 3a shows them; 4f says what is read; 4g, export (4h) and delete (4i) cover the new data; privacy page updated; e2e with the faked Health API; checked on the phone with the maker's Fitbit Air.

Follows: spec `m3-activity.md` (connection, sync, tick, 3a, 4f, 4g), decisions 2026-12-13 (activity only in MVP, polling), 2026-12-14 (spike), 2026-12-17 (M3), backlog 2026-12-13 (sleep, HR, HRV).

## What Google offers (docs read 2026-12-18)

Sources: developers.google.com/health (`/scopes`, `/data-types`, `/data-types/sleep`, the `dataPoints` reference, `/setup`). Some field names come from pages that were cut short and must be confirmed against a real response on the maker's account (like the M0 spike).

- **Scopes** (all Health API scopes are Restricted, as the activity one already is: no new kind of review, only more to justify when Trackr goes public):
  - `googlehealth.sleep.readonly`: sleep.
  - `googlehealth.health_metrics_and_measurements.readonly`: heart rate, resting heart rate, HRV (and other body measurements: Trackr reads only these three).
- **Sleep** (`dataTypes/sleep`): one data point per session. `sleep.interval` (start, end, UTC offsets), `stages[]` of `LIGHT | DEEP | REM | AWAKE`, `metadata.mainSleep`, and `summary` with int64 strings: `minutesInSleepPeriod`, `minutesAsleep`, `minutesAwake`, `minutesToFallAsleep`, `stagesSummary[] {type, minutes, count}`. No sleep score. No rollup: read with `reconcile` (not `list`, which returns overlapping records), page size at most 25, filtered on `sleep.interval.civil_end_time` (filtering on the start is a 400). A night belongs to the **local date it ends** (Google's own rule).
- **Resting heart rate** (`dataTypes/daily-resting-heart-rate`): one point per day, `dailyRestingHeartRate.date`, `.beatsPerMinute`. Read with `list`.
- **HRV** (`dataTypes/daily-heart-rate-variability`): one point per day, `dailyHeartRateVariability.date`, `.averageHeartRateVariabilityMilliseconds` (also deep-sleep RMSSD, not used). Read with `list`.
- **Heart rate samples** (`dataTypes/heart-rate`): per-sample, 14-day range limit. **Not used**: a day's resting value says what a lifter needs; intraday curves are many rows for little.
- **Consent:** several scopes go in one space-separated `scope`; the token lists only what the person ticked. Google's guidance: work with what was granted, never fail on a withheld scope, offer a way to grant it later (re-consent with `prompt=consent`).

## In scope (proposed)

### 1. Consent and the connection

- Connect asks for three scopes: activity (required, as now), sleep and health metrics (optional).
- The callback still requires the activity scope (else `?error=scope`). Sleep and health metrics are stored as granted or not (`google_connection.scopes` already keeps the granted list).
- A connection made before M6 has only activity: 3a and 4f show "Add sleep and heart rate" (a `btn-act` that re-runs connect with `prompt=consent`; the same Google account keeps its data, rule 2 of M3 unchanged).
- Someone who unticks sleep or heart: those sections show "Not allowed · Allow" instead of data, never an error.

### 2. Data

- Migration `0005_m6_sleep_heart`: `health_day` (PK `(user_id, date)`, FK to `user` cascade, `synced_at`), all nullable:
  - `sleep_min` (minutes asleep, main sleep), `in_bed_min` (minutes in the sleep period), `deep_min`, `light_min`, `rem_min`, `awake_min`, `sleep_start` / `sleep_end` (timestamptz, the main session);
  - `resting_hr` (bpm, integer), `hrv_ms` (integer, rounded).
  - A separate table from `activity_day` so the scopes stay apart: disconnecting or withdrawing a scope deletes exactly its columns' data.
- Pure parsers in `src/modules/activity/health.ts` (beside `rollup.ts`): sleep sessions → per wake date (main sleep only; Q3), daily resting HR and HRV → per date. Missing day = null, never 0.

### 3. Sync

- `syncUser` reads the new types in the same windows as activity (first sync 30 days), only for the scopes granted. A 403 on one type (scope withdrawn at Google) marks that scope not granted and keeps the rest.
- Rate and claim rules, backoff, `last_error` and the 5-min manual limit stay as M3.

### 4. Screens (to draw first: `/screens`)

- **3a Activity:** a "Sleep and heart" section under the activity tiles: three tiles (Sleep last night `7 h 12 m` with deep / REM line; Resting heart rate `58 bpm`; HRV `42 ms`), each with its 7-day average; the chart's metric switch gains Sleep, Resting HR, HRV; the day card gains the night and both heart values. States: not granted (Allow), no data yet (the Fitbit has not recorded a night), filled, and the existing expired / error / offline states.
- **4f:** "What Trackr reads" lists the granted types; "Add sleep and heart rate" when missing.
- **4g Disconnect:** the count says synced days of activity, sleep and heart go.
- **4h Export:** JSON and CSV include `health_day`. **4i Delete:** already cascades; the copy names sleep and heart data.
- **Privacy page:** what is read now includes sleep and heart data, same rules (never logged, never sent elsewhere, deleted on disconnect).

### 5. Rules that change (CLAUDE.md, decisions)

- "Request only the Health API scope `googlehealth.activity_and_fitness.readonly`" becomes: request only `activity_and_fitness.readonly`, `sleep.readonly` and `health_metrics_and_measurements.readonly`; a further scope is a decision.
- "Disconnecting Google deletes every `activity_day` row" adds `health_day`.
- Sleep and heart rate are as sensitive as activity: never logged, never sent to another service.

## Out of scope

Readiness and recovery insights, intraday heart rate, heart rate zones, SpO2, breathing rate, skin temperature, webhooks, sleep score (Google has none), naps as their own entries, writing anything back to Google, verification and CASA.

## Decided (the maker, 2026-12-18)

1. **Sleep, resting heart rate and HRV**, one value per day each. No intraday heart rate.
2. **Activity tab only**: the "Sleep and heart" section, the chart switch and the day card. Today stays about lifting.
3. **Main sleep only** (`metadata.mainSleep`); naps do not change a night's numbers.
4. **Total, stages and times**: minutes asleep, deep / light / REM / awake minutes, bed and wake times.

## Frozen contracts

```ts
// src/modules/activity/types.ts (added; existing types keep their fields)
export type HealthDayValues = {
  sleepMin: number | null;   inBedMin: number | null;
  deepMin: number | null;    lightMin: number | null;  remMin: number | null;  awakeMin: number | null;
  sleepStart: string | null; sleepEnd: string | null;   // ISO instants of the main session
  restingHr: number | null;  hrvMs: number | null;
};
export type HealthGrants = { sleep: boolean; heart: boolean };
export type ActivityDayDto = ActivityDayValues & HealthDayValues & { date: string; gym: boolean; lifts: string[] };
export type ActivityDto = { /* as M3, plus */ grants: HealthGrants;
  avg7: ActivityDayValues & { sleepMin: number | null; restingHr: number | null; hrvMs: number | null } };
export type GoogleConnectionDto = { /* as M3, plus */ grants: HealthGrants };
// syncedDays counts dates that have an activity_day or a health_day row.
```

| Name | Shape | Owner |
| --- | --- | --- |
| `SLEEP_SCOPE`, `HEART_SCOPE` (full URLs), `grantsOf(scopes: string): HealthGrants` | `src/modules/activity/scopes.ts` (client-safe) | wp1 |
| `parseSleep(json, timeZone)` → `Record<date, Partial<HealthDayValues>>` (main sleep only, keyed by the local wake date); `parseRestingHr(json)`, `parseHrv(json)` → `Record<date, number>` | `src/modules/activity/health.ts` | wp1 |
| `upsertHealthDays(userId, Record<date, Partial<HealthDayValues>>, syncedAt)`, `deleteHealth(userId, tx?)`, `deleteHealthColumns(userId, 'sleep' \| 'heart', tx?)` | `src/server/data/activity.ts` | wp1 |
| `GET /api/activity` | as M3 with the new fields | wp1 |
| Export JSON key `healthDays`, CSV `health_days.csv` | `src/server/data/export.ts`, `export-file.ts` | wp1 |
| Connect asks for the three scopes, `prompt=consent`; the callback requires only the activity scope | `src/server/google/oauth.ts` | wp2 |

## Build plan

Order: **wp1 alone** (committed before the rest), then **wp2, wp3, wp4 in parallel** worktrees. The orchestrator writes the e2e (`tests/e2e/m6-sleep-heart.spec.ts`, the fake Google serving sleep, resting HR and HRV) and the docs after the merge.

### wp1: data, parsers, read route, export
Model: opus (data model, parsing real shapes)
Depends on: none
Files: `src/server/db/schema/activity.ts`, `drizzle/0005_*` + `drizzle/meta/*` (generated), `src/server/db/migrations.integration.test.ts`, `src/modules/activity/{types,scopes,health}.ts` (+ tests), `src/server/data/activity.ts` (+ integration test), `src/app/api/activity/route.ts` (+ test), `src/server/data/export.ts` (+ integration test), `src/modules/settings/components/export-file.ts` (+ test), `src/server/data/account.integration.test.ts` (delete cascades), fixtures that build `ActivityDto` in existing tests (add the new fields).
Do: §2, the DTO fields, export. `health_day` as §2 (PK `(user_id, date)`, FK cascade, `synced_at`). Missing day = null. `avg7` for sleep, resting HR and HRV over the last 7 days that have that value.
Done when: migration applies on a fresh and an M5 database; parsers tested on the documented shapes (int64 strings, `mainSleep`, stages, wake date in the session's own offset, missing days); user B cannot read A's health days (integration); `getActivity` returns the new fields with gaps as null and the grants from the stored scopes; export includes `healthDays`.
Out of scope: Google HTTP calls, UI.

### wp2: scopes, sync, disconnect, fake Google
Model: opus (OAuth, sync)
Depends on: wp1
Files: `src/server/google/{oauth,health-client,sync}.ts` (+ tests), `src/app/api/google/callback/route.ts`, `src/app/api/google/google.integration.test.ts`, `src/app/api/activity/sync/*`, `src/modules/activity/actions.ts` (+ test), `tests/fake-google/server.mjs`.
Do: §1 and §3. Sleep with `reconcile` (page size 25, filter on `sleep.interval.civil_end_time`), resting HR and HRV with `list` filtered on the date; same windows as activity; only granted scopes are read; a 403 on one type drops that grant (update `scopes`) and deletes its columns, keeps the rest. Disconnect deletes `health_day` too. The fake serves the three types and can withhold either scope.
Done when: integration tests against the fake: connect with all three scopes → first sync fills `health_day`; connect with activity only → no health calls, grants false; a withheld scope → its 403 handled; a different account deletes old health days; disconnect deletes every `health_day` row; no sleep or heart value in any log line.
Out of scope: UI.

### wp3: 3a sleep and heart
Model: opus (many states, chart, offline)
Depends on: wp1
Files: `src/modules/activity/components/*` (+ tests), `src/modules/offline/{activity-read,use-activity}.ts` (+ tests), `src/app/dev/kit/*`, `docs/design/components.md` (rows).
Do: §4 3a as the approved prototype `3a-activity.html` (states filled, day, sleep chart, add sleep and heart, sleep not allowed, heart not allowed, no night recorded, plus the existing ones), the connect card's new copy. A cached M5 `ActivityDto` without the new fields still reads (treat as not granted, no values).
Done when: component tests for each new state, the six metric chips and the range, the day card's Night line, durations read as hours and minutes to screen readers ("7 hours 12 minutes"); tokens only.
Out of scope: Settings, the Google routes.

### wp4: 4f, 4g, 4h, 4i, privacy
Model: sonnet
Depends on: wp1
Files: `src/app/(app)/(tabs)/settings/google/*`, `src/modules/settings/google/*` (+ tests), `src/modules/settings/components/{export-sheet,delete-account-sheet}.tsx` (+ tests, copy only), `src/app/(legal)/privacy/page.tsx`.
Do: §4 4f (Reads line from the grants, "Not allowed" row and "Add sleep and heart rate" when a grant is missing), 4g copy ("activity, sleep and heart rate"), 4h and 4i copy, privacy page (what is read, same rules).
Done when: tests for 4f with both grants, none, one; 4g copy; privacy page names sleep and heart data and says they are never logged or shared.
Out of scope: 3a, the Google routes.
