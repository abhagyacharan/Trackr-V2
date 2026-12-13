# Spike: Google Health API in Testing mode

**Question:** with a personal Google account that has a Fitbit, in Testing mode, can we read daily steps, active minutes, calories and distance; how long does the refresh token live; and what do the responses look like?

## Setup (about 20 minutes, once; the same project is used by the app later)

1. Google Cloud Console → new project "Trackr".
2. APIs and services → Library → enable **Google Health API**.
3. OAuth consent screen (Google Auth Platform): External; app name Trackr; your support email; Audience → Publishing status **Testing** → add your own Google account as a test user.
4. Data access → add scope `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`.
5. Clients → create OAuth client, type **Web application**, authorized redirect URI `http://127.0.0.1:8765/callback`. Copy the client id and secret (keep them out of git).
6. The Fitbit must be paired in the Fitbit / Google Health app on your phone and synced at least once.

## Run

```powershell
$env:GOOGLE_HEALTH_CLIENT_ID = "<client id>"; $env:GOOGLE_HEALTH_CLIENT_SECRET = "<client secret>"; node spikes/health-api/spike.mjs
```

Open the printed URL, allow access, then read the terminal. Paste the output (it never prints tokens) back into the session.

## What to record

- Did consent work for a test user? Any "unverified app" screen?
- `refresh_token_expires_in` (expect about 604 800 s = 7 days).
- HTTP status and the value field names for each of the four types.
- Whether the identity call worked (its path is a guess).
- Freshness: today's steps vs the Fitbit app, and how long since the last phone sync.
