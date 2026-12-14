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
| 6 | Build | M0 live 2026-12-14 (left: nightly backup check, B10); M1 built 2026-12-15, PR next | milestones in CLAUDE.md (now: M1) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-15, M1 build session)

- **Done:** M1 built with `/build` on `feat/m1-core-loop` (spec and plan: `docs/specs/m1-core-loop.md`). Packages: wp1 UI kit, wp2 data + sync API (Opus), wp3 onboarding/exercise/split actions, wp4 offline client (Opus), wp5 onboarding 0h–0k + split editor 4b/4c, wp6 Today 1a–1f + log sheet + add/create exercise. Reviewed; both must-fix items (sign-out losing unsynced sets, two tabs syncing a stale queue) and the should-fix items fixed, one commit each (decisions 2026-12-15). Checks: typecheck, lint, format, tokens + spacing classes, 344 unit + integration tests, full e2e. Browser-checked against the prototypes: 0h–0k, 1a, 1b, 1d (desktop), 4b, 4c, phone dark and desktop light.
- **Next:** push the branch, open the PR, CI green, merge; then check on the real phone at the gym (M1 exit). Then M2.
- **Open:**
  - Upper/Lower template: the prototype shows 3 exercises a day, the built template has 6. Which?
  - The log sheet prefills from last session's best set (not its last set). Keep?
  - Not checked: the real phone (swipe feel, iOS Safari, VoiceOver), a real midnight rollover, the sign-out "unsynced" dialog in a browser (unit-tested only), 1c and 1e in a browser.
  - A Radix dialog swallows clicks for its ~180 ms close animation (decisions 2026-12-15).
- **Tools:** prototypes: `python -m http.server 3301` in `docs/design`, then `/screens/<id>.html?theme=dark&view=phone`. Manual worktrees for agents live in `C:/dev/trackr-wt/wpN` (branches `m1/wpN`) because agent auto-worktrees trip on the folder's case; remove them after the merge.
- **In flight:** nothing uncommitted after the docs commit.
