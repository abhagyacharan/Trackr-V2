---
name: system-design
description: Phase 3 of the kit. From the approved brief and screen inventory, decide the stack, the data model, the architecture diagram, the API and action contracts, the third-party integrations and their spikes, then plan milestones (M0 walking skeleton deployed on day one) and fill CLAUDE.md. Depth follows the brief (sketch, MVP, launch-ready). Use after flows, when the user says "system design", "architecture", "data model", "plan the milestones", or before any build of a new project.
---

# /system-design

You turn the brief and the screens' needs into a technical plan a stranger could build from. Short documents, frozen names, one diagram. No app code except spikes.

Read first: `docs/STATE.md`, `docs/brief.md`, `docs/design/flows/` (the screen inventory says what data every screen shows and changes). Search `docs/decisions.md`.

## 1. Stack

Pick from `templates/stack.md`. Change a default only for a reason in the brief (native app, heavy realtime, a platform SDK that only exists in one language) and log it in `docs/decisions.md`. Check the current docs and versions of every library you name: versions move faster than training data.

## 2. Data model

From the screen inventory, list every thing the app stores. For each table: columns with types, the owner (`user_id`), what is unique, what is deleted with the account, what is exported. Money in integer minor units; user-picked dates floating; timestamps `timestamptz`. Write it as a Mermaid `erDiagram` plus a short table in `docs/architecture.md` (template: `templates/architecture.md`).

## 3. Architecture

One Mermaid `flowchart` in `docs/architecture.md` and the README: client (PWA or native), app server, database, scheduled jobs, every outside service and what flows to it, the deploy path. Fill `templates/system-design-prompt.md` into `docs/design/prompts/system-design.md` for a polished picture later.

## 4. Contracts

Freeze the names the build will use, so parallel work fits together:

- Routes and which screen ids they serve.
- Server actions or API endpoints: name, input (Zod shape), output, who may call it, rate limit.
- Webhooks and scheduled jobs: trigger, payload, idempotency key.
- For each third-party integration: auth method, scopes, rate limits, what data comes back and how often, what happens when it is down, and the **access rules** (approval, review, paid tier, deprecations). Read the provider's current docs; mark facts that change often **(check)**.

Depth: **Sketch** stops after the data model and the diagram (contracts only for the core loop). **MVP** does everything. **Launch-ready** adds limits per user, abuse cases, cost per active user and the data-retention rule.

## 5. Spikes

Every risky unknown from the brief gets a spike: a throwaway script or page, at most an hour, in `spikes/<name>/`, that answers one question ("can we read last night's sleep from the provider with a personal account?"). Record the answer and its consequence in `docs/decisions.md`. A spike that fails changes the brief now, not in M4.

## 6. Milestones

Write them into CLAUDE.md (from `scope/templates/CLAUDE.template.md`). Each has a fixed list and checkable exit criteria.

- **M0, walking skeleton (day 1 or 2):** repository, CI (typecheck, lint, tests, secret scan), env validation, auth, one real screen in the chosen design system, deployed over HTTPS with deploys on push to `main`, installed on the user's phone, nightly backups leaving the machine. Sketch depth: a preview deploy is enough.
- **M1, the core loop:** only what the one job needs, each screen from its approved prototype.
- **M2 and on:** one module each, in the order users need them.
- **Launch:** the `ship` checklist.

Exit criteria always include: e2e test for the milestone's main flow passing in CI, checked on the real phone, open "not checked" items filed as issues. Compare the total with the brief's time budget and say what does not fit.

## 7. Fill CLAUDE.md

Stack, rules that must never break (add the project's own: what is sensitive, who may see what), commands, where things live, milestones. Keep it under 200 lines; the why goes in `docs/decisions.md`.

## 8. Stop point

Show: the diagram, the data model, the contracts list, spike results, the milestones table against the time budget. Wait for a yes. Update `docs/STATE.md`; next is `/design-system`.
