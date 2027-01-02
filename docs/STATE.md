# State: Trackr V2

> Read this first in every session. The **Handoff** section is overwritten at the end of each session (git has the history). Under about 60 lines.

**Depth:** MVP · **Budget:** first public version by 2026-12-27 (part-time) · **Live at:** https://trackr.abhagyacharan.xyz

## Phases

| # | Phase | Status | Output |
|---|---|---|---|
| 1 | Scope | done 2026-12-13 | `docs/brief.md` |
| 2 | Flows | done 2026-12-13 | `docs/design/flows/` |
| 3 | System design | done 2026-12-13 | `docs/architecture.md` |
| 4 | Design system | done 2026-12-14 (B1 · Calibrated) | `docs/design/DESIGN.md` |
| 5 | Screens | done 2026-12-14 (approved) | `docs/design/screens/` |
| 6 | Build | M0 done 2026-12-15; M1 merged 2026-12-15 (PR #14), gym check next; M2 merged 2026-12-16 (PR #15), phone check next; M3 merged 2026-12-17 (PR #23); M4 merged 2026-12-17 (PR #27); M5 merged 2026-12-17 (PR #32); M6 merged 2026-12-18 (PR #36), live and checked with the Fitbit Air; M7 Insights merged 2026-12-18 (PR #41), live; M8 Workouts merged 2027-01-01 (PR #45), live; next: Launch (`/ship`) | milestones in CLAUDE.md (now: Launch) |
| 7 | Ship | started 2026-12-18 (checklist written; outside steps with the maker) | `docs/launch-checklist.md` |
| 8 | Retro | not started | `docs/retrospective.md` |

## Handoff (2027-01-01, M8 Workouts live)

- **Done:** M8 Workouts merged (PR #45) and live: start an activity, train, finish, summary with heart rate on the sets; 3a with six tiles (Ready to train in HRV's place since 2027-01-02) and the metric menu. Built with `/build`, reviewed, every finding of weight fixed (decisions 2027-01-01). Live heart rate is out for now. Since 2027-01-02 Finish asks first (`finish-sheet.tsx`).
- **Onboarding (2027-01-02):** a rename that saves after Back is no longer replaced without asking (the server answers `has_edits`, decisions 2027-01-02); its contrast test waits for the fade.
- **The website** rebuilt and revised, with new sign-up and sign-in pages, merged 2027-01-01 (PR #42; design `docs/design/site.md`). Its Activity part shows M8's screens since 2027-01-01 (3a, and the summary 3d).
- **Next for M8:** a real workout on the S24 Ultra with the Fitbit Air (#43, #44). It answers how dense Google's readings are (the 60 % rule), how late they come, and whether active calories come for a time range.
- **Next, the maker, for Launch** (steps in `docs/launch-checklist.md`; tell Claude if one is already done):
  1. Done 2027-01-02: Google sign-in for everyone (`Trackr Sign-in` published, its client on the VM; 1.2, 1.3).
  2. `Trackr` (Health) project: privacy and terms URLs on Branding (1.4).
  3. Read /privacy and /terms and say yes or list changes (3.2); the contact address shows (3.1 done).
  4. Uptime alert and the backup heartbeat (3.3, 3.4).
  5. Sign-in limit on mobile data (3.5, #5).
  6. S24 Ultra checks (section 5): #38 the website first, then #31, #13, #2, #29, #28, #26, #35, #16, #39, #40.
  7. Then the first five people, a week of watching errors, `/retro`.
- **Open:** deploys on the VM failed from 2027-01-02 00:30 to 07:48 UTC: `portfolio-deploy.timer` and `trackr-deploy.timer` fired in the same second and their Docker pulls seem to break each other ("lease does not exist", "commit failed: rename"); run apart, it worked at once. They are 45 s apart now, but both have `OnBootSec=1min`, so a reboot lines them up again: needs a lasting fix. `public/landing/{split,log}-*.webp` (the old page's screenshots) are not used any more; delete them if nothing else wants them. Google's real 403 body for a withdrawn scope (#34); haptics, sheet slide and fade felt on the S24. Known and accepted in M8: two devices can overwrite each other's finish; a lift outside the day's list is logged from Today, not from the training screen.
- **Tools:** `trackr-dev-fitbit` on 3002 (fake Google on 3299). Worktrees `C:/dev/trackr-m7`, `C:/dev/Trackr-V2-landing` (three untracked prototype drafts) and `.claude/worktrees/agent-*` are merged work and can be removed.
