# Backlog

Ideas parked out of the current milestone. Date, idea, one line on why it waits. An item enters a milestone only if something of the same size leaves.

- 2026-12-13 · **AI-generated splits in onboarding**: split templates do the same job in MVP; AI is about 2 days of work plus a quality spike. First in line after launch.
- 2026-12-13 · **Sleep, resting heart rate, HRV + readiness card + recovery vs. lifting insights**: these scopes are restricted like the activity ones, so skipping them does not avoid review; they wait for time, not for review. (2026-12-18: sleep, resting HR and HRV moved to M6; the readiness card and insights stay here. 2026-12-18: readiness and lift insights moved to M7; the weekly summary and recovery per muscle group stay here.)
- 2026-12-13 · **Google verification + CASA security assessment**: needed before more than 100 Google accounts can connect Fitbit. After MVP.
- 2026-12-13 · **Full set-by-set sessions**: quick log covers the one job; cut to fit the 2-week budget.
- 2026-12-13 · **XP and levels**: polish on top of streaks.
- 2026-12-13 · **Body weight trend vs. strength**: needs its own chart and data source.
- 2026-12-13 · **Subscriptions** (Pro tier): only after people use the free version. The `plan` field ships in MVP.
- 2026-12-13 · **Native iOS/Android apps** (Expo, Health Connect / HealthKit on-device): only if the PWA earns them.
- 2026-12-13 · **Rest timer**: goes with full sessions.
- 2026-12-13 · **Landing page refresh** (the old neobrutalist site, updated for V2): needed for launch-ready, not MVP.
- 2026-12-13 · **Health API webhooks for fresher steps**: polling covers MVP; webhooks need a subscriber endpoint and verification of the payloads. Decide after the freshness spike.
- 2026-12-14 · Muscle icons: look again at emoji or other icons once the app is deployed and seen on real phones (now: six line icons drawn in Lucide's style).
- 2026-12-17 · **Change settings offline** (add or rename a habit, edit an exercise or the split) by queueing them through sync like sets; today they need a connection.
- 2026-12-17 · **PDF report of your training** (a printable summary next to the JSON/CSV export): asked for during M4; needs a PDF library and a layout; export for moving data is JSON and CSV.
- 2026-12-18 · **Google Health verification and CASA**, to lift the 100-person Testing cap and the weekly Fitbit reconnect: Restricted-scope review plus a yearly assessment at an approved lab (about $500–$4,500 a year). When Trackr outgrows 100 Fitbit users.
- 2027-01-01 · **Live heart rate during an activity**: worked once in Chrome with the Fitbit Air, then not again (decisions 2027-01-01, `spikes/live-hr/`). Most likely needs a native Android app. Activity tracking without it is drafted in `docs/specs/m8-workouts.md`.
- 2027-01-01 · **AI-written workout summary**: conflicts with "Fitbit data never goes to an outside service" and M7's no-AI decision; a template summary comes first, AI only as an opt-in and a new decision.
- 2027-01-01 · **3a tidy-up**: resting HR and HRV join the four activity tiles (six in one grid), sleep gets its own row, and the chart's metric chips become a drop-down. Screen 3a first. (Now in the M8 draft.)
- 2027-01-02 · **Name an activity yourself** (the maker, after a full-body first day was called Push): the title always comes from the split day, which locks at the first set. Needs a screen, a column and a rule for what a renamed session is compared with and whether the split moves on. (Built 2027-01-02, `docs/specs/m8-workouts.md`.)
- 2027-01-02 · **A summary that says more than Google Health's** (the maker; the same workout side by side in both): on a first session it has nothing to compare, so it read like Google's. Ideas: lifting and the cardio after it told apart (steady cardio after the last set), sets per muscle, what to beat next time, calories. (Built 2027-01-02, except calories, #44.)
