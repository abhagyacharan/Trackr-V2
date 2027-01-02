# CLAUDE.md: Trackr V2

> Kept short on purpose: every session and every subagent reads this file. Rules and current state only; the why goes in `docs/decisions.md`, history in git. Target: under 200 lines.

## Now

- **Phase:** see `docs/STATE.md` (phase table and the last session's handoff note). Read it first.
- **Milestone:** Launch (`/ship`), steps left in `docs/STATE.md` and `docs/launch-checklist.md`. M8 Workouts merged 2027-01-01 (PR #45), live (spec `docs/specs/m8-workouts.md`); renaming and a fuller summary built 2027-01-02 on `feat/rename-and-summary`; left: a real workout on the phone with the Fitbit Air (#43, #44). M7 Insights merged 2026-12-18 (PR #41), live; left: the phone checks (#39, #40). The website (0a Home at `/`) and 0w Hi merged 2026-12-18 (PR #37); rebuilt 2026-12-29 as a 3D barbell that scrolling loads and revised 2027-01-01 (with new sign-up and sign-in pages), merged 2027-01-01 (PR #42) (spec `docs/specs/landing.md`, design `docs/design/site.md`); left: the S24 Ultra check (#38). M6 Sleep and heart merged 2026-12-18 (PR #36), live and checked by the maker with the Fitbit Air (sleep and numbers match Google's app); left: #34 (a withdrawn scope), #35 (TalkBack). M3's Fitbit check passed on the phone 2026-12-18 (Fitbit Air; numbers still to compare after a full day). M5 Polish merged 2026-12-17 (PR #32); left: haptics, sheet slide and fade felt on the S24 Ultra. M4 account and data merged 2026-12-17 (PR #27); left: the maker reads /privacy and /terms, `CONTACT_EMAIL` on the VM, both pages on Google's branding page, the phone checks (#28, #29). M3 merged 2026-12-17 (PR #23); left: Google Cloud setup and VM env, the freshness spike, the maker's Fitbit on the phone. M2 merged 2026-12-16 (PR #15), check on the phone left. M1 merged 2026-12-15 (PR #14), check at the gym left. M0 done 2026-12-15.
- **Open:** system design approved 2026-12-13 (`docs/architecture.md`); design system frozen 2026-12-14 (B1 · Calibrated, `docs/design/DESIGN.md` + `tokens.css`); screens approved 2026-12-14 (`docs/design/screens/index.html`); M0 live 2026-12-14; the VM's one Cloudflare tunnel `oracle` serves every app there (decisions 2026-12-14). The 14-day budget has no slack. Spikes: `spikes/README.md`. Not-checked items are GitHub issues labelled `not-checked`.
- **Phone:** the maker's phone is a Samsung Galaxy S24 Ultra (Chrome, installed PWA); every "checked on the real phone" step runs there. iPhone stays supported for other users.
- **Live at:** https://trackr.abhagyacharan.xyz (Oracle VM `~/trackr`, compose project `trackr`, app on `127.0.0.1:3100`; deploys on every green build of `main`).

## What this is

A phone-first gym tracker (PWA) for people who lift: logging a lift takes seconds, and Trackr shows whether you are getting stronger and why, next to how active you have been (Fitbit steps, active minutes, calories, distance, and since M6 sleep, resting heart rate and HRV, via the Google Health API). V2 of a single-user app from early 2026, rebuilt for everyone with email or Google sign-in. Brief: `docs/brief.md`. Non-goals are listed there; do not build them.

## How we work

1. Start: read this file and `docs/STATE.md`. Search `docs/decisions.md` for the area you are about to touch; do not read it whole. For code questions ask the graph first: `graphify def X`, `callers X`, `importers X`, `tests X` give `file:line`; `graphify query "..."` for how a feature spans files. No `graphify-out/`? Build it with `graphify update .` (code only, no AI, seconds).
2. **Screens before code.** UI work follows an approved screen prototype (`docs/design/screens/`) and the tokens in `docs/design/DESIGN.md`. No colour, font, radius or shadow that is not a token. If there is no screen, say so and ask (or run `/screens`). **Components come from a library first** (shadcn/ui, Base UI, Animate UI, Dice UI, ...), restyled to tokens: `docs/design/components.md` says the source of each; add a row there before building one, and write our own only where it says so. The UI matters as much as the logic: check every changed screen in a browser next to its prototype.
3. **Change requests:** a new idea goes to `docs/backlog.md` (date, one line). It enters the current milestone only if the user says what leaves it, or it starts the next milestone. Say this when an idea arrives mid-milestone. A chat message is not approval of scope.
4. **Plan before big changes**: list the files you will touch. Features across layers use `/build`; small fixes stay in one session.
5. **Feedback lists** (several tweaks in one message): write them as a checklist, do them one by one, one commit each.
6. Check current docs before using a library API you are not sure of. Do not add a dependency without saying why.
7. When something is ambiguous, ask. Record decisions in `docs/decisions.md` (date, decision, reason; newest last).
8. Before saying done: run the checks below and report the real result. Say what you could not check.
9. Keep this file true: update "Now" when a milestone moves, and the sections below when a rule, command or env var changes.
10. **End of session:** overwrite the handoff note in `docs/STATE.md` (done, next, open questions, files in flight) so the next session starts without this one's context.

## Stack

Versions in `package.json` are the source of truth (exact pins; npm latest on 2026-12-13 noted here).

- **App:** Next.js 16.5 (App Router), React 19, TypeScript strict. `middleware` is `proxy` in Next 16. Read `node_modules/next/dist/docs/` before using an API.
- **UI:** Tailwind 4, shadcn/ui (Radix), Base UI Drawer for sheets, Motion, NumberFlow, Lucide icons, Sonner toasts. Charts are our own small SVG components (no chart library).
- **Data:** PostgreSQL, Drizzle ORM + drizzle-kit, `postgres` driver. Composite FKs on `(id, user_id)`; `timestamptz`; `date` for floating days.
- **Auth:** Better Auth 1.7: email + password (argon2id via `@node-rs/argon2`), Google sign-in, DB sessions, DB rate limits, email verification.
- **Fitbit:** Google Health API v4 through our own OAuth code flow (PKCE), tokens AES-256-GCM encrypted. Not through Better Auth.
- **Website (`/`):** three.js for the plates and the bar, loaded only there (`docs/design/site.md`).
- **Offline:** Serwist (`@serwist/next`) service worker for the app shell; `idb` for the IndexedDB cache and mutation queue; all logging writes go through `POST /api/sync`.
- **Validation:** Zod 4 at every boundary; one env module that fails fast.
- **Dates:** date-fns 4 + `@date-fns/tz`; floating dates in the profile's time zone.
- **Email:** Resend over `fetch`; in-memory outbox in dev and tests.
- **Tests:** Vitest against a real Postgres (`trackr_test`), Playwright + axe.
- **Jobs:** a tick in `instrumentation.ts` every 60 s with row claims.
- **Deploy:** Docker Compose on the Oracle A1 VM (arm64): db, migrate (one-shot), app on 127.0.0.1, backup; Cloudflare Tunnel; image from GitHub Actions to GHCR, pulled by a timer on the VM.
- **CI:** GitHub Actions: typecheck, lint, format, unit + integration with a Postgres service, e2e smoke, gitleaks.
- **Package manager:** pnpm, exact versions.

## Rules that must never break

- Every data function and server action takes the signed-in `userId` and filters by it. Never trust an id from the client without an ownership check. An integration test proves user B cannot read or change user A's data.
- Validate every input at the boundary with Zod. Server actions return `{ ok: true, data } | { ok: false, error }`.
- Weights are integer grams (`weight_g`); never floats in the database. Money, when it comes, in integer minor units. Dates the user picks are floating (`date`) and read in the profile's time zone.
- Logging writes (sets, habit ticks, day choice, activities) go only through `POST /api/sync`, are idempotent by client-made UUIDv7 ids, and the server recomputes PR flags; the client's PR badge is a preview.
- No secrets in git (gitleaks runs in CI). `.env.example` lists every variable, with no values.
- Fitbit data and email addresses are sensitive: never log them or send them to an outside service other than the one they came from. Google tokens are encrypted at rest and never exported. Disconnecting Google deletes every `activity_day`, `health_day` and `workout_heart` row.
- Request only the Health API scopes `googlehealth.activity_and_fitness.readonly` (required), `googlehealth.sleep.readonly` and `googlehealth.health_metrics_and_measurements.readonly` (both optional at consent; decisions 2026-12-18). A new scope is a decision (restricted scopes need verification and CASA).
- A not-owned id answers exactly like a missing one (404, screen 9a).

## Definition of done

Works at phone width and desktop, in each theme; empty, loading and error states; keyboard reachable; validated and ownership-checked; tests for the logic; CI green (including e2e smoke); **checked on the real phone** for anything touched with a thumb; README or decisions updated if behaviour or setup changed.

## Commands

```
pnpm dev
pnpm typecheck && pnpm lint && pnpm format:check && pnpm check:tokens && pnpm test   # before every commit
                                   # check:tokens also fails on spacing classes the token scale does not define
pnpm test:e2e                      # builds and starts on E2E_PORT (default 3100); needs pnpm db:up
pnpm db:up | db:generate | db:migrate | db:seed   # dev Postgres on 127.0.0.1:5434
pnpm format
graphify update .                  # rebuild the code graph (graphify-out/, gitignored; .graphifyignore keeps prototypes out)
```

`pnpm test` runs the unit and integration projects; integration needs `TEST_DATABASE_URL` (a database other than `DATABASE_URL`). The kit page `/dev/kit` (dev only) shows every component.

Keep this list equal to `package.json`.

## Where things live

```
src/app/          routes
src/modules/<m>/  one folder per module: components, actions, schema (Zod), pure logic with tests
src/server/       server-only code: db, auth, env, data functions (all take userId), google/ (Health OAuth, client, sync, token cipher), jobs/ (the 60 s tick)
src/components/   UI kit (ui/), app shell (shell/), icons, LoadedBar: tokens only
src/lib/          client-safe helpers: auth-client, auth-errors, safe-next, cn
drizzle/          generated migrations (pnpm db:generate), run in production by scripts/migrate.mjs
deploy/           compose.yaml for the VM, backup image, systemd timer; docs/runbook.md says how
tests/e2e/        Playwright; helpers.ts gives each test its own client IP (rate limits are per IP)
tests/fake-google/  a fake Google (OAuth, token, Health API) for integration tests, e2e and the `trackr-dev-fitbit` launch entry (scripts/dev-fitbit.mjs, app on 3002)
docs/brief.md  docs/backlog.md  docs/decisions.md
docs/specs/       one spec per feature, opening with a Status line
docs/design/      DESIGN.md + tokens.css, site.md (the website's own rules), components.md (source of every component), flows/, directions/, screens/ (HTML prototypes), prompts/
docs/STATE.md     phase table and the last session's handoff note
docs/architecture.md  system diagram, data model, contracts
```

## Milestones

| #   | Milestone        | Exit criteria                                                                                                       | Status |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------- | ------ |
| M0  | Walking skeleton | email + Google sign-in (0a–0g) and the 1a Today shell live over HTTPS on the tunnel; deploy on push; CI with gitleaks; nightly encrypted backup off the VM + one practice restore; installed on the maker's iPhone with Google sign-in tested there (the maker's phone is now a Samsung Galaxy S24 Ultra: redo on it, decisions 2026-12-17); memory limits set from `docker stats`; Health API spike answered | [x]    |
| M1  | Core loop        | onboarding 0h–0k, split rotation + next up, exercises, the built-in exercise catalogue (about 150, with muscle groups) and 1d Log an exercise (Today, Recent, muscle chips, search, Create; moved from M0, decisions 2026-12-14), Today 1a–1f, log sheet with PRs, offline queue + sync; e2e: sign up → onboard → log a set → PR shows, and a set logged offline syncs; checked on phone at the gym | [ ]    |
| M2  | Progress, habits | 2a–2c, streak, habits (4d + ticks on 1a), exercises list 4e; e2e: log over two days → chart and streak; checked on phone | [ ]    |
| M3  | Activity         | 3a, 4f, 4g, Fitbit connect, nightly + on-open sync, reconnect after expiry, freshness spike done; e2e with a faked Health API; maker's Fitbit connected on the phone | [ ]    |
| M4  | Account and data | 4a complete, export 4h (JSON + CSV), delete account 4i, 9a, privacy and terms pages; e2e: export then delete; user B cannot read user A (integration test) | [ ]    |
| M5  | Polish           | haptics (setting in 4a), log sheet slides up every time, data fades in over skeletons, muscle subgroups in 1d, 4c and 1e, the best set of day 1 is a PR; e2e: subgroup chips and the day-1 PR; haptics felt on the phone | [ ]    |
| M6  | Sleep and heart  | sleep, resting heart rate and HRV synced with two more Health API scopes (optional at consent); 3a section, chart and day card; 4f, 4g, export, delete and privacy cover them; e2e with the faked Health API; checked on the phone with the Fitbit Air | [x]    |
| M7  | Insights         | Ready to train on 1a (last night's sleep, HRV and resting HR against your 30-day normal); why a lift stalled and sleep vs that lift on 2b; not-enough-data states; works without Fitbit where it can; e2e with the faked Health API; checked on the phone | [ ]    |
| M8  | Workouts         | start an activity (3b), train with a rest clock (3c), a summary that joins heart rate with the sets logged and compares with last time (3d, 3e), 3a tidy-up; works offline and survives a restart; user B cannot read user A; e2e with the faked Health API; checked at the gym on the phone | [ ]    |
| L   | Launch           | `/ship` checklist done                                                                                              | [ ]    |

## Commits

Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`), one topic each. Small fixes straight to `main` after the checks pass; each `/build` run on a branch with a PR.

## Environment variables

See `.env.example` (every variable, with a comment). The env is checked when the server starts (`src/instrumentation.ts`) and optional features log whether they are on. An `https` `BETTER_AUTH_URL` requires `RESEND_API_KEY` and `EMAIL_FROM` and refuses `ENABLE_DEV_OUTBOX` (dev/e2e only: serves emails at `/api/dev/outbox`) and the `GOOGLE_OAUTH_URL` / `GOOGLE_TOKEN_URL` / `GOOGLE_HEALTH_API_URL` overrides (dev/e2e only: the fake Google). The Fitbit tick runs only when Health is configured and `DISABLE_JOBS` is not `1`. `/privacy` names the contact `CONTACT_EMAIL` (else `FITBIT_ACCESS_CONTACT` when it is an email); on https without one the server logs a warning. On the VM: `deploy/env.example`, which adds `POSTGRES_*`, `TRACKR_TAG` (image tag; a SHA pins a version) and the backup variables.
