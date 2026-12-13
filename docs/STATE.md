# State: Trackr V2

> Read this first in every session. The **Handoff** section is overwritten at the end of each session (git has the history). Under about 60 lines.

**Depth:** MVP · **Budget:** first public version by 2026-12-27 (part-time) · **Live at:** not deployed

## Phases

| # | Phase | Status | Output |
|---|---|---|---|
| 1 | Scope | done 2026-12-13 | `docs/brief.md` |
| 2 | Flows | done 2026-12-13 | `docs/design/flows/` |
| 3 | System design | next | `docs/architecture.md` |
| 4 | Design system | not started | `docs/design/DESIGN.md` |
| 5 | Screens | not started | `docs/design/screens/` |
| 6 | Build | not started | milestones in CLAUDE.md (now: M0) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-13, flows session)

- **Done:** flows approved. `docs/design/flows/`: README (navigation model, tap counts, global states) and one file per area (0 auth/onboarding, 1 Today/log, 2 progress, 3 activity, 4 settings + 9 errors); 30 screen ids, 0a to 9a, each with states and exact data shown. Decisions logged (rotation splits, several sets a day, PR rule, offline logging, open-question answers); brief updated to match. Review page: https://claude.ai/artifact/95LbDatv1SSRLmpkGAS6Gg (rebuild with `node docs/design/flows/build-review.mjs docs/design/flows`, then republish).
- **Next:** `/system-design`. The "Data shown" columns are the input to the data model. Inputs that matter: rotation split (ordered days incl. Rest; next-up rule in `01-today-log.md`), sets per exercise per day, PR rule, offline queue (service worker + local store, server re-check), Fitbit sync (nightly + on open after 1 h, first sync 30 days).
- **Open:** spike only: Google sign-in inside the installed iPhone PWA (M0).
- **In flight:** nothing committed yet (docs, CLAUDE.md, .claude/, .impeccable/ are untracked).
