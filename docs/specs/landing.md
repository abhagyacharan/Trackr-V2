# Landing page (0a Home) and the welcome step (0w Hi)

Status: building 2026-12-18 on `feat/landing-welcome`. Approved by the maker 2026-12-18 (prototypes `docs/design/screens/0a-home.html` and `0w-hi.html`). Launch checklist 4.1.

## What

1. **0a Home at `/`** for signed-out visitors: the Chalk & Iron page. It replaces the old 0a welcome column (`src/app/(auth)/page.tsx`). Signed-in visitors still go to `/today` (the proxy already does this).
2. **0w Hi** at `/onboarding/hi`: shown to a brand-new account before onboarding 0h, once.

## 0a Home

Sections, top to bottom, as in the prototype: fixed nav (logo, section links with a scroll spy, Sign in, Start free) · hero (halftone barbell that loads four plates as you scroll, week tally) · PR clock · How it works (four steps, pinned phone on desktop) · Fitbit (text, invite-only panel, one screen, hypnogram) · Your data (four vows, Privacy policy, Terms) · Start (pitch and join card) · footer (gym clock, links, giant wordmark with a barbell, reveal under the page).

- **Screens are images**, not frames: `public/landing/<screen>-<theme>.webp`, captured from the prototypes at 390 × 844 with made-up data, one per theme, shown by `[data-theme]`. No real person's data.
- **Join card** keeps what the old 0a did: Continue with Google when Google is configured (else Sign up with email is the primary), Sign up with email (`/signup`), Sign in (`/signin`), `?next=` passed on, a Google error from `?error=` and the "account deleted" note from `?deleted=1` shown in the hero (once; no connection shows above the buttons), and the install hint (`InstallHint`: Chrome's prompt, iPhone steps, desktop "open it on your phone").
- **Links:** `/privacy`, `/terms`, Request access = `mailto:` the contact address /privacy shows (`contactEmail()`: `CONTACT_EMAIL`, else `FITBIT_ACCESS_CONTACT` when it is an email); hidden when there is none, portfolio `https://abhagyacharan.xyz`, source `https://github.com/abhagyacharan/Trackr-V2`.
- **Motion:** as the prototype's header comment says; reduced motion draws every end state and moves nothing. WebGL with a 2D canvas fallback.
- **Phones and small tablets (below 1024 px, 2026-12-26)** have a layout of their own, not the desktop one stacked: hero 270vh with the barbell in three-quarter view and Start free only in the hero until it is gone; each How it works step is a card that fits one screen, its phone cropped to the part the text is about (the log sheet and sleep scroll into place); the sleep chart is redrawn for the width; section gaps are fixed sizes; Start free lands on the join card. The prototype shows the old phone layout: the code is the reference below 1024 px.
- **Tokens:** the LED housing colours become tokens (`--led-*`, theme-independent, marketing only). White on plate blue uses `--on-act` mixed with transparent.

## 0w Hi

- `/onboarding/hi`: Trackr mark, "Hi <first name>" (first word of the account name; an email account's name is the address's local part, so it says "Hi there" when the name contains no letters or equals the local part), three lines on the steps ahead, one primary **Set up my training** to `/onboarding/about`, a small Sign out.
- Shown when the account is fresh: onboarding step is `about` and experience, goal and days per week are all unset. Every place that sends a user to their onboarding step (tabs layout, `/onboarding`, a later step that bounces back) sends a fresh account to `/onboarding/hi` instead. `/onboarding/about` itself stays reachable directly.
- A not-fresh account opening `/onboarding/hi` goes to its step (or Today).

## Build plan

### wp1: 0w Hi and the onboarding entry
Model: sonnet · Depends on: none
Files: `src/server/data/onboarding.ts` (add `onboardingPath`), its tests, `src/app/(app)/onboarding/hi/page.tsx`, `src/modules/onboarding/components/hi.tsx` (+ test), `src/app/(app)/(tabs)/layout.tsx`, `src/app/(app)/onboarding/page.tsx`, `src/app/(app)/onboarding/[step]/page.tsx`, `tests/e2e/auth.spec.ts`, `tests/e2e/m0-walking-skeleton.spec.ts`, `tests/e2e/onboarding.spec.ts`.
Contract: `onboardingPath(state: OnboardingState): string | null` (null when finished).

### wp2: 0a Home
Model: opus (orchestrator) · Depends on: none
Files: `src/app/(auth)/page.tsx` (removed), `src/app/(home)/**`, `src/modules/landing/**`, `public/landing/**`, `public/brand/**`, both `tokens.css`, `tests/e2e/smoke.spec.ts`, `tests/e2e/auth.spec.ts` (0a tests only, after wp1).
