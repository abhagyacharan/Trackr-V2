# Flows: progress, PRs and streak (area 2)

> **Status:** approved 2026-12-13. Screens: `docs/design/screens/` (ids below). Navigation model and tap counts: `README.md`.

## Actors and entry points

| Actor     | Arrives by                    | Lands on   |
| --------- | ----------------------------- | ---------- |
| Signed in | tab Progress, `/progress`     | 2a Progress |
| Signed in | tap exercise name in 1b, `/progress/<exerciseId>` | 2b Lift |

## Rules this area follows

- **Streak** is weekly and forgiving (V1): a week counts when your gym days reach your target (days per week from 0i). The streak is the number of weeks in a row that counted. The week in progress never breaks it; it only adds when it is met. Weeks start on Monday in the user's time zone. A gym day is a day with at least one logged set.
- **Chart per lift:** best estimated 1RM per day (Epley, best set with 12 reps or fewer). Bodyweight lifts with no added weight: most reps per day. Range: 3 months, 1 year, all.
- **Best by reps:** for each rep count you have done (1 to 12, then "13+"), the heaviest weight and its date.
- Editing or deleting a past set recomputes PRs, bests and the streak.

## Flow 1: see whether a lift is going up

Taps from opening the app: **2** (Progress, lift).

```mermaid
flowchart TD
  A["1a Today"] -->|tab Progress| P["2a Progress"]
  P -->|"no logs yet"| PE["2a empty: Log your first lift"] -->|tap| A
  P -->|tap a lift| L["2b Lift"]
  L -->|"1 day logged"| LE["2b: chart needs two days<br/>history and bests shown"]
  L -->|"range 3M / 1Y / All"| L
  L -->|tap a day in history| D("2c Day entry sheet")
  D -->|"edit set / delete + Undo / add set"| D
  D -->|"Done"| L2["2b recomputed chart and bests"]
  L -->|"tap Log (header)"| B("1b Log sheet")
  P -->|"error loading"| PX["2a error: Try again"]
```

## Screen inventory

| Id  | Name            | Purpose                                         | Get there                                 | Primary action      | Secondary actions                                  | States                                                                                          | Data shown                                                                                                                                                                                                                                                                                                                       | Phone / desktop notes                                                                    |
| --- | --------------- | ----------------------------------------------- | ----------------------------------------- | ------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 2a  | Progress        | Am I getting stronger and am I showing up?      | tab Progress                              | tap a lift          | sort lifts (recent / most PRs / A–Z)               | loading, empty (no logs), filled, offline (cached), error                                        | streak (weeks) and the last 8 weeks as dots (met / missed / this week x of target); this month: gym days, PR count; habits this week: each habit ticked x of 7; lifts list: name, best e1RM (or reps), change over 4 weeks (+/− kg or %), sparkline of the last 8 logged days, last PR date                                     | phone: one column; desktop: streak and habits left, lifts right                         |
| 2b  | Lift            | One lift's trend, bests and history             | tap a lift on 2a; exercise name on 1b     | read the chart      | range 3M / 1Y / All, tap a day (2c), Log (1b), Edit exercise (1e) | loading, one day only (no chart), filled, bodyweight variant (reps), offline (cached), error     | exercise name and type; chart: best e1RM per day (or reps), PR days marked; current best e1RM and date; best by reps: rep count, weight, date (1–12, then 13+); history by day, newest first, 20 at a time: date, sets (weight × reps), best set marked, PR badges                                                               | phone: chart full width, history below; desktop: chart and best-by-reps side by side    |
| 2c  | Day entry sheet | Fix a past day's sets                           | tap a day in 2b history                   | Done                | edit set, delete set (Undo), add set               | filled, editing, saving, error, offline (queued)                                                 | exercise name; date; that day's sets (weight × reps, PR badge)                                                                                                                                                                                                                                                                  | phone: bottom sheet, same steppers as 1b; desktop: dialog                                |

## Decided (2026-12-13)

1. The lifts list on 2a shows lifts logged in the last 90 days, with "Show all" below, so old one-off exercises do not crowd it.
