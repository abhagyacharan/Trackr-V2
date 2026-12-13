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
