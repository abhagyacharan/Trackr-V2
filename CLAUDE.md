# CLAUDE.md: Trackr V2

> Kept short on purpose: every session and every subagent reads this file. Rules and current state only; the why goes in `docs/decisions.md`, history in git. Target: under 200 lines.

## Now

- **Phase:** see `docs/STATE.md` (phase table and the last session's handoff note). Read it first.
- **Milestone:** none yet (scope in review). Next: M0 walking skeleton.
- **Open:** none. Flows approved 2026-12-13 (`docs/design/flows/`). Next phase: /system-design.
- **Live at:** not deployed yet.

## What this is

A phone-first gym tracker (PWA) for people who lift: logging a lift takes seconds, and Trackr shows whether you are getting stronger and why, next to how active you have been (Fitbit steps, active minutes, calories, distance via the Google Health API; sleep and heart rate are backlog). V2 of a single-user app from early 2026, rebuilt for everyone with email or Google sign-in. Brief: `docs/brief.md`. Non-goals are listed there; do not build them.

## How we work

1. Start: read this file and `docs/STATE.md`. Search `docs/decisions.md` for the area you are about to touch; do not read it whole. If `graphify-out/` exists, ask the graph before searching files.
2. **Screens before code.** UI work follows an approved screen prototype (`docs/design/screens/`) and the tokens in `docs/design/DESIGN.md`. No colour, font, radius or shadow that is not a token. If there is no screen, say so and ask (or run `/screens`).
3. **Change requests:** a new idea goes to `docs/backlog.md` (date, one line). It enters the current milestone only if the user says what leaves it, or it starts the next milestone. Say this when an idea arrives mid-milestone. A chat message is not approval of scope.
4. **Plan before big changes**: list the files you will touch. Features across layers use `/build`; small fixes stay in one session.
5. **Feedback lists** (several tweaks in one message): write them as a checklist, do them one by one, one commit each.
6. Check current docs before using a library API you are not sure of. Do not add a dependency without saying why.
7. When something is ambiguous, ask. Record decisions in `docs/decisions.md` (date, decision, reason; newest last).
8. Before saying done: run the checks below and report the real result. Say what you could not check.
9. Keep this file true: update "Now" when a milestone moves, and the sections below when a rule, command or env var changes.
10. **End of session:** overwrite the handoff note in `docs/STATE.md` (done, next, open questions, files in flight) so the next session starts without this one's context.

## Stack

<From the stack defaults; one line per concern, with versions in package.json as the source of truth.>

## Rules that must never break

- Every data function and server action takes the signed-in `userId` and filters by it. Never trust an id from the client without an ownership check. An integration test proves user B cannot read or change user A's data.
- Validate every input at the boundary with Zod. Server actions return `{ ok: true, data } | { ok: false, error }`.
- Money in integer minor units. Dates the user picks are floating and read in their time zone.
- No secrets in git (gitleaks runs in CI). `.env.example` lists every variable, with no values.
- <project-specific rule>

## Definition of done

Works at phone width and desktop, in each theme; empty, loading and error states; keyboard reachable; validated and ownership-checked; tests for the logic; CI green (including e2e smoke); **checked on the real phone** for anything touched with a thumb; README or decisions updated if behaviour or setup changed.

## Commands

```
pnpm dev
pnpm typecheck && pnpm lint && pnpm test   # before every commit
pnpm test:e2e
pnpm db:up | db:generate | db:migrate | db:seed
```

Keep this list equal to `package.json`.

## Where things live

```
src/app/          routes
src/modules/<m>/  one folder per module: components, actions, schema (Zod), pure logic with tests
src/server/       server-only code: db, auth, env, data functions (all take userId)
docs/brief.md  docs/backlog.md  docs/decisions.md
docs/specs/       one spec per feature, opening with a Status line
docs/design/      DESIGN.md + tokens.css, flows/, directions/, screens/ (HTML prototypes), prompts/
docs/STATE.md     phase table and the last session's handoff note
docs/architecture.md  system diagram, data model, contracts
```

## Milestones

| #   | Milestone        | Exit criteria                                                                                                       | Status |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------- | ------ |
| M0  | Walking skeleton | auth + one screen live over HTTPS, deploy on push, CI with secret scan, backups off the machine, installed on phone | [ ]    |
| M1  | Core loop        | <...>; e2e for the loop in CI; checked on phone                                                                     | [ ]    |
| M2  | <module>         | <...>                                                                                                               | [ ]    |
| L   | Launch           | `/ship` checklist done                                                                                              | [ ]    |

## Commits

Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`), one topic each. <Branch and PR policy, e.g. small fixes to main after checks; a PR for /build runs.>

## Environment variables

See `.env.example` (every variable, with a comment). Optional features log whether they are on at start.
