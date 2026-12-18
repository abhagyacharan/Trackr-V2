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
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 merged 2026-12-17 (PR #23); M4 merged 2026-12-17 (PR #27); M5 merged 2026-12-17 (PR #32); M6 merged 2026-12-18 (PR #36), live and checked with the Fitbit Air; M7 Insights built 2026-12-18 on `feat/m7-insights`; next: M7 PR, then Launch (`/ship`) | milestones in CLAUDE.md (now: M7) |
| 7 | Ship | started 2026-12-18 (checklist written; outside steps with the maker) | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-18, M7 build session)

- **Done:** M6 merged and checked by the maker. M7 Insights built with `/build` on `feat/m7-insights` (worktree `C:/dev/trackr-m7`; spec `docs/specs/m7-insights.md`; screens 1a, 1g, 2a, 2b approved, review page `docs/design/m7-review.html`): wp1 pure logic `src/modules/insights/` (Opus); wp2 data and offline, `src/server/data/insights.ts`, `ready` on Today, `insights` on the lift, `stalledSince` on 2a, `fetchedAt` (Sonnet); wp3 Ready card and 1g sheet (Opus); wp4 2b notes and the 2a chip (Sonnet). Review "fix first": Today now syncs once when Ready is waiting; any PR kind stops a stall; Ready follows the grants; no extra serial queries; history pages skip insights; one-decimal sleep percents. e2e `tests/e2e/m7-insights.spec.ts`. Browser-checked 1a, 1g, 2a, 2b against the prototypes at phone and desktop, both themes.
- **Next:** the maker approves pushing; open the M7 PR; CI; the maker merges. Then Launch (`/ship`).
- **Open:**
  - Not checked: #39 (Ready with the real Fitbit Air in the morning), #40 (the S24 Ultra and TalkBack).
  - M6: Google's real 403 body for a withdrawn scope (#34); TalkBack on the chips (#35).
  - Earlier: haptics, sheet slide and fade felt on the S24; M3/M4 VM steps.
- **Tools:** `trackr-dev-fitbit` on 3002 (fake Google on 3299) from the main checkout; to run another worktree, `pnpm --dir <worktree> exec node scripts/dev-fitbit.mjs`. Test databases `trackr_m7_test`, `trackr_m7wp2_test` can be dropped after the merge.
