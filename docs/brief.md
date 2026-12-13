# Trackr V2: brief

> **Status:** approved 2026-12-13. One page. Changing anything here is a decision (log it in `docs/decisions.md`).

## Depth and budget

MVP. First public version in 14 days (by 2026-12-27), built part-time (evenings and weekends) alongside a bigger project. A new idea joins only if something of the same size leaves.

## Who and when

People who lift, starting with the maker, who is coming back to the gym after months away. They open Trackr on their phone at the gym, between sets or right after a lift, to log the number and see whether they are getting stronger.

## The one job

Logging a lift takes seconds, and Trackr shows whether you are getting stronger, next to how active you have been (Fitbit steps, active minutes and calories).

## Facts only this product has

- V1 was built by one developer for himself in early 2026. It ran on his home server and he was its only user.
- V1's whole idea was "Log less. Progress more.": log the number you beat, not every set. The date stamps itself.
- V1 spoke in lime (#C8F04D) on near-black, Space Grotesk, hard borders and hard offset shadows. It was an Android APK.
- The maker stopped using it when he stopped going to the gym. V2 starts as his comeback, the week his first Fitbit arrives.
- V1's streak forgave rest days: hit your weekly target and the streak survives the week.

## The core loop

1. Open the app. Today's split is already on screen.
2. Tap an exercise and enter weight × reps. One set is enough; log more if you like (changed 2026-12-13, see decisions).
3. A PR flags itself. The streak and habits update.
4. On the activity screen: steps, active minutes and calories from Fitbit, with gym days marked.

## Platforms

Phone-first installable web app (PWA), with iPhone and Android from one codebase. Desktop works but is not designed for. Native apps come later, if the PWA earns them.

## Money

Free in MVP. Subscriptions later. The code keeps a `plan` field on the user so paid features can be gated without a migration.

## Data and trust

Fitbit activity data and email addresses are the sensitive data. Each user sees only their own data. Passwords are hashed (argon2id) and Google tokens are encrypted at rest. A user can export everything (JSON/CSV), disconnect Google (which deletes synced Fitbit data) and delete their account. The privacy policy follows Google's API data policy. Backups are encrypted, nightly, and kept off the machine (Oracle object storage).

## Hosting

The maker's existing Oracle Always Free Ampere VM (Ubuntu 24.04, 2 OCPU, 12 GB), shared with his portfolio and one other app. Trackr runs in its own containers, with its own Postgres database and user, reached through the existing Cloudflare Tunnel (cloudflared on the VM): a new public hostname on his domain routes to Trackr's local port. No ports open on the VM. Deploys come from GitHub on push.

## First public version (milestone list in CLAUDE.md)

- Sign-in: email + password (verification email and password reset through Resend) and Google sign-in
- Onboarding: experience, goal, days per week, kg/lb, time zone, then pick a split template (Full body, Upper/Lower, PPL, Bro split). The template is editable.
- Splits as a rotation (Today shows the day after the last one trained; change the day or add any exercise) and custom exercises (changed from "by weekday" 2026-12-13, see decisions)
- Quick log (weight × reps, one set or several per exercise per day), auto-dated in the user's time zone, working offline
- Automatic PRs (heaviest weight per rep count, plus estimated 1RM for sets of 12 reps or fewer) and a progress chart per lift
- A forgiving weekly streak, and daily habits (creatine, protein, …)
- Settings → Connect Google (Fitbit): daily sync of steps, active minutes, calories and distance; an activity screen with gym days marked
- Data export, Google disconnect, account delete

## Not now (backlog)

See `docs/backlog.md`. The main items: AI-generated splits, sleep/heart-rate/HRV and the readiness and recovery insights, full set-by-set sessions, XP and levels, the weight trend, payments, native apps.

## Non-goals

- No social feed, friends or followers.
- No nutrition or calorie logging. A habit can say "protein", but there is no food diary.
- No AI diet plans or AI coaching chat.

## Risky unknowns (spike early)

- **Google Health API in testing mode (M0).** The Health API's data scopes, activity included, are classified as restricted, so going public needs Google verification plus a yearly CASA security assessment. MVP runs in testing mode: at most 100 allow-listed Google accounts, and refresh tokens that expire after 7 days (weekly reconnect). Spike: create the Cloud project, request only the activity scopes, connect the maker's Fitbit, and confirm the 7-day expiry and how the app shows "reconnect".
- **Fitbit data freshness (M2, the day the Fitbit arrives).** How soon after a phone sync do today's steps appear in the API? Can we subscribe to changes, or must we poll?
- **PWA on iPhone (M0).** Install flow, and Google sign-in inside the installed app. Test on a real phone.
- **Shared VM (M0).** Trackr must not starve the portfolio or the other app: memory limits on the containers, and a separate DB user.

## Success in 30 days

The maker logs every gym session in Trackr V2 for 3 weeks straight with his Fitbit connected, and at least 5 other people sign up and log a week of training.
