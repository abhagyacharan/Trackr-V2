# Flows: <name>

> **Status:** draft <date> | approved <date>. Screens: `docs/design/screens/` (ids below).

## Actors and entry points

| Actor      | Arrives by                          | Lands on   |
| ---------- | ----------------------------------- | ---------- |
| Signed out | link, search result                 | 0a Welcome |
| Signed in  | home-screen icon                    | 1a Home    |
| Signed in  | notification "Pay rent" (deep link) | 2d Task    |

## Navigation model

- **Phone tab bar:** <Home · A · B · C · Search> (max five); the + button bottom right above the bar.
- **Desktop sidebar:** <order>.
- **Own URLs:** <screens that can be reloaded or shared>.
- **Back:** <rules>.

## Flow 1: <the most frequent task>

Taps from opening the app: <n>.

```mermaid
flowchart TD
  H[1a Home] -->|tap +| S(1c Add sheet)
  S -->|type and Enter| V{valid?}
  V -->|yes| T[1a Home<br/>toast with Undo]
  V -->|no| E(1c Add sheet<br/>error under field)
  S -->|offline| O(1c Add sheet<br/>Saved when back online)
```

## Flow 2: <...>

## Screen inventory

| Id  | Name      | Purpose             | Get there       | Primary action | States                                 | Data shown          | Phone / desktop notes |
| --- | --------- | ------------------- | --------------- | -------------- | -------------------------------------- | ------------------- | --------------------- |
| 1a  | Home      | What needs me today | app icon, logo  | +              | empty (first day), loading, filled     | greeting, due today | desktop: two columns  |
| 1c  | Add sheet | Capture in one line | + on any screen | Save           | empty, parsing, error, saved with Undo | parsed chips        | phone: bottom sheet   |

## Open questions

1. <question> (recommended: <...>)
