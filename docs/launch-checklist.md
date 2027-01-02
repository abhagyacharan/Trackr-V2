# Launch checklist: Trackr V2

> **Status:** started 2026-12-18 (`/ship`). Ordered by waiting time first, then by dependency. Tick a line only when its check has passed.
> Runbooks used: `.claude/skills/ship/runbooks/` `hosting-oracle-free.md`, `auth-and-email.md`, `launch-checklist.md`. No payments in the MVP (brief: free), so neither payments runbook applies.

## Launch decisions (2026-12-18, the maker)

- **Sign-up is open to anyone** (email + password, Google).
- **Fitbit stays in Google's Testing mode:** at most 100 people, added by hand as test users (they ask on 3a), weekly reconnect. Restricted-scope verification and the yearly CASA assessment (about $500–$4,500 a year at an approved lab, per Google's Health API verification page; 2–6 weeks) go to the backlog.
- **Email verification stays a banner**, not a gate (decisions 2026-12-13): no payments or paid APIs to abuse; Google linking already needs a verified address.
- **Google sign-in moves to a project of its own** (step 1). A Google Cloud project in Testing lets only its test users sign in. The current `Trackr` project holds the Restricted Health scopes, so it cannot go to Production without verification. A second project, `Trackr Sign-in`, with only `openid email profile`, can be published to Production without Google review. The Health client stays in `Trackr`, in Testing. The env already keeps the two clients apart (`GOOGLE_CLIENT_*` and `GOOGLE_HEALTH_CLIENT_*`), so this needs no code.

## 1. Outside waits: start now (the maker)

| # | Step | Who | Waits | How we verify | Status |
|---|---|---|---|---|---|
| 1.1 | Verify `abhagyacharan.xyz` in Google Search Console (DNS TXT at Cloudflare) | maker | minutes to a day | Search Console shows "Ownership verified" | [x] done for an earlier project (TXT record already at Cloudflare); it must be the Google account that owns the Cloud projects |
| 1.2 | New Google Cloud project `Trackr Sign-in`: Branding (home page, `/privacy`, `/terms`, authorised domain), scopes `openid email profile` only, web client with the live redirect URI, **Publish app** to Production; submit branding verification | maker | branding review a few days **(check)** | a Google account that is not a test user signs in on the live site; Branding page shows "verified" | [x] published 2027-01-02; the maker signed in with an account that was never a test user. Branding verification: not confirmed |
| 1.3 | Put the new client's ID and secret in the VM's `.env` as `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, `docker compose up -d` | maker | none | same as 1.2; existing Google users still sign in (Better Auth matches on email) | [x] 2027-01-02: the live site uses the new client; the maker's own account still signs in |
| 1.4 | `Trackr` (Health) project: privacy and terms URLs on Branding, Testing kept; keep the test-user list as the access list | maker | none | 3a Request access → maker adds the address → that person connects | [ ] |
| 1.5 | Resend sending domain verified | maker | done | real verification email arrived | [x] |

## 2. Code and config (Claude)

| # | Step | Who | How we verify | Status |
|---|---|---|---|---|
| 2.1 | Test (`src/server/deploy-env.test.ts`): every variable the app reads reaches the app container in `deploy/compose.yaml` and is listed in `deploy/env.example` (or is named as dev/test-only) | Claude | `pnpm test` | [ ] |
| 2.2 | Backup heartbeat: optional `BACKUP_PING_URL` (Healthchecks.io), pinged on success and `/fail` on failure, so a stopped or failing backup emails the maker | Claude | `backup.sh` run against stubs pings `<url>` on success and `<url>/fail` on failure, nothing without the URL (2026-12-18); https from the image's busybox `wget` is checked on the VM in 3.4 | [x] |
| 2.3 | Link previews: Open Graph and X card title and description (no URL or image yet); the image follows the public page (4.1) | Claude | the page `<head>` on the live site; a preview in a chat app | [ ] |
| 2.4 | Already in place, checked 2026-12-18: env validated at start with a feature log; health route checks the DB; security headers (frame-ancestors, nosniff, Referrer-Policy, HSTS); gitleaks over full history; `pnpm audit --prod` clean; rate limits on auth routes keyed on `cf-connecting-ip`; agree line on sign-up; `/privacy`, `/terms`; export and delete; 9a not-found; migrations one-shot; nightly encrypted off-site backup | Claude | read in code and CI | [x] |
| 2.5 | Not applicable: payments, webhooks, owner limits and admin view (no paid features or AI), outbound user-supplied URLs | — | — | n/a |

## 3. On the VM and in dashboards (the maker, one at a time with Claude)

| # | Step | Who | Waits | How we verify | Status |
|---|---|---|---|---|---|
| 3.1 | `CONTACT_EMAIL` in the VM's `.env` (M4 leftover) | maker | none | `/privacy` shows it; no warning in `docker compose logs trackr-app` | [x] 2027-01-02: `CONTACT_EMAIL` is empty on the VM and not needed: `FITBIT_ACCESS_CONTACT` is an email, `/privacy` and `/terms` show it, and the log says "contact address on" |
| 3.2 | Read `/privacy` and `/terms` once as the person they speak for (M4 leftover) | maker | none | maker says yes or lists changes | [x] 2027-01-02: approved by the maker, now under Indian law |
| 3.3 | Uptime alert: a free monitor (UptimeRobot or Better Stack) on `https://trackr.abhagyacharan.xyz/api/health`, 5 min, email | maker | none | stop the app for 6 min, the email arrives, start it again | [ ] |
| 3.4 | Backup heartbeat (after 2.2): a Healthchecks.io check, daily, grace 2 h; its URL in `.env` as `BACKUP_PING_URL` | maker | one night | the check is green the morning after | [ ] 2027-01-02: URL set on the VM, the missing line added to its `compose.yaml`, a backup run by hand and the ping answered OK; left: green after the 02:30 UTC run |
| 3.5 | Real client IP behind the tunnel (#5): six fast wrong sign-ins from the phone on mobile data are limited; the laptop on Wi-Fi still signs in | maker + Claude | none | 429 on the phone only | [ ] |
| 3.6 | Practice restore on the VM (runbook B9) | maker | done | row counts matched | [x] |

## 4. The public page and the portfolio (decide, then `/screens`)

| # | Step | Who | How we verify | Status |
|---|---|---|---|---|
| 4.1 | A signed-out page that says what Trackr is, with real screenshots, Install and Sign up; it is also what the portfolio links to and what link previews show | maker decides, then `/screens`, then Claude | approved prototype (Chalk & Iron, 0a Home + 0w Hi); built in PR #37; phone check #38 | [ ] live since 2026-12-18 (PR #37); phone layout rebuilt 2026-12-26; whole page rebuilt 2026-12-29 (`feat/site-calibrated`, waits for its PR), with a link preview image; left: the maker looks on the S24 Ultra (#38) |
| 4.2 | Portfolio entry for Trackr (on the portfolio site, its own repo) linking to 4.1 | maker / its own session | live on the portfolio | [x] live at https://abhagyacharan.xyz/projects/trackr (seen 2026-12-26) |

## 5. Real-phone checks before strangers (the maker, S24 Ultra)

Open `not-checked` issues that touch what a new user sees first. Each closes when checked.

- [ ] #31 install the PWA and Google sign-in on the S24 Ultra
- [ ] #13 auth screens 0a–0g, both themes
- [ ] #2 Google sign-in end to end (redo after 1.3)
- [ ] #29 settings screens; #28 export download from the installed app
- [ ] #38 the website on the phone (new phone layout, 2026-12-26)
- [ ] #39 the Ready card in the morning with the Fitbit Air; #40 M7 insights and TalkBack
- [ ] #26 activity screens; #35 sleep and heart screens and TalkBack
- [ ] #16 M2 on the phone; M1 gym check (CLAUDE.md "Now")

Can wait until after launch: #30 (9a with status 200 under a `loading.tsx`; same page and body as a missing id, so nothing leaks), #8 least-privilege Postgres role, #9 pin Postgres by digest, #10, #11, #12, #17–#21, #24, #25, #34.

## 6. Launch and after

- [ ] Add the first five people (their Google addresses as Health test users if they have a Fitbit)
- [ ] Watch sign-ups, errors (`docker compose logs trackr-app`) and the Fitbit tick for the first week
- [ ] Run `/retro` on the launch
