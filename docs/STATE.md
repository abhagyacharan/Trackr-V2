# State: Trackr V2

> Read this first in every session. The **Handoff** section is overwritten at the end of each session (git has the history). Under about 60 lines.

**Depth:** MVP · **Budget:** first public version by 2026-12-27 (part-time) · **Live at:** not deployed

## Phases

| # | Phase | Status | Output |
|---|---|---|---|
| 1 | Scope | done 2026-12-13 | `docs/brief.md` |
| 2 | Flows | done 2026-12-13 | `docs/design/flows/` |
| 3 | System design | done 2026-12-13 | `docs/architecture.md` |
| 4 | Design system | done 2026-12-14 (B1 · Calibrated) | `docs/design/DESIGN.md` |
| 5 | Screens | not started | `docs/design/screens/` |
| 6 | Build | not started | milestones in CLAUDE.md (now: M0) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-14, design-system session)

- **Done:**
  - System design approved and committed with no cuts (`6312746`).
  - Design system frozen as **B1 · Calibrated**: `docs/design/DESIGN.md` (rules, contrast table, layout, do and don't, history) and `docs/design/tokens.css`. The reference specimen is `docs/design/directions/b1.html`, with screenshots in `directions/shots/b1-*.png`.
  - Three rounds of directions, two blind tests. Page: https://claude.ai/artifact/G9NBqzNKcDhJrsb1migZY8
  - Flows changed 2026-12-14:
    - 1a: habits above the exercises, 2×2 with Show all; HABITS and WORKOUT headings; a floating tab island with a separate + button.
    - 1b: weight, reps and today's sets only; the PR set turns red.
- **Next:**
  - `/screens`: every screen in the inventory in B1, starting with 1a and 1b, which the specimen already shows.
  - The maker runs `spikes/health-api/`.
- **Open:** TypeScript 7 vs Next 16.5 (check at M0).
- **Tools:** screenshots come from headless Chrome: `chrome --headless=new --screenshot=… --window-size=390,844 "file:///…/b1.html?view=phone-dark"` (views: phone-light/dark, sheet-light/dark, desktop, desktop-dark, tokens-light/dark).
- **In flight:** everything since `6312746` is uncommitted: the DESIGN.md, tokens.css, directions/ and flow changes.
