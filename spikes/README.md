# Spikes

Throwaway answers to the brief's risky unknowns. At most an hour each. Record the answer and its consequence in `docs/decisions.md`, then the folder can be deleted.

| Spike | Question | When | Who runs it | Status |
| --- | --- | --- | --- | --- |
| `health-api/` | Can we read daily steps, active minutes, calories and distance with a personal Google account in Testing mode? Does the refresh token expire after 7 days? What are the response field names? | before M0 ends | the maker (needs a Google account with Fitbit data) | answered 2026-12-14 (decisions), except freshness |
| Fitbit freshness | How long after a phone sync do today's steps appear? (Re-run `health-api/` right after syncing the Fitbit app, compare with the app.) Are webhooks worth it? Which activity levels show up? | M3, when the Fitbit is in use | the maker | not run (keep `health-api/` until then) |
| iPhone PWA | Does Google sign-in finish inside the installed PWA on iPhone, or bounce to Safari? Does the install flow work? | M0, on the deployed skeleton | the maker, on the iPhone | answered 2026-12-14: installs from Safari, Google sign-in, sign-out and sign-in work in the installed app |
| Shared VM | Does Trackr fit beside the portfolio and the other app? `free -m` and `docker stats` with Trackr running; set memory limits from it. | M0 | the maker | first reading 2026-12-14 (issue #7); limits kept |
| `live-hr/` | Can the PWA read live heart rate from the Fitbit Air over Web Bluetooth? | 2027-01-01 | the maker, on the S24 Ultra | answered: not reliably (worked once, then no readings; decisions 2027-01-01). Locked-screen test not run |
