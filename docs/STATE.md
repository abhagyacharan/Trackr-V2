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
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 merged 2026-12-17 (PR #23); M4 built and reviewed 2026-12-17 on `feat/m4-account-data` | milestones in CLAUDE.md (now: M4) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-17, M4 build session)

- **Done:** M3 pushed, CI green, merged by the maker (PR #23); not-checked issues #24–#26 filed. Explained how to set up Fitbit for the maker's trip (Google Cloud redirect URI, four VM variables, connect on the phone). M4 built with `/build` on `feat/m4-account-data` (spec `docs/specs/m4-account-data.md`): wp1 data, export (JSON, CSV zip with fflate), delete, preferences, `CONTACT_EMAIL` (Opus); wp2 4a complete, 4h, 4i (Sonnet); wp3 9a, /privacy, /terms, the 0a agree line (Opus). Review "fix first": 4i could keep the offline copy when something was queued, and /privacy left out sessions/IPs, the profile picture, Fitbit keys, the device copy, Cloudflare and Oracle; both fixed, with every cheap should-fix (decisions 2026-12-17). Browser-checked against the prototypes: 4a, 4h, 4i, 9a at phone (dark, light) and 4a, privacy at desktop. Checks: typecheck, lint, format, tokens, 919 unit + integration tests, full e2e 108 passed (10 skipped as designed).
- **Next:** push and open the PR (waiting for the maker), CI, merge. The maker: read /privacy and /terms (your name is on them); set `CONTACT_EMAIL` on the VM (or `FITBIT_ACCESS_CONTACT`); add `https://trackr.abhagyacharan.xyz/privacy` and `/terms` to Google Auth Platform → Branding. The M3 items for the Fitbit (redirect URI, four VM variables, connect on the phone). Then phone checks for M2–M4, M1 at the gym, then Launch (`/ship`).
- **Open:**
  - Not checked: downloads from the installed iOS PWA (blob + `a.download` in standalone Safari is known to be unreliable); 4i's full-screen sheet and focus order on a phone; the InstallHint "manual" text; global-error's theme after a real crash; 4h/4i at desktop in light.
  - A not-owned `/settings/split/<id>` (and `/onboarding/<step>`) shows 9a with status 200, because `loading.tsx` streams first; same answer as a missing id, nothing leaks. Predates M4.
  - 4a's Change password row has no chevron (it sends at once; the prototype draws one). Left as built.
  - Onboarding and the time-zone cookie still accept any Intl zone; only `updatePreferences` requires IANA spelling.
- **Tools:** `trackr-dev-fitbit` (app on 3002 with the fake Google); prototypes via `python -m http.server 3301` in `docs/design`; screenshot scripts in the session scratchpad are throwaway.
- **In flight:** `feat/m4-account-data`, not pushed. Agent worktrees under `.claude/worktrees/agent-*` (remove after the merge).
