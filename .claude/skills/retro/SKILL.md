---
name: retro
description: Run a retrospective on a milestone, a feature, a launch, a whole project, or one thing that went wrong, then turn each lesson into a change to a skill, agent, template, runbook or CLAUDE.md rule so the next project starts better. Use when the user says "retro", "retrospective", "what did we learn", "lessons", finishes a milestone or project, or after a painful bug, deploy or rework.
---

# /retro

A retro is finished when the tools changed, not when notes were written. Ledge recorded the same worktree lesson three times and never fixed the skill; this skill exists so that does not happen again.

Arguments: what to look back on (a milestone, a feature, "the project", or an incident) and optionally a date or commit to start from.

## 1. Gather the evidence

Pick the window (since the last retro entry, the milestone start, or the given date). Then read, using the Explore agent for anything large:

- `git log --since=<date> --stat` on `main`: what changed, how big the commits were, `revert`, `fix` and "removed" commits, the same files changed again and again.
- `docs/decisions.md` entries in the window: decisions reversed or replaced ("reverted", "removed", "tried", "redesigned", "after O tried it").
- The spec and its "done when" list against what shipped; open issues labelled `not-checked`; CI history for flaky or skipped tests.
- Any lessons notes in the project (for example a "Lessons" section in a guide).

Count what can be counted: planned versus actual days, items added mid-milestone, screens built more than once, e2e last green, outside steps that blocked.

## 2. Ask the user (one round, three questions)

1. What annoyed you or took longer than it should have?
2. What would you not do again?
3. What worked so well that it should become the default?

## 3. Write the lessons

For each lesson: **what happened** (with the evidence), **why** (the root cause, not the symptom), and **the change** (a concrete edit). Keep the best "what worked" items too; they become defaults.

- Append a dated section to the project's `docs/retrospective.md` (create it from the shape of earlier entries if missing).
- Append one line per lesson to the playbook's `LESSONS.md` (format there).

## 4. Change the tools

For each lesson, pick the one place where the change stops the problem next time, and make the edit:

| The lesson is about...                   | Change                                                           |
| ---------------------------------------- | ---------------------------------------------------------------- |
| How a skill runs (steps, briefs, checks) | that skill's `SKILL.md` in the playbook                          |
| What an agent does or reports            | the agent's file in `agents/`                                    |
| How a new project starts or is scoped    | `scope` skill or its templates (brief, CLAUDE.md)                |
| Architecture, data, contracts, stack     | `system-design` skill or its templates (stack, architecture)     |
| Flows, screen inventory, navigation      | `flows` skill or its templates                                   |
| Visual direction, tokens, taste, slop    | `design-system` skill, its `references/` or templates            |
| Screen prototypes, render checks         | `screens` skill or its templates                                 |
| Moving between sessions, project memory  | `start` skill or its `STATE.md` template                         |
| Deploying, payments, auth, launch        | the matching runbook in `ship/runbooks/`                         |
| A rule for this project only             | the project's CLAUDE.md                                          |

**Where the playbook lives:** if the playbook repository is in this session (a folder such as `playbook/`, or a repository added to the session), edit it directly and commit there with a `docs:` or `feat:` message. If it is not reachable, write the exact edits (file, old text, new text) to `docs/playbook-patch.md` in the project and tell the user to apply it in the playbook repo (or open that repo in a session and run `/retro apply docs/playbook-patch.md`).

A lesson that changes nothing is a **watch item**. Keep at most three in `LESSONS.md` under "Watching"; if one comes up again, it must become a change.

## 5. Report

Show the user: the numbers, the top three lessons, each tool change made (file and one line), the watch items, and what to try differently in the next milestone.
