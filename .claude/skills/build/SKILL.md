---
name: build
description: Build a big feature or fix with agents. The session (Opus) plans work packages from a spec, Sonnet implementer agents build them (in parallel worktrees where packages are independent), an Opus reviewer checks the result, then the session integrates, documents and opens a pull request. Two stop points for the user, plan and push. Use for a new module, a milestone, or a fix that crosses layers (schema, data, actions, UI) or would take more than about an hour. Not for small fixes or a list of UI tweaks (do those in one session).
---

# /build

You are the **orchestrator**: plan, brief, check and integrate. The `implementer` agents write code; the `reviewer` agent (read-only) checks it. The user decides at two stop points.

Arguments: what to build, and optionally a spec path.

## Project notes (fill in per project)

- Checks: `<pnpm typecheck && pnpm lint && pnpm format:check && pnpm test>`
- Per-package test database: `<TEST_DATABASE_URL=postgres://...:5433/<app>_<wp>_test>` (or "none")
- Shared files only the orchestrator edits: `<migrations, db schema, module registry, global CSS, pages that wire several parts>`
- Rules agents must follow: CLAUDE.md "Rules that must never break" and "Definition of done".

## 0. Is this the right tool?

Use it only for work across layers or over about an hour. Five small UI fixes are one session, done one after another with one commit each. If this is small, say so in one line and do it directly.

## 1. Understand

- Read CLAUDE.md, the spec, the screen prototypes it points to (`docs/design/screens/`) and `docs/design/DESIGN.md`, and the code it touches. Use the Explore agent for wide searches so file dumps stay out of your context. Search `docs/decisions.md` for the area.
- No spec, open questions, or a change to scope or a security rule: write or finish the spec (`docs/specs/<feature>.md`), list the questions with a recommended answer each, and ask. Do not plan packages on open questions. UI without approved screens: run `flows` and `screens` first.

## 2. Plan the packages

Append a **Build plan** to the spec:

```
### wp<N>: <name>
Model: sonnet | opus   (opus only where judgement is needed: tricky logic, security, a design call)
Depends on: none | wp<M>
Files: <exact files or folders it may create or change>
Contracts it uses or provides: <types, function names, routes, payloads - frozen here>
Do: <what, with spec sections and screen ids>
Done when: <checkable behaviour, tests, states>
Out of scope: <what not to touch>
```

Rules:

- Never let two packages edit the same file. Shared files belong to one early package, or to you.
- **Freeze the contracts** (names, types, routes, payload shapes) in the plan so parallel packages fit together.
- The first package is usually data: migration, schema, data functions, Zod, the ownership test. It runs alone and is committed before the others start.
- 2 to 6 packages. One means no workflow is needed; more than six means split the feature into stages.
- Docs are never a package; you write them at the end.

**Stop point 1.** Show a table (id, name, model, depends on, files) and the order. Wait for a go-ahead or changes.

## 3. Build

- `git switch -c feat/<feature>` from an up-to-date `main`; commit the spec and plan there.
- Dependent packages run one at a time in this checkout. Independent packages run at the same time, each with `isolation: "worktree"`.
- **Worktrees are cut from `main`, not from the feature branch.** Every worktree brief starts with: "First run `git fetch` if needed and `git reset --hard feat/<feature>`, then confirm `git log -1` shows <commit>."
- Brief each agent so it stands alone (it knows only CLAUDE.md and the brief):

  ```
  Package: wp<N> <name>   (test database: <name>_wp<N>_test)
  Start: <the worktree reset line, if in a worktree>
  Feature and spec: <one paragraph> - docs/specs/<feature>.md §<sections>, screens <ids> (prototypes in docs/design/screens/, tokens in docs/design/tokens.css: use tokens, never raw values)
  Already in place: <files, functions, columns from earlier packages>
  Contracts: <frozen names and types it must use or provide>
  Do / Files you may touch / Done when / Out of scope: <from the plan>
  New package? Import it once for real (node -e "import('pkg')") as well as mocking it in tests.
  ```

- When an agent reports, **check it yourself**: read the diff, rerun the checks. A report is not proof.
- Bring worktree commits onto the feature branch (merge or cherry-pick), then run the checks on the combined branch. After merging, restart any dev server with a clean build folder (stale bundles look like bugs).
- A failed package: fix small things yourself; otherwise send the same agent a follow-up (SendMessage) with what is wrong.
- After any formatting command, check `git show --stat` that no file was emptied.

## 4. Review

Spawn `reviewer` with the spec path, the package list and `git diff main...feat/<feature>`. Fix every **Must fix** (yourself or by sending it back to the agent that built it) and the cheap **Should fix** items. For UI, check every changed screen in a browser yourself at phone and desktop width, in each theme; implementers have no browser. Put the built screen next to its approved prototype (`docs/design/screens/<id>.html`) at the same width and fix every difference that was not decided on purpose: spacing, type sizes, colours that are not tokens, missing states. Say what you could not check.

## 5. Integrate

Update CLAUDE.md ("Now", layout, commands, env), `docs/decisions.md`, README and `.env.example` where they changed. File every "not checked" item as an issue. Conventional Commits, one topic each.

**Stop point 2.** Tell the user what was built, what the review found and fixed, and what is unchecked. Ask before pushing. On yes: push and open a pull request; CI must pass; the user merges.

## 6. Report and learn

Finish with the PR link, packages and who built them, checks and CI, the review verdict, and what is unchecked. If something about this workflow went wrong, run `/retro` on it so the skill itself changes.
