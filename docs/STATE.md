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
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 built and reviewed 2026-12-17 on `feat/m3-activity` | milestones in CLAUDE.md (now: M3) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-17, M3 build session)

- **Done:** PR #22 (instant tabs, offline Settings pages) merged by the maker first. M3 built with `/build` on `feat/m3-activity` (spec and plan: `docs/specs/m3-activity.md`): wp1 data, migration 0003, token cipher, rollup parsing, `GET /api/activity` (Opus); wp2 Health OAuth (PKCE), callback, sync, 60 s tick, `POST /api/activity/sync`, disconnect, the fake Google (Opus); wp3 3a with every state, bar chart, offline cache (Opus); wp4 4f, 4g, the 4a row, the 1a reconnect banner, the Activity tab dot (Sonnet). Review verdict "fix first": the must-fix (an incremental sync skipped the days between the last sync and yesterday) and every should-fix fixed (decisions 2026-12-17). Browser-checked against the prototypes: 3a connect, filled and expired, 4f, 4g, 1a banner and the tab dot (phone dark); 3a connect and filled, 4f (desktop dark and light), 4g (desktop light). Checks: typecheck, lint, format, tokens, 777 unit + integration tests, full e2e 104 passed (10 skipped as designed).
- **Next:** push and open the PR (waiting for the maker's go-ahead), CI, merge. The maker: in Google Cloud add the redirect URIs `https://trackr.abhagyacharan.xyz/api/google/callback` and `http://localhost:3000/api/google/callback` to the Health OAuth client; on the VM set `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`, `TOKEN_ENC_KEY` (`openssl rand -base64 32`) and `FITBIT_ACCESS_CONTACT`; connect the Fitbit on the phone; run the freshness spike (`spikes/health-api/`) after a phone sync. Then M2/M3 phone checks and M1 at the gym; then M4.
- **Open:**
  - Not checked: a real Google consent and token refresh (only the fake); whether the identity response has `healthUserId` at the top level and whether `dailyRollUp` pages; MODERATE/VIGOROUS level names in a real response (only LIGHT seen; other names would read 0 active minutes); the real phone; 4f/4g/1a in light on the phone; reduced motion; keyboard and screen reader on the bar chart on a device.
  - The 4f buttons sit a little closer to the list than the prototype on desktop; the 4g title is the app's sheet header size. Both left as they are.
  - Sign-up in e2e still calls Have I Been Pwned: the first e2e run after a server start failed twice this session with "Failed to check password", the rerun passed.
  - Playwright's headless Chromium had lost `icudtl.dat` (disk was full last session); `pnpm exec playwright install --force chromium-headless-shell` fixed it.
- **Tools:** `trackr-dev-fitbit` in `.claude/launch.json` runs the app on 3002 with the fake Google on 3299 (connect works without a real account). Prototypes: `python -m http.server 3301` in `docs/design`. Desktop screenshots with a Playwright script at 1280 (the pane is too narrow); on desktop width use `button:visible` locators for onboarding. Run e2e from PowerShell (`pnpm exec playwright test <file>`, no `--`).
- **In flight:** `feat/m3-activity`, not pushed. Agent worktrees under `.claude/worktrees/agent-*` (remove after the merge).
