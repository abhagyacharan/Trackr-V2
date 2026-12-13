# Flows: settings, data and account (area 4) and errors (area 9)

> **Status:** approved 2026-12-13. Screens: `docs/design/screens/` (ids below). Navigation model and tap counts: `README.md`.

## Actors and entry points

| Actor     | Arrives by                         | Lands on              |
| --------- | ---------------------------------- | --------------------- |
| Signed in | tab Settings, `/settings`          | 4a Settings           |
| Signed in | Edit split in 1c, no split on 1a   | 4b Split              |
| Signed in | Add a habit on 1a                  | 4d Habits             |
| Signed in | Manage on 3a                       | 4f Google and Fitbit  |
| Anyone    | a URL that does not exist          | 9a Not found          |

## Rules this area follows

- Preferences (units, time zone, days per week) change on 4a itself. Weights are stored in kg; switching units changes how they are shown, not the data.
- Changing the split never changes past logs. Removing an exercise from a day keeps its history; archiving an exercise hides it from 1d but keeps its history.
- Change password sends a reset link (Flow 2 of area 0). Google-only accounts use the same link to set a password.
- **Disconnect Google/Fitbit** revokes the token and deletes all synced Fitbit data, after a confirm dialog.
- **Export** downloads everything the user owns: JSON (one file) or CSV (a zip of one file per table).
- **Delete account** deletes the account and all its data at once (backups age out in 30 days, which the dialog says), after typing the account's email. A confirmation email follows.
- Settings needs a connection to change things; offline it is read-only with a note.

## Flow 1: change the split

Taps: **3 plus edits** (Settings, Split, a day).

```mermaid
flowchart TD
  S["4a Settings"] -->|Split| SP["4b Split<br/>days in order"]
  SP -->|"add day / add Rest / reorder / rename"| SP
  SP -->|tap a day| SD["4c Split day<br/>exercises in order"]
  SD -->|"+ Add"| AD("1d Add exercise")
  AD -->|pick or create| SD
  SD -->|"remove / reorder"| SD
  SP -->|"delete a day"| DC("4b confirm: Delete Push? Logs are kept")
  DC --> SP
  SD -->|Back| SP
  SP -->|"save error / offline"| SX["4b error: Couldn't save, Try again"]
```

## Flow 2: data and account

```mermaid
flowchart TD
  S["4a Settings"] -->|Google and Fitbit| C["4f Google and Fitbit"]
  C -->|Disconnect| CD("4g Disconnect dialog")
  CD -->|Disconnect and delete data| CR[/"Revoke token, delete Fitbit data"/]
  CR --> C2["4f Not connected"]
  S -->|Export| E("4h Export sheet")
  E -->|"JSON / CSV"| ED[/"File download"/]
  S -->|Delete account| DA("4i Delete account dialog")
  DA -->|"type email, Delete forever"| DX[/"Delete all data, confirmation email"/]
  DX --> W["0a Welcome: account deleted"]
  S -->|Sign out| W2["0a Welcome"]
  S -->|Change password| RS[/"Reset email"/]
```

## Screen inventory

| Id  | Name                 | Purpose                                         | Get there                                  | Primary action                  | Secondary actions                                              | States                                                                                           | Data shown                                                                                                                                                                                                                                           | Phone / desktop notes                                       |
| --- | -------------------- | ----------------------------------------------- | ------------------------------------------ | ------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 4a  | Settings             | Everything about me and my data in one list     | tab Settings                               | (a list)                        | each row; units, time zone, days per week inline; Sign out     | filled, saving a preference, error, offline (read-only)                                          | account: email, sign-in methods (Google, password), verified yes/no; units kg/lb; time zone; days per week; rows: Split, Habits, Exercises, Google and Fitbit (status), Install app, Export, Change password, Privacy policy, Delete account, Sign out; app version | phone: grouped list; desktop: same list, max width           |
| 4b  | Split                | Edit the rotation                                | Split on 4a; Edit split on 1c; no split on 1a | tap a day                    | add day, add Rest, rename, reorder, delete day (confirm)       | loading, empty (Add your first day), filled, saving, error                                       | days in order: name (or Rest), exercise count; next up marked; total days                                                                                                                                                                             | reorder by drag handle, Move up/down for keyboard            |
| 4c  | Split day            | Edit one day's exercises                         | tap a day on 4b                            | + Add (1d)                      | rename day, remove exercise, reorder                           | loading, empty (no exercises), filled, saving, error                                             | day name; exercises in order: name, type icon                                                                                                                                                                                                          |                                                             |
| 4d  | Habits               | Choose the daily habits shown on Today           | Habits on 4a; Add a habit on 1a            | + Add habit                     | rename, reorder, archive                                       | empty (suggestions: Creatine, Protein, Water, Stretch), filled, error (name empty or taken), saving | active habits in order: name, ticked days in the last 7; archived habits (collapsed)                                                                                                                                                                  | at most 10 active habits                                     |
| 4e  | Exercises            | Manage your exercise list                        | Exercises on 4a                            | tap an exercise (1e)            | + New exercise (1e), search, show archived                    | loading, empty, filled, search no match                                                          | exercises A–Z: name, type, number of days logged, last logged date; archived (collapsed)                                                                                                                                                              |                                                             |
| 4f  | Google and Fitbit    | See and manage the Fitbit connection             | Google and Fitbit on 4a; Manage on 3a      | Connect / Reconnect             | Disconnect (4g), Sync now                                      | not connected, connected, expired (reconnect), not on test list, sync error                      | status; connected Google account email; scopes read (steps, active minutes, calories, distance); last synced time; token expires on (date, testing mode)                                                                                              |                                                             |
| 4g  | Disconnect dialog    | Confirm deleting synced Fitbit data              | Disconnect on 4f                           | Disconnect and delete data      | Cancel                                                         | default, working, error                                                                          | what will be deleted: number of synced days, date range; logs and PRs are kept                                                                                                                                                                         | destructive button in the danger token                        |
| 4h  | Export sheet         | Download my data                                 | Export on 4a                               | Download                        | choose JSON or CSV                                             | default, preparing, ready, error                                                                 | format choice; what is included (profile, split, exercises, sets, habits and ticks, Fitbit days)                                                                                                                                                      | phone: sheet; desktop: dialog                                 |
| 4i  | Delete account dialog | Confirm deleting the account forever            | Delete account on 4a                       | Delete forever (enabled when the email matches) | Cancel, Export first                         | default, email mismatch, working, error                                                          | what will be deleted (counts: sets, days logged, Fitbit days); backups age out in 30 days; email field                                                                                                                                                 | full-screen on phone                                          |
| 9a  | Not found / error    | Get back from a bad link or a crash              | unknown URL, another user's id, server error | Go to Today                   | Try again (error)                                              | not found (404, also for ids the user does not own), server error (500), offline page            | short message; nothing about whether the thing exists for someone else                                                                                                                                                                                 | the same page for "not yours" and "not there"                 |

## Decided (2026-12-13)

1. Settings is read-only offline, with "Needs a connection" on its actions. It is rarely used at the gym.
