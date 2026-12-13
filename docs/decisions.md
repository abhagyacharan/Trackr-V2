# Decisions

Date, decision, reason. Newest last. Search this file for the area you are touching; do not read it whole.

- 2026-12-13 · **Depth is MVP, with a 3-week budget (first public version by 2027-01-03).** Real users and Google sign-in on a real host; payments later.
- 2026-12-13 · **PWA first, phone-first.** One codebase for iPhone and Android, no store reviews. Native apps are backlog.
- 2026-12-13 · **Hosting on an Oracle Always Free VM, not the home server.** Other people's health data should not depend on a house network; the VM is free and always on.
- 2026-12-13 · **Fitbit data comes through the Google Health API (cloud, Google OAuth).** The legacy Fitbit Web API was turned off in Nov 2026; the new API works from a server, so no native app is needed.
- 2026-12-13 · **Logging: quick log by default, full session optional.** Keeps V1's "log less" identity without losing lifters who log every set.
- 2026-12-13 · **AI generates splits during onboarding; no AI diet or coaching.** Users asked for split generation; hand-built splits stay possible.
- 2026-12-13 · **XP/levels, activity view and weight trend move to the backlog.** The full wishlist came to about 19 days of work against a 15-day budget; these serve the one job least.
- 2026-12-13 · ~~Google is the only sign-in method in MVP.~~ Replaced below.
- 2026-12-13 · **Budget cut to 2 weeks part-time (by 2026-12-27).** This is a side project before a bigger one; the maker works on it in free time.
- 2026-12-13 · **Email + password sign-in joins Google sign-in (replaces "Google only").** Verification and reset emails go through Resend. A Google account for Fitbit can be connected later from Settings. People without Google must be able to use the app.
- 2026-12-13 · **Fitbit in MVP = activity only (steps, active minutes, calories, distance), in Google testing mode.** All Health API data scopes are restricted, so no data type avoids verification; testing mode (100 accounts, 7-day tokens) covers the MVP. Sleep/HR wait for time.
- 2026-12-13 · **Activity and calories view moves back into MVP; readiness/recovery insights move out.** The view shows what Fitbit already computes, so it is cheap; the insights need sleep/HR.
- 2026-12-13 · **Split templates replace AI split generation in MVP. Confirmed by the maker.** About 2 days saved to make room for email sign-in within 2 weeks.
- 2026-12-13 · **Full set-by-set sessions move to the backlog.** Quick log serves the one job.
- 2026-12-13 · **Host on the existing Oracle Ampere VM**, shared with the portfolio and another app, in separate containers with memory limits and its own DB user.
- 2026-12-13 · **PR rule:** heaviest weight per rep count, plus estimated 1RM (Epley) only for sets of 12 reps or fewer.
- 2026-12-13 · **Ingress through the existing Cloudflare Tunnel** (cloudflared on the Oracle VM routes hostnames to local ports). Trackr gets its own hostname; no reverse proxy, no open ports.
- 2026-12-13 · **Splits are a rotation, not weekdays.** Today shows "next up", the day after the last day trained; a Change button does any other day; Add exercise logs anything; Rest entries count as taken after a full day without training. The maker skips days, and a weekday split shifts the whole plan when that happens.
- 2026-12-13 · **Any number of sets per exercise per day; one is enough.** Each tap of Log set saves one set, nothing is marked as warm-up, and charts use each day's best set. The maker's top set is sometimes heavy, sometimes high-rep, after warm-ups; one fixed "top set" could not hold that. Full sessions (start/finish, timer, set types) stay in the backlog.
- 2026-12-13 · **PR rule refined:** a PR beats the best weight at the same rep count, or sets a new best estimated 1RM (Epley, 12 reps or fewer). The first set at a rep count never done before sets a best silently, and an exercise's first session shows "First log". Counts heavy and high-rep top sets without flagging warm-ups.
- 2026-12-13 · **Logging works offline.** Sets and habit ticks save on the phone and sync later; the server re-checks PRs on sync. Gym signal is unreliable. Settings is read-only offline.
- 2026-12-13 · **Flows approved** (`docs/design/flows/`, screens 0a–9a), with the recommended answers to their open questions: no verify-before-use (banner instead); the log sheet fills from today's last set, else last session's best; weight step 2.5 kg / 5 lb everywhere; Progress lists lifts from the last 90 days with Show all; activity chart has a metric switch; test-list access requests by mailto.
- 2026-12-13 · **Stack = the kit defaults** (Next.js 16.5, Better Auth 1.7, Drizzle + Postgres, Zod 4, Tailwind 4, pnpm), nothing in the brief needs another. TypeScript version: whichever Next 16.5 supports (npm latest is 7.0; check at M0, fall back to 5.9).
- 2026-12-13 · **Passwords hashed with argon2id** (`@node-rs/argon2`, set in Better Auth's password hash/verify options). The brief promises argon2id; Better Auth's default is scrypt.
- 2026-12-13 · **Fitbit connection uses our own OAuth flow and table, not Better Auth's `account`.** The Fitbit Google account can differ from the sign-in one (or the user signed up with email), the tokens must be encrypted, and disconnect must delete synced data on its own.
- 2026-12-13 · **Offline: a service worker for the app shell (Serwist) plus an IndexedDB queue (`idb`) flushed to one `POST /api/sync` endpoint**, also when online. Extends the kit default ("service worker caches static files only") because logging must work without signal. One write path; client UUIDv7 ids make replays harmless.
- 2026-12-13 · **Weights stored as integer grams.** kg and lb both round-trip without float drift (135 lb → 61 235 g → 135 lb).
- 2026-12-13 · **Streak, next up, bests and charts are computed on read, not stored.** A user has hundreds of sets; stored copies would need recomputing after every edit anyway. PR flags are stored on `lift_set` (recomputed per exercise on edit/delete) so lists stay cheap.
- 2026-12-13 · **Fitbit sync by polling in MVP** (nightly per user at 03:00 local, plus on opening Activity after 1 h). The Health API has webhooks for steps and active minutes; they move to the backlog until the freshness spike says polling is not enough.
- 2026-12-13 · **Deploy is pull-based:** CI pushes an arm64 image to GHCR; a systemd timer on the VM pulls and restarts every 2 minutes. GitHub holds no key to the VM and no inbound port is needed.
- 2026-12-13 · **Charts are hand-written SVG components**, no chart library. Two chart kinds (a line, bars); a library would add about 100 KB to a phone app for them.
- 2026-12-13 · **System design approved, with no cuts.** CSV export, the 2c past-day sheet and the activity metric switch all stay. The estimate (about 14 days) fills the budget to 2026-12-27 with no slack; if a milestone runs over, those three are the first candidates to drop, and that is the maker's call.
- 2026-12-14 · **Design direction: B1 · Calibrated** (dark rubber, plate colours with one job each, Big Shoulders Display + Sofia Sans, the streak as a loaded bar, C's desktop layout). Picked by the maker over A (Logbook) and C (Turf); still to be compared with two fully different systems before freezing.
- 2026-12-14 · **Today: habits above the exercises, 2×2 with Show all; tabs as a floating island with a separate + button.** A long exercise list hid the habits below the fold.
- 2026-12-14 · **Log sheet shows only weight, reps and today's sets; a PR set turns red.** The maker found the "to beat" line, the PR sentence and last session confusing mid-set.
- 2026-12-14 · **Design system frozen: B1 · Calibrated** (`docs/design/DESIGN.md`, `docs/design/tokens.css`). Confirmed over D (Interval) and E (Pictogram); the blind test ranked it first for one-handed use between sets. Dark is the home theme. Four values were darkened at freeze to pass WCAG AA (dark PR fill, light PR, good, warning), and light-theme yellow fills get a 1 px edge.
