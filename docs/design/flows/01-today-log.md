# Flows: Today and logging (area 1)

> **Status:** approved 2026-12-13. Screens: `docs/design/screens/` (ids below). Navigation model and tap counts: `README.md`.

## Actors and entry points

| Actor     | Arrives by                       | Lands on                                        |
| --------- | -------------------------------- | ----------------------------------------------- |
| Signed in | home-screen icon (installed PWA) | 1a Today                                        |
| Signed in | browser, `/` or `/today`         | 1a Today                                        |
| Signed in | end of onboarding                | 1a Today (Day 1 of the split, 1f Install sheet) |

## Rules this area follows

- **Rotation, not weekdays.** A split is an ordered list of days (for example Push, Pull, Legs, Rest, Upper, Lower). Today shows **next up**: the day after the last day you trained. Skipping the gym never shifts the plan.
- **Rest entries.** If next up is a Rest entry, Today shows "Rest day" with "Train anyway: Upper". The rest counts as taken once a full calendar day passes without training (trained Legs on Monday: Tuesday shows Rest, Wednesday shows Upper). Training on a rest day skips the rest entry.
- **Change the day.** You can do any other day of the split today (1c). If you have already logged something today, Today keeps showing the day you trained. Nothing in the split changes.
- **Any number of sets, one is enough.** Each tap of **Log set** saves one set (weight × reps) for that exercise on that day. The sheet stays open, with the numbers filled in for the next set. Warm-ups need no flag: the history and chart use each day's best set.
- **PRs.** A set is a PR if it beats your best weight **at the same rep count**, or if it sets a new best **estimated 1RM** (Epley, sets of 12 reps or fewer). The first set at a rep count you have never done is saved as that count's best with no PR badge, so warm-ups and the first week do not flood you with PRs. The first session of an exercise shows "First log", not PRs.
- **Bodyweight exercises** (push-ups, pull-ups) log reps plus optional added weight (default 0). With no added weight, a PR means more reps.
- **Dumbbells** are logged per dumbbell, as printed on it ("kg each").
- **Dates.** A set is dated today in the user's time zone. The date chip in 1b allows an earlier date (forgot to log yesterday), never a future one.
- **Offline.** Sets and habit ticks save on the phone at once and sync when back online. PRs are checked against the history cached on the phone; the server checks again on sync and its answer wins.

## Flow 1: log a lift (the most frequent task)

Taps from opening the app: **2** when you repeat last time's numbers (row, Log set), **3 to 4** with a stepper change. Each further set: **1** (or 2 with a stepper change).

```mermaid
flowchart TD
  I[/"Home-screen icon"/] -->|open| A["1a Today<br/>Push · Day 1 of 6"]
  A -->|tap exercise row| B("1b Log sheet<br/>filled with last set")
  B -->|"± weight / reps, tap Log set"| V{"valid?"}
  V -->|"no: 0 reps, weight out of range"| BE("1b error under field")
  BE -->|fix| B
  V -->|yes| N{"online?"}
  N -->|yes| P{"PR?"}
  N -->|no| Q("1b set saved<br/>'syncs when online' icon")
  Q --> P
  P -->|yes| PR("1b PR badge + haptic")
  P -->|no| NS("1b set in list<br/>ready for next set")
  PR --> NS
  NS -->|"tap Log set again"| V
  NS -->|"tap set: edit / swipe left: delete + Undo"| NS
  NS -->|"Done / swipe down / Esc"| A2["1a Today<br/>row shows best set, streak updated"]
```

## Flow 2: train a different day or an extra exercise

Taps: change day **2** (Change, pick day); log an exercise not in the day **3 to 4** (Add exercise, pick, Log set).

```mermaid
flowchart TD
  A["1a Today"] -->|"tap Change (next to day name)"| C("1c Day switcher<br/>all split days, next up marked")
  C -->|pick a day| A
  C -->|"no split yet"| SE["4b Split"]
  A -->|"Rest day: tap Train anyway"| A
  A -->|"tap + Add exercise"| D("1d Add exercise<br/>search your exercises")
  D -->|pick| B("1b Log sheet")
  D -->|"no match: tap Create 'name'"| E("1e New exercise")
  E -->|"Save (name taken: error)"| B
  B -->|Done| A
  D -->|"swipe down / Esc"| A
```

## Flow 3: tick a habit

Taps: **1**.

```mermaid
flowchart TD
  A["1a Today"] -->|tap habit| T["1a habit ticked<br/>offline: saved on phone"]
  T -->|tap again| A
  A -->|"no habits: tap Add a habit"| H["4d Habits"]
```

## Screen inventory

| Id  | Name                | Purpose                                                    | Get there                                                         | Primary action                                       | Secondary actions                                                                                                  | States                                                                                                                                                                                                                       | Data shown                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Phone / desktop notes                                                                                                                                                                 |
| --- | ------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1a  | Today               | Log today's lifts and habits without thinking              | app icon, tab Today, `/today`, end of onboarding                  | tap an exercise row (opens 1b)                       | Change day (1c), + Add exercise (1d), tick habit, Train anyway (on a rest day), banners' actions                  | loading (skeleton), filled, rest day, trained today (day locked to what you trained), no split (link to 4b), no exercises in day, no habits, offline (cached, "N waiting to sync"), error (retry), email not verified banner, Fitbit reconnect banner | date (weekday, d MMM, user's time zone); day name and position ("Push · Day 1 of 6"); streak (weeks) and this week's gym days vs target (3/4); per exercise in split order: name, last time's best set (weight × reps, relative date) or "New", today's set count and best set, PR badge if a PR today; exercises logged today outside the day, appended; order top to bottom: day header, streak, "Habits" heading with habits in a 2×2 grid (the first 4, "Show all N" beside the heading when there are more), "Workout" heading with the exercise count, then the exercises (changed 2026-12-14); habits (name, ticked today yes/no); on a rest day: next training day's name                                                                                 | phone: one column, exercise rows at least 56 px tall, + Add exercise as a button bottom right above the tab bar; desktop: same column, max width, habits in a right column |
| 1b  | Log sheet           | Save a set in one tap                                      | tap a row on 1a; pick in 1d; save in 1e                           | Log set                                              | weight and reps steppers (or type), date chip, edit a set, delete a set (Undo), Done                               | filled from last time, filled from today's last set, first log (empty fields, "First log"), validating error, saving, saved offline, PR, sync failed (set marked, retry)                                                     | exercise name; unit ("kg" / "kg each" / "reps + added kg"); date chip ("Today" or the date); weight and reps, filled; today's sets in order (weight × reps; a PR set turns red; waiting-to-sync icon). Nothing else: no "to beat" line, no PR sentence, no last session (changed 2026-12-14)                                                                                                                                                                                                                                 | phone: bottom sheet at about 70 % height, steppers in thumb reach, Log set full-width at the bottom, numeric keypad when typing; desktop: centered dialog, Enter logs, Esc closes |
| 1c  | Day switcher        | Do a different day of the split today                      | Change on 1a                                                      | pick a day                                           | Edit split (4b)                                                                                                    | filled, no split                                                                                                                                                                                                            | split days in order: name, number of exercises, last trained date; next up marked; today's day marked                                                                                                                                                                                                                                                                                                                                                                                                                       | phone: bottom sheet; desktop: popover under the day name                                                                                                                            |
| 1d  | Add exercise        | Log an exercise that is not in today's day                 | + Add exercise on 1a; Add on 4c                                   | pick an exercise                                     | search, Create "name" (1e)                                                                                         | loading, filled, search with no match (Create offered), no exercises yet                                                                                                                                                     | the user's exercises A–Z: name, type icon (weights / bodyweight), last logged date; search field                                                                                                                                                                                                                                                                                                                                                                                                                           | phone: full-height sheet, search focused on open; desktop: dialog, arrow keys and Enter                                                                                              |
| 1e  | New / edit exercise | Create or change one exercise                              | Create on 1d; tap an exercise on 4e                               | Save                                                 | Archive (edit only)                                                                                                 | empty, filled (edit), error (name empty, name taken), saving                                                                                                                                                                 | name; type (weights / bodyweight); "per dumbbell" toggle (weights only); used in split days (edit only)                                                                                                                                                                                                                                                                                                                                                                                                                  | phone: sheet; desktop: dialog                                                                                                                                                       |
| 1f  | Install hint        | Get Trackr onto the home screen                            | shown once after onboarding when not installed; Settings → Install | Install (Android prompt) / Got it (iPhone steps)     | Not now                                                                                                            | Android (native prompt), iPhone Safari (Share → Add to Home Screen steps), already installed (never shown), other browser (copy link hint)                                                                                     | platform-specific steps, 2 to 3 lines                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | phone only; desktop: not shown                                                                                                                                                       |

## Changed 2026-12-14 (maker's design review)

- 1a: habits move above the exercises in a 2×2 grid with a "Habits" heading and "Show all N" when there are more than 4. The exercises get a "Workout" heading. Tabs are a floating island with a separate + button (Add exercise) beside it.
- 1b: the sheet shows only weight, reps and today's sets. A PR is shown by the set turning red, with no sentence about it.

## Decided (2026-12-13)

1. 1b fills from today's last set of that exercise if there is one, otherwise from last session's best set.
2. The weight step is 2.5 kg / 5 lb for everything, dumbbells included. Tap the number to type any other weight.
