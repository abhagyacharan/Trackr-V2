# Spec: M4 account and data

> **Status:** approved 2026-12-17; built on `feat/m4-account-data` (wp1–wp3), reviewed and fixed 2026-12-17 (decisions 2026-12-17). Waiting for the push, CI and the maker's read of /privacy and /terms.

## Goal

A user sees and changes everything about their account in one place (4a), takes all their data with them (4h), and deletes the account for good (4i). Bad links and crashes land on one honest page (9a). `/privacy` and `/terms` exist, so 0a can say "By continuing you agree" and Google's consent screen has something to link to.

Exit criteria (CLAUDE.md, M4): 4a complete, export 4h (JSON + CSV), delete account 4i, 9a, privacy and terms pages; e2e: export then delete; user B cannot read user A (integration test).

Follows: `docs/architecture.md` (data model "Deleted with account" and "Exported" columns, routes `/settings` `/privacy` `/terms`, 9a, `GET /api/export`, actions `updatePreferences` and `deleteAccount`), flows `docs/design/flows/04-settings.md`, screens 4a, 4h, 4i, 9a (`docs/design/screens/`), 0a state "Account deleted" (already built).

## Where M3 left things (2026-12-17)

- 4a has Your plan (Split, Habits, Exercises), Connections (Google and Fitbit) and Sign out. No account card, preferences, data rows, delete or version.
- Every user-owned table cascades from `user` (`onDelete: 'cascade'`); `google_connection` and `activity_day` included. No migration is expected.
- 0a already shows the "Account deleted" note on `/?deleted=1`. Its "By continuing you agree" line is hidden until `/privacy` and `/terms` exist (decisions 2026-12-14).
- `notFound()` is called for missing or not-owned ids, but there is no `not-found.tsx`, so Next's default 404 shows. The offline 9a page exists (`/offline`).
- Sign-out already wipes the offline data (`clearOfflineData` in `src/modules/offline/clear.ts`).
- Better Auth's reset link also works for a Google-only user: resetting creates a password (`resetCredentialPassword`).
- Backups: nightly, encrypted, deleted by the bucket's 30-day lifecycle rule (runbook A).

## Decided at the start of M4 (2026-12-17, the maker)

1. `/privacy` and `/terms` name **Bhagya Charan Aela** as the person running Trackr; the contact address comes from a new optional env var `CONTACT_EMAIL` (falls back to `FITBIT_ACCESS_CONTACT`; never in git).
2. The two pages are plain reading pages in the signed-out look of 0a, tokens only; no prototype.
3. CSV export is a zip made with **fflate** (about 8 KB, no dependencies). A PDF report goes to the backlog.
4. 4i asks only for the typed email, as drawn (signed-in session, 3 an hour).

Decided by the orchestrator (recorded in decisions at the end):

- `deleteAccount` returns `{ ok: true, data: { redirectTo: '/?deleted=1' } }` instead of redirecting on the server, so the client can wipe IndexedDB (`clearOfflineData`) first and then `location.replace`. architecture.md is updated to match.
- The Change password row reads **Set a password** for a Google-only account; both send the reset link (`requestPasswordReset`).
- The version line reads `Trackr 2.0.0 · <first 7 of GIT_SHA>` (`dev` locally); `package.json` version becomes `2.0.0`.
- Changing the time zone moves an active Fitbit connection's `next_sync_at` to the next 03:00 in the new zone.

## In scope

### 1. Data and server (wp1)

- `getSettings(userId)`: account (email, verified, sign-in methods, created), profile (units, time zone, days per week), counts (sets, days logged, Fitbit days, habits, exercises, split days).
- `updatePreferences`: validates, saves, revalidates the screens that show units, targets or dates.
- Export: one function builds the user's whole data set; JSON is that object, CSV is one file per table zipped. Never tokens, never another user's rows, never the password hash or sessions.
- `deleteAccount`: email must match (trimmed, case-insensitive). Revoke the Health token at Google (best effort: a failure is logged without data and does not stop the delete), delete the `user` row in one transaction (everything cascades), clear the auth cookies, then send the confirmation email (best effort).
- Email `accountDeletedMessage()`; env `CONTACT_EMAIL`.
- Integration tests: user B can neither export nor change nor delete anything of user A's; after B deletes, A's rows are all still there and no row with B's id is left in any table.

### 2. Settings screens (wp2)

- **4a complete** (every state in the prototype: filled, saving a preference, error toast with Retry, offline read-only, email not confirmed): account card (initial, email, sign-in methods, confirmed or "Not confirmed · Resend link"), Training (Units kg/lb, Gym days per week stepper 1–7, Time zone row opening the onboarding `TimeZoneSheet`), Your plan (as now), Connections (as now), Your data and account (Install app, Export your data, Change password / Set a password, Privacy policy, Terms), Sign out and Delete account, version line. Desktop: the account card sits in the left panel, the list in the 680 px column.
- **Install app** opens the 1f install hint as it does on Today (or says "Already installed" when running standalone).
- **4h Export sheet** (default, preparing, ready, error): JSON or CSV; Included list with the user's counts; Download fetches `/api/export`, saves the file under the name the server gives, then shows name and size.
- **4i Delete account** (default, email mismatch, match, working, error): full-screen on phone, dialog on desktop; counts; Export first opens 4h; Delete forever is enabled only when the email matches; on success wipe offline data and go to `/?deleted=1`.

### 3. 9a and legal pages (wp3)

- **9a** as drawn: not found (404) for unknown URLs and for `notFound()` (same page for "not yours" and "not there"; signed in → Go to Today, signed out → Go to Trackr), server error (500, Try again) as the root error boundary and `global-error`. The offline page stays as built.
- **`/privacy` and `/terms`**, public, readable signed in or out. Privacy follows Google's API Services User Data Policy, including the Limited Use statement. Facts to state (and nothing beyond them): what is stored (account, lifts, habits, preferences; Fitbit steps, active minutes, calories, distance per day only while connected); why (to show them to the user); where (a server Trackr runs on Oracle Cloud; encrypted nightly backups kept 30 days); who else sees it (no one; Resend sends the emails; Google supplies the Fitbit data and the sign-in); no ads, no selling, no AI training, no transfer of Google data except as the user asks; disconnect deletes Fitbit data; delete account deletes everything at once, backups age out in 30 days; export any time; contact address; the rights under India's DPDP Act, 2023 (was UK GDPR; decisions 2027-01-02). Terms: free, as is, no warranty, not medical advice, one account per person, the maker may end accounts that abuse the service, governing law India (was England and Wales). Each page has a "Last updated" date.
- 0a: the "By continuing you agree to the Terms and Privacy policy" line returns, linking both.

## Frozen contracts

```ts
// src/server/data/settings.ts
export type SignInMethod = 'google' | 'password';
export type SettingsDto = {
  account: { email: string; name: string; emailVerified: boolean; methods: SignInMethod[]; createdAt: string };
  profile: { units: 'kg' | 'lb'; timeZone: string; daysPerWeek: number | null };
  counts: { sets: number; daysLogged: number; fitbitDays: number; habits: number; exercises: number; splitDays: number };
};
export async function getSettings(userId: string): Promise<SettingsDto>;

// src/server/data/export.ts
export const EXPORT_VERSION = 1;
export type ExportData = {
  version: 1; exportedAt: string;
  account: { email: string; name: string; emailVerified: boolean; methods: SignInMethod[]; createdAt: string };
  profile: Record<string, unknown>;        // every profile column except user_id, camelCase
  exercises: Record<string, unknown>[];
  split: { days: (Record<string, unknown> & { exerciseIds: string[] })[] };
  workoutDays: Record<string, unknown>[];
  sets: Record<string, unknown>[];          // weightG as stored, plus weightKg
  habits: (Record<string, unknown> & { ticks: string[] })[];
  activityDays: Record<string, unknown>[];
  googleConnection: { status: string; connectedAt: string; lastSyncedAt: string | null } | null;
};
export async function buildExport(userId: string): Promise<ExportData>;
export function exportCsvZip(data: ExportData): Uint8Array;
// zip entries: account.csv profile.csv exercises.csv split_days.csv split_day_exercises.csv
//   workout_days.csv sets.csv habits.csv habit_ticks.csv activity_days.csv google_connection.csv
// snake_case headers; RFC 4180 quoting; a cell starting with = + - @ is prefixed with ' (CSV injection)

// src/server/data/account.ts
export async function deleteUserAccount(userId: string): Promise<{ email: string }>;

// src/modules/settings/actions.ts ('use server', through guarded)
updatePreferences(input: { units?: 'kg' | 'lb'; timeZone?: string; daysPerWeek?: number /* 1..7 */ })
  : Promise<Result<SettingsDto['profile']>>;           // at least one field; IANA zone checked
deleteAccount(input: { confirmEmail: string }): Promise<Result<{ redirectTo: '/?deleted=1' }>>;
// mismatch → { ok: false, error: "That isn't this account's email." }; limiter 3 / hour / user

// GET /api/export?format=json|csv  (src/app/api/export/route.ts)
// 200 + Content-Disposition: attachment; filename="trackr-export-YYYY-MM-DD.json|.zip" (date in the profile's zone)
// 400 bad format, 401 signed out, 429 after 5 / hour / user; Cache-Control: no-store

// src/server/email/templates.ts
export function accountDeletedMessage(): { subject: string; text: string; html: string };

// env: CONTACT_EMAIL optional (email); contactEmail() in src/server/env.ts returns CONTACT_EMAIL ?? FITBIT_ACCESS_CONTACT ?? null
```

## Out of scope

Changing the email address; changing the password with the old one in the app (the reset link covers it); a PDF report (backlog); undoing a delete; cookie banner (only strictly necessary cookies: the session, the time-zone cookie, and short-lived ones during Google sign-in and the Fitbit connection); offline changes to preferences (backlog 2026-12-17).

## Open (for the maker, not blocking the build)

- Set `CONTACT_EMAIL` on the VM (or rely on `FITBIT_ACCESS_CONTACT`).
- Put `https://trackr.abhagyacharan.xyz/privacy` and `/terms` on the Google Auth Platform branding page.

## Build plan

Order: wp1 alone, committed; then wp2 and wp3 at the same time in worktrees. I write the e2e (export then delete), run the review and the browser checks, and write the docs.

### wp1: data, export, delete, preferences

Model: opus (deletion, export completeness, security)
Depends on: none
Files: `src/server/data/settings.ts`, `src/server/data/export.ts`, `src/server/data/account.ts` (+ tests), `src/modules/settings/actions.ts`, `src/modules/settings/schema.ts` (+ tests), `src/app/api/export/route.ts` (+ test), `src/server/email/templates.ts`, `src/server/env.ts`, `.env.example`, `deploy/env.example`, `deploy/compose.yaml` (pass `CONTACT_EMAIL`), `package.json` + `pnpm-lock.yaml` (fflate, version 2.0.0), `src/server/google/sync.ts` only if a helper is needed for the time-zone move.
Contracts: provides all of "Frozen contracts".
Done when: integration tests prove export completeness (every user table appears; no token, hash or session; another user's rows never), the CSV injection guard, the zip opens (unzip it in the test), delete removes every row of the user and none of another user's, a failing Google revoke still deletes, the 3/hour and 5/hour limits, preferences validation and the `next_sync_at` move; checks pass.
Out of scope: any UI.

### wp2: 4a, 4h, 4i

Model: sonnet
Depends on: wp1
Files: `src/app/(app)/(tabs)/settings/page.tsx`, `src/app/(app)/(tabs)/settings/loading.tsx`, `src/modules/settings/components/**` (new), `src/modules/settings/sign-out-button.tsx`, `src/components/icons*` (new icons only), `docs/design/components.md` (rows for new components), `src/app/dev/kit/**` (kit entries).
Contracts: uses `getSettings`, `getGoogleConnection`, `updatePreferences`, `deleteAccount`, `/api/export`, `TimeZoneSheet`, `InstallHint` pieces (read-only import; ask before changing them), `clearOfflineData`, `requestPasswordReset`, `sendVerificationEmail`.
Done when: every state of 4a, 4h and 4i in the prototypes exists, tokens only, keyboard reachable; component tests for the email match, the format choice, preparing/ready/error, the offline read-only state, Set a password vs Change password; checks pass.
Out of scope: server code, 9a, legal pages.

### wp3: 9a, /privacy, /terms, 0a line

Model: opus (the legal text needs judgement)
Depends on: wp1 (for `contactEmail()`)
Files: `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/(legal)/**` (new group: layout, privacy, terms), `src/modules/legal/**` (new), `src/modules/auth/components/welcome-actions.tsx` (the agree line), `src/proxy.ts` only to let `/privacy` and `/terms` through signed out, and tests for each.
Contracts: uses `contactEmail()`, `getUser()`.
Done when: an unknown URL and a not-owned `/progress/<id>` show the same 9a (test asserts identical body), signed-out variant links to `/`, a thrown error shows the 500 state with Try again, `/privacy` and `/terms` render signed out with the facts above and nothing else, 0a shows the agree line; checks pass.
Out of scope: settings screens, server data.
