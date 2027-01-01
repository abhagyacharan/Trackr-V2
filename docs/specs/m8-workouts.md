# Spec: M8 workouts (start an activity, then see how it went)

> **Status:** draft 2027-01-01, screens approved by the maker 2027-01-01 with changes, now drawn (3b, 3c, 3d, 3e and the changed 3a; review page `docs/design/m8-review.html`). Next: the build plan. No code yet. Live heart rate is out (decisions 2027-01-01).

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

- Steps, active minutes, calories, distance, resting heart rate and HRV in one grid of six (2 across on the phone, 3 on desktop); sleep below on a row of its own.
- The chart's metric chips become a drop-down; 7 / 30 days stays a switch.

## Data (proposed)

- New table `workout`: client-made UUIDv7 `id`, `user_id`, `kind`, `started_at`, `ended_at` (null while running), pauses, `date` (floating). Written only through new `POST /api/sync` mutations, ownership-checked, idempotent. At most one running per user.
- Sets are matched to a workout by `lift_set.logged_at` falling inside it: no change to sets. A set logged later at home is not placed on the graph.
- Heart rate for a finished workout: read from the Health API `heart-rate` type with the heart scope already granted, reduced to one value per 15 seconds and stored with the workout. This reverses M6's "no intraday heart rate", only for the time of a workout.
- Heart rate rows are deleted on Google disconnect and when the heart scope is withdrawn; workouts stay. Export, account delete and /privacy cover both.

## Check first (before building §2's heart rate)

The maker starts training 2027-01-02, so this waits for the first real workout; everything except the heart rate part can be built before it, and both versions are drawn (3d `filled` and `sparse`). Read that workout from the Health API: does the Air give samples every few seconds during lifting, and how long after a sync do they arrive? If samples are sparse, the per-set view is dropped and only average and highest stay.

## Out of scope

Live heart rate, heart rate zones (Trackr has no age or maximum heart rate), GPS routes, AI-written summaries, writing workouts back to Google (needs a new scope), automatic detection.

## Exit criteria (proposed)

Start, log sets, finish and see the summary, also offline; the timer survives a restart; heart rate fills in from the faked Health API in e2e; user B cannot read or change user A's workouts; 3a tidy-up; checked at the gym on the S24 Ultra.

## Questions for the maker

1. Does M8 come before Launch, as M6 and M7 did, or after? (Proposed: after the launch checks that only need the maker.)
2. Logging a set with no activity running: stay as today, or offer to start one? (Proposed: stay as today, no prompt.)
