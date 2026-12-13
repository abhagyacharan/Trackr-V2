# State: Trackr V2

> Read this first in every session. The **Handoff** section is overwritten at the end of each session (git has the history). Under about 60 lines.

**Depth:** MVP · **Budget:** first public version by 2026-12-27 (part-time) · **Live at:** not deployed

## Phases

| # | Phase | Status | Output |
|---|---|---|---|
| 1 | Scope | done 2026-12-13 | `docs/brief.md` |
| 2 | Flows | done 2026-12-13 | `docs/design/flows/` |
| 3 | System design | done 2026-12-13 | `docs/architecture.md` |
| 4 | Design system | not started | `docs/design/DESIGN.md` |
| 5 | Screens | not started | `docs/design/screens/` |
| 6 | Build | not started | milestones in CLAUDE.md (now: M0) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-13, system-design session)

- **Done:** flows approved (`3670a6f`). System design approved 2026-12-13 with no cuts: `docs/architecture.md` (system diagram, data model, rules, routes, endpoints incl. `/api/sync` mutations, server actions, jobs, integrations, env vars), README with the diagram, `docs/design/prompts/system-design.md`, CLAUDE.md stack/rules/milestones M0–M4, decisions + 1 backlog item. Review page: https://claude.ai/artifact/Xe1o1jSn5ZegrVcqXetomq.
- **Next:** `/design-system`. In parallel the maker runs `spikes/health-api/` (needs his Google Cloud project and Fitbit) and pastes the output.
- **Open:** budget is about 14 days against 14 with no slack; CSV export, 2c past-day sheet and the activity metric switch stay (maker's call), first to drop if a milestone runs over. TypeScript 7 vs Next 16.5 (check at M0).
- **In flight:** nothing uncommitted after the system-design commit.
