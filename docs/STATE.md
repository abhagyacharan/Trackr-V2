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
| 5 | Screens | done 2026-12-14 (approved) | `docs/design/screens/` |
| 6 | Build | next: M0 | milestones in CLAUDE.md (now: M0) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-14, screens session)

- **Done:**
  - Every inventory screen and state drawn in B1, phone and desktop: `docs/design/screens/<id>-<name>.html` (0a–9a). Shared parts are in `_base.css` (tokens only), `_app.js` (icons, sample data, shells), `_auth.js`, `_charts.js` and `_kit.js` (state switcher, theme, view). Each file's first comment holds its motion and notes.
  - Canvas: `docs/design/screens/index.html`, every screen as a live frame with a state picker, theme and view switches, and the flows under each area.
  - Automated check (`_check.html`: overflow, clipping, 44 px targets, WCAG AA) passes on every screen × state × theme × width. The only exception is one inline mailto link on 4f.
  - Blind test on the core loop, run twice. Round 2 read it as "see what you did last time, beat it, and don't break the streak". Fixes between rounds: PR chip says PR, a "Trained today" check replaces the lock, set count, log-sheet copy.
  - Decisions logged in `decisions.md` (2026-12-14, screens).
- **Next:** `/build` M0 (walking skeleton). Specs and work packages point at screens by id. The maker runs `spikes/health-api/`.
- **Approved:** the maker approved all screens on 2026-12-14. Then, at the maker's request, 1d was redrawn as **Log an exercise**, with Today, Recent, muscle chips, search and a built-in library (about 150). 1e gained an optional muscle group. Both are in M0 (see `decisions.md`, CLAUDE.md milestones, `architecture.md` exercise catalogue).
- **Open:**
  - Font sizes: the frozen specimen uses px sizes that are not tokens (row numbers 28, dial 76, set chips 20, tab labels 11, day letters 12, chart text 12). Proposal: add number and label size tokens to `tokens.css` at M0.
  - The Fitbit access-request address in 3a/4f is a placeholder (`access@trackr.example`).
  - The phone has no "Skip a day and it waits for you" line; only desktop shows it.
  - The catalogue's ~150 exercises (names, muscle, type) still need writing at M0; the screens use a 46-exercise sample.
  - TypeScript 7 vs Next 16.5 (check at M0).
- **Tools:** serve `docs/design` over http (`python -m http.server 8765 --bind 127.0.0.1` from `docs/design`), then open `screens/index.html` or `screens/_check.html?only=1a,1b`. A screen alone takes `?state=&theme=dark|light&view=phone|desktop&bare=1`.
- **In flight:** `docs/design/screens/` and these doc edits are not committed yet.
