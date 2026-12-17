# Spec: M3 activity (Fitbit through the Google Health API)

> **Status:** approved 2026-12-17; built on `feat/m3-activity` (wp1–wp4), reviewed and fixed 2026-12-17 (decisions 2026-12-17). Waiting for the push, CI, the maker's Google Cloud setup and the check on the phone.

## Goal

A user connects the Google account their Fitbit uses and sees how active they have been next to their gym days (3a). Settings shows and manages the connection (4f, 4g). Every 7 days, Testing mode ends access: Today (1a banner), the Activity tab (dot) and 4a ask the user to reconnect, and the synced data stays.

Exit criteria (CLAUDE.md, M3): 3a, 4f, 4g, Fitbit connect, nightly + on-open sync, reconnect after expiry, freshness spike done; e2e with a faked Health API; the maker's Fitbit connected on the phone.

Specs this follows: `docs/architecture.md` (`google_connection`, `activity_day`, routes `/activity`, `/settings/google`, endpoints `/api/google/connect|callback`, `/api/activity/sync`, action `disconnectGoogle`, jobs `fitbit.*`, Health API row), flows `docs/design/flows/03-activity.md` and `04-settings.md` (4f, 4g), screens `3a`, `4f`, `4g`, `4a` (Connections row), `1a` (Fitbit banner), decisions 2026-12-13 (own OAuth flow, polling) and 2026-12-14 (spike: response shapes, `ACCOUNT_NOT_LINKED`, identity).

## Where M2 left things (2026-12-17)

- `env.ts` already has `GOOGLE_HEALTH_CLIENT_ID|SECRET`, `TOKEN_ENC_KEY` (set together, `features().health`) and `FITBIT_ACCESS_CONTACT`.
- `/activity` is an empty `TabRootPage`; no `/settings/google`; `instrumentation.ts` only checks the env (no job tick yet).
- The offline `progress` store is keyed by string, so 3a's cache needs no IndexedDB version bump.
- `Banner` already documents the "Reconnect Fitbit" use; `TodayBootstrap.banners` has only `verifyEmail`. Next migration is `0003`.

## Decided at the start of M3 (2026-12-17, the maker)

1. **Invite-only is said up front.** Google stops accounts that are not on the test list on its own "Access blocked" page and never sends them back, so `?error=not_tester` cannot be detected. The 3a connect card and the "not connected" (denied) state both carry "Invite-only while in testing · Request access" (mailto `FITBIT_ACCESS_CONTACT`, address shown as text; the line is hidden when the variable is unset). The not-on-list state is dropped.
2. **A reconnect with a different Google account** (`healthUserId` changes) deletes the old account's `activity_day` rows, then syncs the new account's last 30 days.
3. **Active minutes = MODERATE + VIGOROUS** (Fitbit's own active minutes). A day where only LIGHT came back stores 0. A day with no active-minutes point at all stores null.
4. PR #22 merged first; M3 branches from the updated main.

## In scope

### 1. Data

- Migration `0003_m3_activity`: `google_connection` (as architecture, plus `health_user_id text not null`, `created_at`, `updated_at`; PK `user_id`, FK to `user` cascade) and `activity_day` (PK `(user_id, date)`, the four integers nullable, `synced_at`; FK to `user` cascade). Index `google_connection (status, next_sync_at)`.
- `TOKEN_ENC_KEY` cipher: AES-256-GCM, random 12-byte IV, stored as `iv ‖ tag ‖ ciphertext` in `bytea`; additional data = `user_id`, so a row's token cannot be moved to another user. Tokens never leave `src/server/google/`, are never logged and never exported.
- **Pure rollup** (`src/modules/activity/rollup.ts`): Health API `dailyRollUp` responses → `ActivityDayValues` by date. `countSum` / `activeMinutesSum` / `millimetersSum` are int64 strings; `kcalSum` is a float (rounded); distance is mm → m (rounded); a missing day is "no data" (null), never 0.

### 2. Google flow, sync and jobs (server)

- `GET /api/google/connect` (signed in, 10 / hour): state + PKCE verifier in an httpOnly, `SameSite=Lax`, `Secure` (on https), `Path=/api/google` cookie for 10 min; 302 to Google consent with the one scope, `access_type=offline`, `prompt=consent`, `include_granted_scopes=false`. When `features().health` is off: 302 to `/activity?error=failed` (3a then says Activity is not set up on this server).
- `GET /api/google/callback`: state must match the cookie (else `?error=state`); `error=access_denied` → `/activity?error=denied`; exchange the code (with the verifier); the granted scope must contain the activity scope (else `?error=scope`); `GET /users/me/identity` for `healthUserId`; a `ACCOUNT_NOT_LINKED` 400 → `/activity?error=no_fitbit` (store nothing, revoke the token); upsert the connection (`status active`, `next_sync_at now()`, `last_synced_at` null when the account is new or changed, with rule 2); 302 `/activity?connected=1`. The cookie is cleared on every outcome.
- `syncUser(userId, { now })`: refresh the access token when it expires within 60 s (`invalid_grant` → `status expired`); fetch the four types from the day before the last sync (its date in the profile's time zone), or yesterday if that is later, to today, at most 30 days, in windows of 14 (a first sync: 30 days), so no day is skipped after an expiry, a backoff or a late phone sync, upsert `activity_day`, set `last_synced_at`, `next_sync_at` (the next 03:00 in the profile's time zone, or `refresh_expires_at` if sooner), clear `last_error`. 429 / 5xx → keep data, `last_error`, retry no sooner than 15 min. `refresh_expires_at` passed → `expired` without calling Google.
- **Tick** (`src/server/jobs/tick.ts`, started from `instrumentation.ts` in the Node runtime, every 60 s, not when `DISABLE_JOBS=1`): claims up to 10 `active` connections with `next_sync_at <= now()` and `claimed_until` null or past (one conditional `UPDATE … RETURNING`), runs `syncUser` for each. A failure in one never stops the others.
- `POST /api/activity/sync` (signed in, connected, same-origin): runs `syncUser` unless the last run for this user was under 5 min ago (then returns the last result).
- `disconnectGoogle` action: revoke the token at Google (best effort, failure logged by name only), then in one transaction delete `google_connection` and every `activity_day` row of the user.
- Base URLs come from `GOOGLE_OAUTH_URL` (default `https://accounts.google.com`), `GOOGLE_TOKEN_URL` (default `https://oauth2.googleapis.com`) and `GOOGLE_HEALTH_API_URL` (default `https://health.googleapis.com`). Overriding any of them is refused when `BETTER_AUTH_URL` is https (like `ENABLE_DEV_OUTBOX`). The e2e suite points them at a fake Google (`tests/fake-google/`).

### 3. Screens

- **3a Activity** (`/activity`): client-rendered from the offline cache, revalidated from `GET /api/activity`. States as the flow (not connected with what Trackr reads and never reads, denied, no Fitbit data (`?error=no_fitbit` and "connected but no days"), first sync, filled, expired with data kept, sync error with Retry, offline from cache, loading). On open, `POST /api/activity/sync` when `lastSyncedAt` is null or older than 1 h (`?connected=1` always). Today's four tiles with 7-day averages; chart with metric switch (steps, active minutes, calories) and 7 / 30 days; gym days marked by an ink square; tap a bar → the day card (four values, lift names). Distance in km or mi from the profile's units. Blue (`act`) is the plate colour; Connect and Reconnect are `btn-act`.
- **4f Google and Fitbit** (`/settings/google`): status in words and icon (Connected, Needs reconnecting, Not connected, Sync failed), Google account email, what is read, last sync, when access ends; Sync now, Reconnect, Connect, Disconnect (red outline → 4g).
- **4g Disconnect** (sheet on phone, dialog on desktop): how many synced days and their range go, what stays; "Disconnecting" while working; back on 4f as Not connected.
- **4a:** the Connections row (Connected · Synced 18:20 / Reconnect · Access ended Fri 11 Dec / Not connected).
- **1a:** the Fitbit reconnect banner, first in the one-banner order (Fitbit, verify email, install hint). **Tab bar:** a dot on Activity while the connection is expired.

## Frozen contracts

```ts
// src/modules/activity/types.ts
export type GoogleStatus = 'none' | 'active' | 'expired' | 'error';
export type ActivityDayValues = {
  steps: number | null; activeMinutes: number | null; caloriesKcal: number | null; distanceM: number | null;
};
export type ActivityDayDto = ActivityDayValues & { date: string; gym: boolean; lifts: string[] };
export type GoogleConnectionDto = {
  status: GoogleStatus; googleEmail: string | null;
  lastSyncedAt: string | null; accessEndsAt: string | null; lastError: string | null;
  syncedDays: { count: number; first: string | null; last: string | null };
};
export type ActivityDto = {
  connection: GoogleConnectionDto;
  units: 'kg' | 'lb'; today: string;           // floating date in the profile's time zone
  days: ActivityDayDto[];                       // 30 days ending today, oldest first, every date present
  avg7: ActivityDayValues;                      // average of the last 7 days that have data (null if none)
  accessContact: string | null;                 // FITBIT_ACCESS_CONTACT
  enabled: boolean;                             // features().health
};
export type ActivitySyncResult = { status: GoogleStatus; lastSyncedAt: string | null; error: string | null };
```

| Name | Shape | Owner |
| --- | --- | --- |
| `getActivity(userId)` | `→ ActivityDto` | wp1 |
| `getGoogleConnection(userId)` | `→ GoogleConnectionDto` | wp1 |
| `GET /api/activity` | `{ ok, data: ActivityDto }`, 60 / min | wp1 |
| `upsertActivityDays(userId, Record<date, ActivityDayValues>, syncedAt)`, `deleteActivity(userId, tx?)` | data functions | wp1 |
| `encryptToken(plain, userId)` / `decryptToken(buf, userId)` | `src/server/google/token-cipher.ts` | wp1 |
| `parseRollups(type, json)` → `Record<date, number \| null>`; `mergeRollups(...)` → `Record<date, ActivityDayValues>` | `src/modules/activity/rollup.ts` | wp1 |
| `POST /api/activity/sync` | `{ ok, data: ActivitySyncResult }` | wp2 |
| `GET /api/google/connect`, `GET /api/google/callback` | 302s, errors `denied \| no_fitbit \| state \| scope \| failed` on `/activity?error=` | wp2 |
| `disconnectGoogle({})` | `{ ok: true, data: {} }`, `src/modules/activity/actions.ts` | wp2 |
| `TodayBootstrap.banners.fitbitReconnect: boolean` | added field | wp4 |
| `useActivity()` → `{ data: ActivityDto \| null; status: ReadStatus; sync(): Promise<void>; syncing: boolean }` | `src/modules/offline/use-activity.ts`, cache key `activity` in the `progress` store | wp3 |

## Out of scope

Webhooks, sleep and heart rate, the verification/CASA work, export and account delete (M4; delete will revoke the token then), any scope but `googlehealth.activity_and_fitness.readonly`.

## Open (for the maker, not blocking the build)

- **Google Cloud:** add `https://trackr.abhagyacharan.xyz/api/google/callback` and `http://localhost:3000/api/google/callback` as redirect URIs on the Health OAuth client; set `GOOGLE_HEALTH_CLIENT_ID|SECRET`, `TOKEN_ENC_KEY` (`openssl rand -base64 32`) and `FITBIT_ACCESS_CONTACT` on the VM.
- **Freshness spike** (exit criterion): re-run `spikes/health-api/` right after a phone sync once the Fitbit is in use; it decides whether webhooks leave the backlog.

## Build plan

Order: **wp1 alone** (committed before the rest), then **wp2, wp3, wp4 in parallel** worktrees. The orchestrator writes the e2e (`tests/e2e/m3-activity.spec.ts`, fake Google started by Playwright) and the docs after the merge.

### wp1: data, cipher, rollup, read route
Model: opus (data model, encryption)
Depends on: none
Files: `src/server/db/schema/activity.ts`, `src/server/db/schema/index.ts`, `drizzle/0003_*` + `drizzle/meta/*` (generated), `src/server/db/migrations.integration.test.ts`, `src/server/google/token-cipher.ts` (+ test), `src/modules/activity/{types,rollup,schema}.ts` (+ tests), `src/server/data/activity.ts` (+ integration test), `src/app/api/activity/route.ts` (+ integration test), `src/server/env.ts` (+ test, the three base-URL variables and `DISABLE_JOBS`), `.env.example`.
Contracts it provides: the types, data functions, cipher, rollup and `GET /api/activity` above.
Do: §1, the read route; `getActivity` joins gym days and lift names per date in the profile's time zone.
Done when: migration applies on a fresh and an M2 database; cipher round-trips and refuses another user's id or a changed byte; rollup tests from the spike's real response shapes (string ints, float kcal, mm, missing days, LIGHT-only day = 0); user B cannot read A's activity or connection (integration); `getActivity` returns 30 dates with gaps as null.
Out of scope: any Google HTTP call, UI.

### wp2: Google OAuth, sync, jobs, disconnect, fake Google
Model: opus (security, OAuth)
Depends on: wp1
Files: `src/server/google/{oauth,health-client,sync}.ts` (+ tests), `src/app/api/google/connect/route.ts`, `src/app/api/google/callback/route.ts`, `src/app/api/activity/sync/route.ts` (+ integration tests), `src/server/jobs/tick.ts` (+ test), `src/instrumentation.ts`, `src/modules/activity/actions.ts` (+ test), `tests/fake-google/server.mjs`, `playwright.config.ts` (start the fake, set the base URLs), `.github/workflows/*` only if the e2e job needs the fake's env.
Contracts it uses: wp1's. Provides: `POST /api/activity/sync`, the two Google routes, `disconnectGoogle`, `syncUser`, the tick, the fake.
Do: §2.
Done when: integration tests against the fake cover connect → callback → first sync (30 days in 14-day windows), state mismatch, denied, `ACCOUNT_NOT_LINKED`, a different `healthUserId` deleting old days, refresh, `invalid_grant` → expired, 429 backoff, the 5-min sync limit, two ticks never claiming the same row, disconnect deleting every `activity_day`; another user's session cannot sync or disconnect someone else; no token or email in any log line.
Out of scope: UI, `today.ts`.

### wp3: 3a Activity
Model: opus (chart, many states, offline)
Depends on: wp1
Files: `src/app/(app)/(tabs)/activity/*`, `src/modules/activity/components/*` (+ tests), `src/modules/offline/{activity-read,use-activity}.ts` (+ tests), `src/app/dev/kit/*` (kit entries), `docs/design/components.md` (rows for new components).
Contracts it uses: `ActivityDto`, `GET /api/activity`, `POST /api/activity/sync`, `/api/google/connect`. Provides: `useActivity`.
Do: §3, 3a, every state, phone 2 × 2 tiles, desktop row of four; chart as our own SVG (reuse M2's chart pieces where they fit).
Done when: component tests for each state, the metric and range switches, the on-open sync rule (null / over 1 h / `?connected=1`), offline from cache; keyboard reaches bars; tokens only (`pnpm check:tokens`).
Out of scope: the Google routes, Settings, Today.

### wp4: 4f, 4g, 4a row, 1a banner, tab dot
Model: sonnet
Depends on: wp1
Files: `src/app/(app)/(tabs)/settings/google/*`, `src/modules/settings/google/*` (+ tests), `src/app/(app)/(tabs)/settings/page.tsx`, `src/server/data/today.ts`, `src/modules/today/types.ts`, `src/modules/offline/store.ts` (only `normalizeBootstrap` for the new banner field), the 1a banner component in `src/modules/today/components/`, `src/components/shell/tabs.tsx` and the `(tabs)` layout (dot), `src/server/data/today` integration test.
Contracts it uses: `getGoogleConnection`, `disconnectGoogle`, `POST /api/activity/sync`, `/api/google/connect`. Provides: `banners.fitbitReconnect`.
Do: §3, 4f, 4g, 4a, 1a banner, tab dot.
Done when: tests for each status, the disconnect sheet's counts and working state, the banner order, the dot only while expired; a cached M2 bootstrap without the field still reads.
Out of scope: 3a, the Google routes.
