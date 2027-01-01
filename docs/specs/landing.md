# Landing page (0a Home) and the welcome step (0w Hi)

Status: 0w Hi and the first 0a Home merged 2026-12-18 (PR #37). 0a Home rebuilt 2026-12-29 on `feat/site-calibrated` (the maker gave free rein on the design), revised twice on 2027-01-01 from the maker's notes; design system `docs/design/site.md`. Launch checklist 4.1.

## What

1. **0a Home at `/`** for signed-out visitors: the website. It replaces the old 0a welcome column (`src/app/(auth)/page.tsx`). Signed-in visitors still go to `/today` (the proxy already does this).
2. **0w Hi** at `/onboarding/hi`: shown to a brand-new account before onboarding 0h, once.

## 0a Home

Sections, top to bottom: nav (logo, section links with a scroll spy, Sign in, Start free) · hero (the headline, two screens) · Logging, yellow (pick Push, Pull or Legs, then one of four lifts, then the log sheet; a gym signal switch; the words beside it say what the sheet is showing; only the newest record of the day keeps the PR) · PRs (three sets, each beating the last number, then red: a bench press chart marked by the app's PR rules) · Activity, blue (the Activity screen, the invite-only note, a night you can scrub, then a workout: Start activity to the summary with every set on the heart rate line) · Streak, green (the words, the app's streak card and habits beside them, and under both a week you can tap: Push, Pull, Legs, Rest, Upper, Lower, Rest; it fills in day by day when it comes on screen; on a computer the section is one screen, words and cards at the top, days at the bottom) · Your data (the title and four equal, squarish tiles, 2 × 2, on one screen from 900 px wide, all sized from the window's height; under that a plain list with lines between: export, no ads, unplug Fitbit, delete) · join panel · footer. Between the coloured sections the plates slide onto both ends of the bar, on wide screens only (from 1024 px); on phones and upright tablets the sections follow each other and the three sets play by themselves. The app's screens in the phones are pictures of the prototypes (`docs/design/screens/`: 3a `filled`, 3d `filled`), 390 × 844 at 2×, saved as 600 × 1298 WebP in each theme; take them again when a screen changes.

- **Demos** run on made-up data in the browser and save nothing. They use the app's components and PR rules, so they cannot promise what the app does not do.
- **Join card** keeps what the old 0a did: Continue with Google when Google is configured (else Sign up with email is the primary), Sign up with email (`/signup`), Sign in (`/signin`), `?next=` passed on, a Google error from `?error=` and the "account deleted" note from `?deleted=1` shown in the hero (once; no connection shows above the buttons), and the install hint (`InstallHint`: Chrome's prompt, iPhone steps, desktop "open it on your phone").
- **Links:** `/privacy`, `/terms`, Request access = `mailto:` the contact address /privacy shows (`contactEmail()`: `CONTACT_EMAIL`, else `FITBIT_ACCESS_CONTACT` when it is an email); hidden when there is none, portfolio `https://abhagyacharan.xyz`, source `https://github.com/abhagyacharan/Trackr-V2`.
- **Link previews:** `public/landing/preview.jpg` (1200 × 630, the hero in dark). Take it again when the hero changes. Its address comes from `BETTER_AUTH_URL` at request time.
- **Keyboard:** every demo works by keyboard; going back from the log sheet returns to the lift it was opened from.
- **Motion, the still page:** `docs/design/site.md`.

## 0w Hi

- `/onboarding/hi`: Trackr mark, "Hi <first name>" (first word of the account name; an email account's name is the address's local part, so it says "Hi there" when the name contains no letters or equals the local part), three lines on the steps ahead, one primary **Set up my training** to `/onboarding/about`, a small Sign out.
- Shown when the account is fresh: onboarding step is `about` and experience, goal and days per week are all unset. Every place that sends a user to their onboarding step (tabs layout, `/onboarding`, a later step that bounces back) sends a fresh account to `/onboarding/hi` instead. `/onboarding/about` itself stays reachable directly.
- A not-fresh account opening `/onboarding/hi` goes to its step (or Today).

## Build plan (2026-12-18, done)

### wp1: 0w Hi and the onboarding entry
Model: sonnet · Depends on: none
Files: `src/server/data/onboarding.ts` (add `onboardingPath`), its tests, `src/app/(app)/onboarding/hi/page.tsx`, `src/modules/onboarding/components/hi.tsx` (+ test), `src/app/(app)/(tabs)/layout.tsx`, `src/app/(app)/onboarding/page.tsx`, `src/app/(app)/onboarding/[step]/page.tsx`, `tests/e2e/auth.spec.ts`, `tests/e2e/m0-walking-skeleton.spec.ts`, `tests/e2e/onboarding.spec.ts`.
Contract: `onboardingPath(state: OnboardingState): string | null` (null when finished).

### wp2: 0a Home
Model: opus (orchestrator) · Depends on: none
Files: `src/app/(auth)/page.tsx` (removed), `src/app/(home)/**`, `src/modules/landing/**`, `public/landing/**`, `public/brand/**`, both `tokens.css`, `tests/e2e/smoke.spec.ts`, `tests/e2e/auth.spec.ts` (0a tests only, after wp1).
