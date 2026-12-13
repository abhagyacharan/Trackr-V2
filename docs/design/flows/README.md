# Flows: Trackr V2

> **Status:** approved 2026-12-13. Phase 2 of the kit. Screen ids below are used everywhere after this: prototypes, specs, routes and code.

| Area | File | Screens |
| --- | --- | --- |
| 0 Sign-up, sign-in, onboarding | `00-auth-onboarding.md` | 0a–0k |
| 1 Today and logging | `01-today-log.md` | 1a–1f |
| 2 Progress, PRs, streak | `02-progress.md` | 2a–2c |
| 3 Activity (Fitbit) | `03-activity.md` | 3a |
| 4 Settings, data, account; 9 errors | `04-settings.md` | 4a–4i, 9a |

30 screens, sheets and dialogs in all. Each area file holds its diagrams, its rows of the screen inventory and the decisions taken on its open questions.

## Changes to the brief from this phase

These came from the maker's answers during /flows. They change the brief and are logged in `docs/decisions.md` (2026-12-13).

1. **Splits are a rotation, not weekdays.** The brief said "splits by weekday". Real training skips days, so Today shows the day after the last one trained, a Change button does any other day, and Add exercise logs anything. Rest entries are allowed in the rotation.
2. **Any number of sets per exercise per day; one is enough.** The brief said "a top set". Lifters do warm-ups, working sets and a top set that is sometimes heavy, sometimes high-rep. Each tap of Log set saves one set; nothing has to be marked. Full sessions (start/finish, rest timer, set types) stay in the backlog.
3. **PR rule, made exact.** Beat the best weight at the same rep count, or a new best estimated 1RM (12 reps or fewer). A rep count done for the first time sets a best silently. This counts both a heavy top set and a high-rep one, without flagging warm-ups.

## Navigation model

- **Phone tabs (4):** Today · Progress · Activity · Settings, in a floating island about 80% wide at the bottom, with a separate round **+** (Log an exercise) beside it on the same line (changed 2026-12-14). Today is the start screen. Logging starts by tapping an exercise row on Today; the + opens 1d from any tab. The Activity tab shows a dot when Fitbit needs reconnecting.
- **Desktop (works, not designed for):** the same four as a left sidebar; content in one centered column. Keys: Enter logs in 1b, Esc closes sheets and dialogs. No command palette.
- **Where things live:** no Search tab (the only search is in 1d and 4e); Settings holds the split, habits, exercises, Google and Fitbit, export, install, password, delete account and sign out. No Trash: deleting a set is undone with the toast's Undo; archived exercises and habits sit collapsed in 4d and 4e.
- **Own URLs** (reloadable): `/today`, `/progress`, `/progress/<exerciseId>`, `/activity`, `/settings`, `/settings/split`, `/settings/split/<dayId>`, `/settings/habits`, `/settings/exercises`, `/settings/google`, `/signin`, `/signup`, `/forgot`, `/reset?token=…`, `/verify?token=…`, `/onboarding/<step>`. Sheets and dialogs (1b–1f, 2c, 4g–4i) have no URL; they close on Back.
- **Back:** the phone's Back (or swipe from the edge) closes an open sheet first, then goes up one level (2b → 2a, 4c → 4b → 4a). Tabs keep their own scroll position. Onboarding Back goes to the previous step.
- **Deep links:** no push notifications in MVP. Links in from outside: the verification email (`/verify`), the reset email (`/reset`) and the Google consent return (`/activity?connected=1`). A signed-out deep link goes to 0d Sign in, then on to the link.

## States everywhere

- **Offline:** a thin bar under the header: "Offline · 3 sets waiting to sync". Logging and habit ticks work (saved on the phone); screens show cached data; anything else needing the server is disabled with "Needs a connection".
- **Sync failed** for a queued set: the set shows a warning icon; tapping it offers Retry or Delete.
- **Session expired:** 0d Sign in, then back where they were; queued sets are kept and sync after sign-in.
- **Server error:** a toast "Something went wrong · Try again"; whole-page failures show 9a.
- **Banners on Today** (one at a time, in this order): Fitbit reconnect, verify email, install hint.

## Tap counts (from opening the app)

| Task | Taps | Path |
| --- | --- | --- |
| Log a set at last time's numbers | **2** | exercise row → Log set |
| Log a set with a new weight | **3–4** | row → ± weight (1–2) → Log set |
| Each further set of that exercise | **1–2** | (± ) → Log set |
| Tick a habit | **1** | habit |
| Train a different split day | **2** | Change → day |
| Log an exercise not in today's day | **3–4** | + Log an exercise → pick (Recent, a muscle chip or search) → (±) → Log set |
| See a lift's trend | **2** | Progress → lift |
| See today's steps | **1** | Activity |
| Reconnect Fitbit (weekly in testing mode) | **3** | Activity → Reconnect → Allow |
| Fix yesterday's set | **4** | Progress → lift → day → edit |

The main task is within three taps.

## Checks

- **Dead ends:** none. Every sheet closes back to its screen; 0c and 0g lead on; 9a leads to Today; deleted account lands on 0a.
- **Duplicate paths:** 1e is used to create (from 1d) and to edit (from 4e), with one behaviour. 1d is used from Today and from 4c, with one behaviour. Password change from Settings reuses the reset email flow.
- **Not drawn as their own diagram** (simple, covered by the inventory): habits editor (4d), exercise list (4e), export (4h), install hint (1f).
