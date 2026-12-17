# State: Trackr V2

> Read this first in every session. The **Handoff** section is overwritten at the end of each session (git has the history). Under about 60 lines.

**Depth:** MVP · **Budget:** first public version by 2026-12-27 (part-time) · **Live at:** https://trackr.abhagyacharan.xyz

## Phases

| # | Phase | Status | Output |
|---|---|---|---|
| 1 | Scope | done 2026-12-13 | `docs/brief.md` |
| 2 | Flows | done 2026-12-13 | `docs/design/flows/` |
| 3 | System design | done 2026-12-13 | `docs/architecture.md` |
| 4 | Design system | done 2026-12-14 (B1 · Calibrated) | `docs/design/DESIGN.md` |
| 5 | Screens | done 2026-12-14 (approved) | `docs/design/screens/` |
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 merged 2026-12-17 (PR #23); M4 merged 2026-12-17 (PR #27); M5 merged 2026-12-17 (PR #32); M6 built 2026-12-18 on `feat/m6-sleep-heart`; next: M6 PR, then Launch (`/ship`) | milestones in CLAUDE.md (now: M6) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-18, M6 build session)

- **Done:** muscle icons as body maps, text-only chips (main). Light/Dark switch, then 4a regrouped into Training and Preferences (main, pushed). M6 Sleep and heart built with `/build` on `feat/m6-sleep-heart` (spec `docs/specs/m6-sleep-heart.md`, prototypes 3a, 4f–4i): wp1 `health_day` (migration 0005), parsers, read and export (Opus); wp2 three scopes at consent, sync, disconnect, fake Google (Opus); wp3 3a section, chips, Night line, pre-M6 offline cache (Opus); wp4 4f/4g/4h/4i copy, `fitbitDays` union, privacy (Sonnet). e2e `tests/e2e/m6-sleep-heart.spec.ts`. Review "fix first": a 403 now means "withdrawn" only for `ACCESS_TOKEN_SCOPE_INSUFFICIENT` / `insufficient_scope` (or a refresh without the scope); a failed sleep or heart read no longer holds back the sync; skipped points are logged as counts; nights Google drops are cleared; helpers deduped; chips keep their radiogroup. Browser-checked 3a (phone dark, desktop light, Sleep chart, Night line) and 4f against the prototypes.
- **Next:** push and open the M6 PR (ask the maker). Before M6 works live: add `googlehealth.sleep.readonly` and `googlehealth.health_metrics_and_measurements.readonly` on Google Cloud's Data access page, then the maker taps "Add sleep and heart rate" on 4f. Then Launch (`/ship`).
- **Open:**
  - Not checked: the real sleep, resting HR and HRV shapes and filter field names (snake_case `daily_resting_heart_rate.date` assumed) on the Fitbit Air; Google's real 403 body for a withdrawn scope; whether a refresh response lists the narrowed scope; TalkBack on the chips; the expired state's sleep tile shows only a night that ended today (prototype showed the last synced night, the spec says no fall back).
  - After "Add sleep and heart rate" 3a shows the first-sync view until the 30-day sync ends.
  - Compare Fitbit numbers with the Fitbit app after a full day; close #26 and #24 except the 7-day reconnect.
  - Earlier: haptics, sheet slide and fade felt on the S24; M3/M4 VM steps; a not-owned `/settings/split/<id>` answers 9a with status 200.
- **Tools:** `trackr-dev-fitbit` on 3002 (dev DB at 0005); prototypes via `python -m http.server 3301` in `docs/design`; worktree `C:/dev/trackr-main` (main) can be removed.
