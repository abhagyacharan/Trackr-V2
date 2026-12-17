# Spec: M6 sleep and heart (Fitbit through the Google Health API)

> **Status:** draft 2026-12-18. M6 comes before Launch (the maker, 2026-12-18). Questions answered 2026-12-18. Screens drawn 2026-12-18 (3a, 4f, 4g, 4h, 4i), waiting for the maker's approval; then the build plan.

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

## Build plan

Written after the answers and the approved screens.
