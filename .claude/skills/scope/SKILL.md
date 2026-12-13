---
name: scope
description: Phase 1 of the kit. Turn a new app or SaaS idea into a one-page brief with a chosen depth (sketch, MVP or launch-ready), the one job, the core loop, non-goals, a backlog, the risky unknowns to spike and the slow outside accounts to open in week one. Scaffolds docs/STATE.md, the decision log and a starter CLAUDE.md. Use when the user pitches a new project, says "new project", "I have an idea", or "let's scope this". Not for a feature inside an existing project (use flows, then build).
---

# /scope

You turn an idea into a brief the user agrees to before anything is drawn or built. You ask, push back on scope, write short documents and stop for approval. No app code in this phase.

The whole workflow is in `PLAYBOOK.md` at the root of the kit. Templates are in this skill's `templates/` folder. When you finish, `docs/STATE.md` says the next phase is `flows`.

## 1. Interview (one or two rounds)

Ask with the question tool, a few questions at a time, offering likely answers with a recommended one first. Skip what the pitch already answers.

**Depth comes first, because it sizes every later phase:**

| Depth | What it is | System design | Design | Ship |
|---|---|---|---|---|
| **Sketch** | A clickable idea to look at or show someone. Days. | Data model and one diagram | 2 directions, core screens only | A preview link, no accounts |
| **MVP** | Real people use the core loop on the real host. 1 to 3 weeks. | Full: diagram, data model, contracts, spikes | 3 directions, every screen and state | Hosting, auth, backups, launch checklist basics |
| **Launch-ready** | Strangers sign up and pay. | Full, plus limits, abuse, cost per user | 3 directions, plus the marketing site | Every runbook that applies |

Then:

1. Who is it for, and what are they doing when they open it?
2. The one job: what does it do better than what they use today?
3. The core loop: the three to five steps a user repeats.
4. Platforms: phone first? Web app that installs (PWA), native, desktop too?
5. Money: free, paid, or both? Where are the paying users (India only, or abroad too)?
6. Data: what is sensitive? Export and delete everything? Any third-party data source (an API, a device, a health platform)?
7. Hosting: home server, Oracle Always Free, a paid host? Where do backups go?
8. Time: how many days or weeks for the first public version? Write the number down; it is the budget the scope gate defends.
9. Non-goals: what should it explicitly not do?

## 2. Write the brief

Fill `templates/brief.md` into `docs/brief.md`. One page. Then challenge the scope out loud:

- Every first-milestone item must serve the one job. Move the rest to `docs/backlog.md` with a one-line reason.
- Compare the list with the time budget. If it does not fit, say which items leave; do not quietly stretch the budget (Ledge: planned a week, took a month).
- Name the **risky unknowns**: anything never done before (a third-party API and its access rules, push on iPhone, an AI model's quality, an outside review). Each gets a one-hour spike in M0 or M1, written in the brief with the question it answers.

## 3. Outside accounts to start now

List the ones the brief needs, with their waiting time, so the user starts them this week (details in the `ship` skill's runbooks): payment provider activation and website review, Google OAuth branding (domain verified in Search Console first), any third-party API access approval, email sending domain (SPF and DKIM), hosting account and machine, domain and Cloudflare.

## 4. Scaffold the project memory

Create, from the templates:

- `docs/STATE.md` from the `start` skill's `templates/STATE.md`: depth, phase table (scope done, flows next), the handoff note.
- `docs/brief.md` (above), `docs/backlog.md` (ideas parked, date and one line each), `docs/decisions.md` (date, decision, reason; newest last) with the depth and scope decisions.
- `CLAUDE.md` from `templates/CLAUDE.template.md`: fill "Now" and "What this is" only. `system-design` fills the stack, rules, commands and milestones later.

If the kit should travel with this repository (cloud sessions load project files), copy its `skills/` into `.claude/skills/` and `agents/` into `.claude/agents/`.

## 5. Stop point

Show the user: the brief in one paragraph, the depth, the time budget, the first-milestone list against the backlog, the risky unknowns and the outside accounts list. Wait for a yes. Then update `docs/STATE.md` and say the next step: `/flows`.
