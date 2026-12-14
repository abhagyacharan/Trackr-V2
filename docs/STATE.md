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
| 6 | Build | M0 merged and live 2026-12-14; left: nightly backup check, B10, C1 | milestones in CLAUDE.md (now: M0) |
| 7 | Ship | not started | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2026-12-14, M0 build session)

- **Done:** M0 built with `/build` on `feat/m0-walking-skeleton` (spec and plan: `docs/specs/m0-walking-skeleton.md`). Packages: wp1 scaffold, wp2 auth and data (Opus), wp3 UI kit and shell, wp4 auth screens 0a–0g, wp5 Today shell 1a + tab pages, wp6 Docker/compose/backup/CI. Reviewed; every must-fix and most should-fix items fixed. Local checks: typecheck, lint, format, tokens, 148 unit + integration tests, 52 e2e. Screens compared with the prototypes by screenshot (11 pairs).
- **Next:** push the branch and open the PR (CI has never run: the first run is the real check of the workflows); merge; then the maker runs `docs/runbook.md` (VM, GHCR public, Cloudflare hostname, Google client, Resend domain, backups, practice restore, `docker stats`, iPhone install + Google sign-in, Health API spike). Then M1.
- **Open:**
  - Have I Been Pwned fails closed: if it is down, sign-up and reset show "Something went wrong" (and CI e2e calls it for real). Keep, or let sign-up through when it cannot be reached? The maker's call.
  - Better Auth hides a failed reset email, so 0c says "on its way" even if Resend refused it.
  - The app connects as the Postgres container's superuser (a container only Trackr uses); a separate least-privilege role is not done.
  - `postgres:17-alpine` is not pinned by digest, so the deploy timer can restart the DB on a minor release.
  - Not checked: Google sign-in end to end, real Resend delivery, the arm64 image and argon2 in it, Cloudflare's `cf-connecting-ip`, CI on GitHub, anything on a real phone.
- **Tools:** `pnpm db:up` (Postgres on 5434; 5432/5433 are other projects). `test-results/compare/compare.mjs` (gitignored) puts app screens next to prototypes; needs `pnpm dev` on 3000 and `python -m http.server 8765` in `docs/design`.
- **In flight:** nothing uncommitted on the branch; agent worktrees under `.claude/worktrees/` can be removed.
