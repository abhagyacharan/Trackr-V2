---
name: screens
description: Phase 5 of the kit. Draw every screen in the inventory as a static HTML prototype in the chosen design system, with every state, at phone and desktop width, then look at each one rendered, fix it, and lay them all out on one canvas for approval. The approved prototypes are the spec the build copies. Use after design-system, when the user says "design the screens", "mockups", "prototype", "draw the UI", or before building any new screen. Not for choosing the visual direction (that is design-system).
---

# /screens

You draw the app before it is built, in the system `design-system` froze. Changing a prototype costs minutes; changing built code costs code, tests and docs.

Run in a fresh session or subagent with no app code in context. Read: `docs/STATE.md`, the inventory and navigation in `docs/design/flows/`, `docs/design/DESIGN.md`, `docs/design/tokens.css`, and the approved direction specimen in `docs/design/directions/`.

## 1. Set up the canvas

- `docs/design/screens/_base.css`: imports `../tokens.css`, fonts, resets, and the shared components (button, input, chip, sheet, toast, tab bar, sidebar, skeleton, empty state) as classes built only from tokens.
- One file per screen: `docs/design/screens/<id>-<name>.html`, plain HTML and CSS, no build step. If the app will use Tailwind, Tailwind's browser build with the tokens mapped into its theme is allowed, so classes carry over to the build.
- A state switcher at the top of each file (empty, loading, error, filled, plus any others in the inventory) and a light / dark toggle. Every state the inventory lists is drawn, not described.

## 2. Draw, in inventory order

For each screen:

- Content top to bottom from the inventory, with **real-looking data from the brief's world** (names, numbers, dates in the user's locale). No lorem ipsum, no invented metrics on Persuade pages.
- Phone first at 390 × 844, then desktop at 1440 × 900 where the inventory says it differs.
- The rules from DESIGN.md: one primary action per view, within thumb reach on phone; tap targets at least 44 px; state never by colour alone; skeletons that match the real layout; sheets on phone, side panels on desktop.
- Images: real, licensed, or a clearly marked placeholder with the brief for the image. Never fake a photo or illustration with CSS shapes.

## 3. Look at every screen

Open each file in the browser (the built-in browser pane, or Playwright screenshots) at 390 and 1440, in light and dark, in every state. Batch the checks, fix everything one look shows, then look again. Check:

- Alignment and equal edges; nothing clipped, overflowing or jammed against an edge; long names and big numbers fit (`break-ui` helps).
- Hierarchy: the eye lands on the one thing that matters first.
- Contrast (WCAG AA) in both themes; focus visible; keyboard order sensible.
- Every value is a token; nothing in `anti-slop.md` crept in without a reason.
- Consistency across screens: the same component looks and behaves the same everywhere.

## 4. Blind test the core screen

Give the `design-critic` agent the screenshots of the core-loop screens only. If its answers do not match the sentence in DESIGN.md, fix and repeat once.

## 5. The canvas and approval

Write `docs/design/screens/index.html`: every screen as a labelled frame in id order (an `iframe` per screen at its real size), grouped by area, with the flow from `docs/design/flows/` drawn as arrows or listed under each group. Show it to the user (open it in the browser pane, or publish it as a private artifact). Change screens until the user says yes, one item at a time.

Then update `docs/STATE.md`: screens approved, next is `/build` (M0 first). Specs and work packages point at screens by id.

## Motion

Motion is designed here, not invented in the build. For each screen, note in a comment what moves (sheet in, list fold, number change, toast) with duration and curve from DESIGN.md. Use `animate`, `choreograph` or `emil-design-eng` for anything beyond a fade. Never hide content behind an entrance animation.

## Depth

- **Sketch:** core-loop screens, phone only, filled and empty states.
- **MVP:** every screen and state in the inventory, phone and desktop.
- **Launch-ready:** as MVP, plus the marketing site (Persuade mode; `stageshow` for product shots), legal pages, the email templates and the social card.

## Other route: Claude Design

If the user prefers Claude Design, fill `templates/claude-design-prompt.md` (it reads DESIGN.md and the inventory), paste it there, and export the screens into `docs/design/screens/` with the same ids. Everything after (look, blind test, canvas, approval) still applies.
