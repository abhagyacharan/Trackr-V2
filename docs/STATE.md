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
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 merged 2026-12-17 (PR #23); M4 merged 2026-12-17 (PR #27); next: Launch (`/ship`) | milestones in CLAUDE.md (now: L) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-17, M5 build session)

- **Done:** M4 merged (PR #27); the maker's phone is now the S24 Ultra (CLAUDE.md, decisions, issues #26 #28 #29 reworded, #31 filed). M5 Polish built with `/build` on `feat/m5-polish` (spec `docs/specs/m5-polish.md`, prototypes 1d, 1e, 4a updated): wp1 subgroups in the catalogue and `exercise.subgroup` (migration 0004), the day-1 PR rule, a one-off start-up PR backfill (Opus); wp2 haptics and the 4a switch; wp3 subgroup chips in 1d, the 4c add sheet and 1e; wp4 sheets slide up on every open, data fades in over skeletons (Sonnet). Review "fix first" (a test and a format slip) fixed, plus: the desktop panel fades on its own, the backfill uses one short transaction per exercise, the PR buzz waits for day 2, the haptics setting holds without storage. Browser-checked 1d, 1e, 4a at phone and desktop in both themes against the prototypes. Checks: typecheck, lint, format, tokens, unit + integration, full e2e (8 auth tests hit a 502 from the Have I Been Pwned check once and passed on rerun).
- **Next:** the maker approves pushing `feat/m5-polish` (it also carries the unpushed main commit a7bf39a), PR, CI, merge. Then the phone checks (haptics on the S24 Ultra), the M3/M4 VM steps, then Launch (`/ship`).
- **Open:**
  - Not checked: haptics on a real phone (S24 patterns, the hold-to-repeat tick on + and −; iPhone's hidden-switch tap); the sheet slide and the skeleton fade by eye on a phone; a slow streamed page load (the fade could restart once); 1d keyboard use across grouped lists with a screen reader.
  - An adopted catalogue exercise moved to another muscle reads "several muscles" in 1d (it is under Other). Cosmetic.
  - Earlier open items: a not-owned `/settings/split/<id>` answers 9a with status 200; 4a's Change password row has no chevron; onboarding accepts any Intl zone.
- **Tools:** `trackr-dev` on 3000 (dev DB migrated to 0004), `trackr-dev-fitbit` on 3002; prototypes via `python -m http.server 3301` in `docs/design`.
- **In flight:** `feat/m5-polish`, not pushed. Agent worktrees for wp2, wp3, wp4 still on disk (merged).
