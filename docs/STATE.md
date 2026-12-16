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
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 built and reviewed 2026-12-16 on `feat/m2-progress-habits` | milestones in CLAUDE.md (now: M2) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-17, M2 build session)

- **Done:** M2 built with `/build` on `feat/m2-progress-habits` (spec and plan: `docs/specs/m2-progress-habits.md`). Packages: wp1 data, habits, `habit.tick`, streak, Today bootstrap (Opus); wp2 lift stats, `/api/progress` routes, streak card and weeks strip (Opus); wp3 offline client: ticks, progress cache, sign-out needs a connection (Opus); wp4 2a, 2b, 2c, charts (Opus); wp5 Today streak and habits, 4d, 4e (Sonnet). Reviewed: the must-fix (a bodyweight lift charting 0 kg days) and every should-fix fixed (decisions 2026-12-16). Browser-checked against the prototypes: 1a (phone dark, desktop dark), Show all sheet, 2a (phone dark, desktop light), 2b and 2c (phone dark/light, desktop dark), 4d (phone dark, desktop light), 4e (phone light); fixed 2c's empty dials, the clipped desktop panel and 2b's desktop grid. Checks: typecheck, lint, format, tokens, 581 unit + integration tests, full e2e.
- **Next:** push and open the PR (waiting for the maker's go-ahead), CI, merge; then check M1 at the gym and M2 on the phone (habit tick, streak plate fill, 2b chart by thumb, sign-out offline). Then M3.
- **Open:**
  - Not checked: the real phone; 4d drag reorder by hand; reduced motion; the 4d add/error/saving states and the archived sections by eye; 2c on desktop; the "N changes kept on this device" sign-out state in a browser; an installed PWA taking the IndexedDB v1 → v2 upgrade; two tabs across that upgrade.
  - The server's PR logic still treats a 0 g set as e1RM 0, so the first loaded set of a bodyweight lift is an e1RM PR (judged right: it is the first weighted one).
  - Sign-up in e2e calls Have I Been Pwned from the server; it flaked once (500 "Failed to check password").
  - Drive C: was full during this session (Docker data is 24 GB); builds failed with ENOSPC until build folders were cleared.
- **Tools:** prototypes: `python -m http.server 3301` in `docs/design`, then `/screens/<id>.html?theme=dark&view=phone&bare=1`. The browser pane is too narrow for desktop widths: screenshot with a Playwright script at 1280 instead. Worktrees for agents in `C:/dev/trackr-wt/m2-wpN` (removed after the merge). The old `C:/dev/trackr-wt/wp1..6` folders from M1 are empty leftovers.
- **In flight:** `feat/m2-progress-habits`, not pushed.
