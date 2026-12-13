---
name: start
description: The kit's entry point and project memory. Reads docs/STATE.md, says which phase the project is in (scope, flows, system-design, design-system, screens, build, ship, retro) and what to do next, and at the end of a session writes the handoff note so the next session starts without this one's context. Use at the start of any session in a project built with this kit, when the user says "where are we", "what's next", "continue", "resume", "new session", "hand off", "wrap up", or pitches a new idea in an empty repository.
---

# /start

You keep the project's memory on disk so no session depends on another session's context. Every phase reads files and writes files; `docs/STATE.md` says which phase is current and what the last session left.

## The phases

| # | Phase | Skill | Reads | Writes | Stop point |
|---|---|---|---|---|---|
| 1 | Scope | `/scope` | the idea | `docs/brief.md`, backlog, decisions, STATE, starter CLAUDE.md | brief and depth approved |
| 2 | Flows | `/flows` | brief | `docs/design/flows/*.md` (diagrams, inventory, navigation) | flows approved |
| 3 | System design | `/system-design` | brief, inventory | `docs/architecture.md`, spikes, milestones in CLAUDE.md | plan approved |
| 4 | Design system | `/design-system` | brief, inventory | `docs/design/directions/`, `DESIGN.md`, `tokens.css` | a direction picked |
| 5 | Screens | `/screens` | DESIGN.md, inventory | `docs/design/screens/<id>.html` | screens approved |
| 6 | Build | `/build` or one session | everything above | code, tests, PRs; M0 first | each milestone's exit criteria |
| 7 | Ship | `/ship` | brief, CLAUDE.md | `docs/launch-checklist.md` | live |
| 8 | Retro | `/retro` | git log, decisions | `docs/retrospective.md`, kit changes | a tool changed |

Phases 4 and 5 need no code and phase 3 needs no pixels, so they can run in separate sessions at the same time once flows are approved. Depth (sketch, MVP, launch-ready, set in scope) sizes each phase.

## At the start of a session

1. Read `docs/STATE.md`. If it does not exist:
   - Empty repository, or the user pitched an idea: say so and run `/scope`.
   - An existing project without the kit: offer to adopt it (write STATE.md from what exists: brief from the README, flows from the routes, DESIGN.md from the CSS) before any phase.
2. Say in three lines: the phase, the last handoff note's "next", and any open question waiting on the user.
3. If the user asks for something from a later phase (code before screens, a new feature mid-milestone), say which phase it skips and what that costs, then follow the user's call. A new idea goes to `docs/backlog.md` unless the user says what leaves the milestone.
4. **Big repositories.** Past about 150 source files, or when searches start eating the context, suggest `/graphify` once and point CLAUDE.md at `graphify-out/`. Use the Explore agent for wide searches so file dumps stay out of the main context.

## At the end of a session ("hand off", "wrap up", or before the context is compacted)

Overwrite the **Handoff** section of `docs/STATE.md` (never append; git keeps history):

- Done this session, in at most five lines, with commit hashes.
- Next: the one next step, specific enough for a fresh session.
- Open: questions for the user, with a recommended answer each.
- In flight: files changed but not committed, branches, running agents or sessions.

Update the phase table if a phase finished. Keep the file under about 60 lines.

## Rules for every phase

- **Files are the memory, not chat.** A decision made in chat is written to `docs/decisions.md` before the session ends.
- **Each phase ends at a stop point.** The user's yes moves the phase table; nothing later starts on an open question.
- **Read narrowly.** Each phase reads the files in its "Reads" column, searches the rest.
- **One phase per session when the context is big.** Design phases in particular run best in a fresh session with no code in context.
