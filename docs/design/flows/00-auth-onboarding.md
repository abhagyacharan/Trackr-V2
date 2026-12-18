# Flows: sign-up, sign-in and onboarding (area 0)

> **Status:** approved 2026-12-13. Screens: `docs/design/screens/` (ids below). Navigation model and tap counts: `README.md`.

## Actors and entry points

| Actor                      | Arrives by                                      | Lands on                                                |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| Signed out                 | shared link, typed address, the portfolio       | 0a Home (the landing page)                              |
| Signed out                 | home-screen icon (session expired)              | 0d Sign in, then back where they were                   |
| Signed in, not onboarded   | any URL                                         | the onboarding step they left (0h to 0k)                |
| Anyone                     | verification email link                         | 0g Email verified                                       |
| Anyone                     | password reset email link                       | 0f Set new password                                     |

## Rules this area follows

- Two ways in: **Continue with Google** (sign-in scopes only: email and profile) and **email + password**. Connecting Fitbit is a separate step in Settings or Activity (area 3), never part of sign-in.
- Email accounts can use the app at once. A banner on Today asks them to verify until they do. Verification and reset links come from Resend, are single-use and expire (verify 24 h, reset 1 h).
- A Google sign-in with the email of an existing **verified** email account signs into that account. An unverified one is not linked: 0a says to sign in with the password (decisions 2026-12-14, security).
- Password rules: at least 10 characters, checked against a breached-password list. Errors never say whether an email exists, except on sign-up ("An account with this email exists: sign in or reset your password").
- Onboarding is four short steps, saved after each step, with Back on each. Closing the app resumes at the same step.
- The template step suggests one from days per week: 2–3 Full body, 4 Upper/Lower, 5–6 PPL. Templates include Rest entries (PPL: Push, Pull, Legs, Rest). "Start empty" is allowed.

## Flow 1: sign up and sign in

Taps to a new account: **Google 2 to 3** (Continue with Google, pick account, maybe Allow); **email 3 plus typing** (Sign up, fields, Create account).

```mermaid
flowchart TD
  L[/"Link or typed address"/] --> W["0a Home (landing)"]
  W -->|Continue with Google| G[/"Google account chooser"/]
  G -->|"cancel / deny"| WE["0a error: Google sign-in was cancelled"]
  G -->|ok| NA{"new account?"}
  NA -->|yes| HI["0w Hi<br/>(once)"] -->|Set up my training| OB["0h About you<br/>(onboarding)"]
  NA -->|"no, onboarded"| T["1a Today"]
  W -->|Sign up with email| SU["0b Sign up"]
  SU -->|Create account| SV{"valid and email free?"}
  SV -->|"no"| SUE["0b error under field"]
  SV -->|yes| EM[/"Verification email (Resend)"/]
  EM --> HI
  W -->|Sign in| SI["0d Sign in"]
  SI -->|Sign in| SC{"right password?"}
  SC -->|no| SIE["0d error: email or password is wrong<br/>(slowed after 5 tries)"]
  SC -->|"yes, not onboarded"| OB
  SC -->|yes| T
```

## Flow 2: verify email and reset password

```mermaid
flowchart TD
  EM[/"Verification email"/] -->|tap link| VK{"link valid?"}
  VK -->|yes| VG["0g Email verified"] -->|Continue| T["1a Today"]
  VK -->|"expired / used"| VX["0g expired: Send a new link"]
  VX -->|tap| EM
  SI["0d Sign in"] -->|Forgot password?| FP["0e Forgot password"]
  ST["4a Settings: Change password"] --> RS
  FP -->|Send link| RS[/"Reset email (sent only if the account exists)"/]
  RS --> CE["0c Check your email"]
  CE -->|tap link in email| RK{"link valid?"}
  RK -->|yes| NP["0f Set new password"]
  RK -->|"expired / used"| NPX["0f expired: Send a new link"]
  NPX --> FP
  NP -->|"Save (signs out other devices)"| T
```

## Flow 3: onboarding

Taps from a new account to Today: **5 to 7** (choices on each step, Next × 3, Start).

```mermaid
flowchart TD
  OB["0h About you<br/>experience, goal"] -->|Next| WK["0i Your week<br/>days per week, kg/lb, time zone"]
  WK -->|Next| TP["0j Pick a split<br/>suggested one first"]
  WK -->|Back| OB
  TP -->|"pick template / Start empty"| YS["0k Your split<br/>days in order, exercises"]
  TP -->|Back| WK
  YS -->|"rename day, add/remove exercise, add Rest, reorder"| YS
  YS -->|Back| TP
  YS -->|Start training| T["1a Today<br/>Day 1, then 1f Install hint"]
  YS -->|"offline / save error"| YE["0k error: Couldn't save, Try again"]
  YE --> YS
```

## Screen inventory

| Id  | Name             | Purpose                                         | Get there                                                 | Primary action             | Secondary actions                                 | States                                                                                          | Data shown                                                                                                                                                                                                               | Phone / desktop notes                                                                                       |
| --- | ---------------- | ----------------------------------------------- | --------------------------------------------------------- | -------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| 0a  | Home (landing)   | Say what Trackr is, why and how, and let people in (replaces Welcome, 2026-12-18) | `/` signed out, sign out, account deleted, the portfolio, link previews | Continue with Google | Sign up with email, Sign in, Install, Request Fitbit access, Privacy, Terms, GitHub | default (Install button), iPhone Safari (Add to Home Screen steps), Google cancelled error, account deleted note, offline ("Needs a connection") | concept Chalk & Iron: a pinned hero where a halftone barbell loads a plate per week as you scroll; the gym clock showing a PR land; how it works in three steps beside real screens (0j, 1b PR, 2b); the Fitbit night in plate blue (hypnogram, sleep, resting HR, HRV, steps; invite-only line); four data vows from the privacy policy; start card with sign-up and install; footer with a live gym clock and the cut-off wordmark | phone: one long column; desktop: headline left and barbell right, a pinned phone beside the steps; a responsive page, not a fixed frame |
| 0b  | Sign up          | Make an email account                           | Sign up on 0a, link on 0d                                 | Create account             | Continue with Google, Sign in                     | empty, typing, field errors (bad email, short or breached password), email taken, submitting, offline | email, password (show/hide), password rule hint                                                                                                                                                                          | phone: email keyboard, autofill hints (`new-password`)                                                       |
| 0c  | Check your email | Tell them where the link went                   | after 0e                                                  | Open mail app (phone)      | Resend (after 60 s), Back to sign in              | sent, resent, rate limited                                                                      | the email address the link went to, link expiry (1 h)                                                                                                                                                                    |                                                                                                             |
| 0d  | Sign in          | Get back into an account                        | Sign in on 0a, expired session                            | Sign in                    | Continue with Google, Forgot password?, Sign up   | empty, wrong email or password, slowed down (too many tries), submitting, offline                | email, password                                                                                                                                                                                                          | autofill hints (`current-password`); returns to the page that asked for sign-in                               |
| 0e  | Forgot password  | Ask for a reset link                            | Forgot password? on 0d, expired link on 0f                | Send link                  | Back                                              | empty, invalid email, sending                                                                   | email field                                                                                                                                                                                                              |                                                                                                             |
| 0f  | Set new password | Choose a new password from the email link       | reset email link (`/reset?token=…`)                       | Save                       |                                                   | valid link, expired or used link (Send a new link), field errors, saving                        | new password (show/hide), rule hint                                                                                                                                                                                      | signs the user in on save and signs out every other device                                                  |
| 0g  | Email verified   | Confirm the address                             | verification email link (`/verify?token=…`)               | Continue                   | Send a new link (expired)                         | verified, already verified, expired or used                                                     | the verified email                                                                                                                                                                                                       |                                                                                                             |
| 0w  | Hi               | Say hello before the onboarding form            | right after a new account is made (Google or email), once | Set up my training (to 0h) | Sign out                                          | with a name (Google), no name ("Hi there"), long name                                           | first name; the three steps ahead (how you train, pick a split, log your first set)                                                                                                                                      | phone: button at the bottom; desktop: centred column                                                        |
| 0h  | About you        | Learn experience and goal (they pick the split suggestion) | new account, resume                               | Next                       |                                                   | empty (Next disabled), chosen, saving, error                                                     | step 1 of 4; experience: New to lifting / Coming back / Lifting regularly; goal: Get stronger / Build muscle / Stay fit                                                                                                    | phone: big tappable choices, Next at the bottom                                                             |
| 0i  | Your week        | Days per week, units, time zone                  | Next on 0h                                                | Next                       | Back                                              | filled (time zone detected), saving, error                                                       | step 2 of 4; days per week 1–7 (this is the weekly streak target); kg / lb; time zone (detected, changeable)                                                                                                             |                                                                                                             |
| 0j  | Pick a split     | Start from a template                           | Next on 0i                                                | pick a template            | Start empty, Back                                 | suggested template first, loading                                                                | step 3 of 4; templates: Full body (A, B, Rest), Upper/Lower (Upper, Lower, Rest), PPL (Push, Pull, Legs, Rest), Bro split (Chest, Back, Shoulders, Arms, Legs, Rest), each with day count and a preview of exercises       |                                                                                                             |
| 0k  | Your split       | Make the template yours                         | pick on 0j                                                | Start training             | rename day, add / remove / reorder days and exercises, add Rest, Back | filled from template, empty (Start empty: "Add your first day"), saving, error (offline) | step 4 of 4; days in order: name, exercises in order (name); Rest entries; total days in the rotation                                                                                                                     | the same editor as 4b/4c, in one page; reorder by drag handle, with Move up/down for keyboard                 |

## Decided (2026-12-13)

1. Email accounts do not have to verify before logging. A banner on Today asks until they do, so the first gym visit is not blocked by an inbox.
2. Still a spike, not a decision: whether the iPhone PWA can finish Google sign-in inside the installed app (M0, brief: risky unknowns). If it bounces to Safari, 0a on an installed iPhone shows "Sign in with email" first.
