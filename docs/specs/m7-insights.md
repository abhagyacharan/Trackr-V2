# Spec: M7 insights (your lifts next to your sleep, heart and activity)

> **Status:** draft 2026-12-18. M7 comes before Launch (the maker, 2026-12-18). Questions answered 2026-12-18 (all as recommended). Screens approved 2026-12-18 (1a Ready card, 1g Ready sheet, 2a stalled mark, 2b stalled and sleep notes; review page `docs/design/m7-review.html`).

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

- Compares **last night's sleep**, **today's HRV** and **today's resting heart rate** with **your normal**: the median of the previous 30 days (today excluded), needing at least 14 of them (Q2).
- Each of the three is _above_, _normal_ or _below_ your normal by a fixed band (sleep ±45 min, HRV ±10 %, resting HR ±3 bpm; resting HR higher is the worse side). Together they make one word: **Well rested**, **Normal** or **Below your normal** (Q3), with one line of reasons: "Slept 5 h 40 (your normal 7 h 10) · HRV 31 ms (normal 42)".
- Tap opens the three values, your normal for each, and a 14-day strip.
- Not enough history: "Ready to train starts after 14 nights (9 so far)". Today's values not synced yet: "Waiting for last night's sleep". No Fitbit: no card (Q6).

### 2. Why it stalled (lift page 2b, and a dot on its 2a row)

- A lift **has stalled** when it has at least 4 training days in the last 21 days and no e1RM PR in them (reps-only lifts: no reps PR) (Q4).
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
