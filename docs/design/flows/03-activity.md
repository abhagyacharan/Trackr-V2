# Flows: activity from Fitbit (area 3)

> **Status:** approved 2026-12-13. Screens: `docs/design/screens/` (ids below). Navigation model and tap counts: `README.md`.

## Actors and entry points

| Actor                              | Arrives by                                  | Lands on                         |
| ---------------------------------- | ------------------------------------------- | -------------------------------- |
| Signed in, Fitbit not connected    | tab Activity                                | 3a Activity (connect card)       |
| Signed in, connected               | tab Activity, `/activity`                   | 3a Activity                      |
| Signed in, token expired (7 days)  | dot on the Activity tab, banner on 1a       | 3a Activity (reconnect banner)   |
| Signed in                          | Google consent returns (`/activity?connected=1`) | 3a Activity (first sync)    |

## Rules this area follows

- Fitbit data comes from the Google Health API with the activity scopes only (steps, active minutes, calories, distance). It is a separate Google consent from sign-in, and works for email accounts too.
- **Testing mode:** only Google accounts on the allow-list (at most 100) can connect, and the refresh token expires after 7 days. When it expires, Trackr keeps the synced data and asks to reconnect.
- **Sync:** a nightly job syncs yesterday and today for every connected user. Opening 3a also syncs today if the last sync was more than 1 hour ago. The first sync fetches the last 30 days. How fresh today's numbers are is a spike (brief, M2).
- A **gym day** (at least one logged set) is marked on the chart.
- Disconnect (in 4f) deletes all synced Fitbit data.

## Flow 1: connect Fitbit and see activity

Taps from opening the app, once connected: **1** (Activity). To connect: **3 to 4** (Activity, Connect, pick Google account, Allow).

```mermaid
flowchart TD
  T["1a Today"] -->|tab Activity| A{"connected?"}
  A -->|no| C["3a Connect card<br/>what we read, what we don't"]
  C -->|Connect Fitbit| G[/"Google consent: activity scopes"/]
  G -->|"cancel / deny"| CD["3a: Not connected, Try again"]
  G -->|"account not on test list"| CL["3a: invite-only during testing, Request access"]
  G -->|allowed| S["3a first sync: last 30 days"]
  S -->|"no Fitbit data"| SE["3a empty: sync the Fitbit app on your phone"]
  S --> F["3a filled<br/>today + 7 / 30 day chart"]
  A -->|yes| F
  A -->|"token expired"| R["3a reconnect banner<br/>data up to last sync"]
  R -->|Reconnect| G
  N[/"Nightly sync job"/] --> F
  F -->|"tap a day bar"| F
  F -->|"sync error"| FX["3a: last synced 14:02, Retry"]
```

## Screen inventory

| Id  | Name     | Purpose                                              | Get there                                   | Primary action                       | Secondary actions                                  | States                                                                                                                                                                                 | Data shown                                                                                                                                                                                                                                                                                       | Phone / desktop notes                                                                 |
| --- | -------- | ---------------------------------------------------- | ------------------------------------------- | ------------------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| 3a  | Activity | How active I have been, next to my gym days          | tab Activity, banner on 1a, consent return  | Connect Fitbit (not connected) / none | range 7 / 30 days, tap a day, Reconnect, Retry, Manage (4f) | not connected, consent denied, not on test list, first sync (loading), no Fitbit data yet, filled, token expired (reconnect, data kept), sync error, offline (cached), loading | today: steps, active minutes, calories (kcal), distance (km or mi from units), each with its 7-day average; chart: steps per day for 7 or 30 days, gym days marked; selected day: the four values and the lifts logged that day (names); last synced time; not connected: what Trackr reads and what it never reads | phone: four numbers as a 2 × 2 grid, chart below; desktop: numbers in a row, wider chart |

## Decided (2026-12-13)

1. The chart has a metric switch (steps, active minutes, calories), steps first.
2. "Request access" for accounts not on the test list is a mailto link to the maker in MVP, with the address also shown as text.

## M6: sleep and heart (added 2026-12-18)

3a gains a "Sleep and heart" section (sleep last night with stages and bed → wake times, resting heart rate, HRV, each with a 7-day average), the chart's metric chips gain Sleep, Resting HR and HRV, and the day card a "Night" line. New states: sleep chart, add sleep and heart (a connection from before M6), sleep not allowed, heart not allowed, no night recorded. 4f gains "Sleep and heart not allowed" with "Add sleep and heart rate". 4g, 4h and 4i name sleep and heart data. Spec `docs/specs/m6-sleep-heart.md`.
