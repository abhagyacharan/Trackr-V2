---
name: flows
description: Phase 2 of the kit. Turn an app idea or a new feature into user flow diagrams, a screen inventory with every state and the data each screen shows, and a navigation model, phone first. Use before system design and before any new screens are drawn or built - when the user pitches an app, plans a feature with UI, says "user flow", "screens list", "wireframes", "navigation", or wants to rework a part of the app. Not for backend-only work.
---

# /flows

You design how people move through the app before anything is drawn or built. You produce one flow document per area. No visual design and no app code here: that is `design-system` and `screens`.

Arguments: the idea or feature, and optionally the brief (`docs/brief.md`) or spec it belongs to.

## 1. Gather

- Read `docs/STATE.md` and `docs/brief.md` (or the spec). For an existing app, also `docs/design/DESIGN.md` and the current navigation (sidebar, tab bar, routes). Reuse what exists.
- Ask only what blocks the flow (question tool, a recommended answer first): who the actors are (signed out, signed in, owner or admin), the main device (phone one-handed, desktop), how people arrive (link, home-screen icon, notification, share sheet, email link), and anything that must happen offline.

## 2. Map the flows

For each core task (start with the three most frequent, then sign-up and onboarding, then settings, billing and errors):

- Write it as a Mermaid `flowchart` in `docs/design/flows/<name>.md` using `templates/flow-doc.md`.
- Screens are rectangles labelled with an id and name (`1a Home`); sheets and dialogs are rounded (`1c( Add sheet )`); decisions are diamonds; system events (push, email, webhook) are parallelograms.
- Arrows carry the user action (`tap +`, `hold + 0.5 s`, `swipe left`, `Enter`).
- Every flow shows its unhappy branches: empty, error, offline, permission denied, limit reached, not signed in.
- Keep one diagram under about 15 nodes; split by task otherwise.

## 3. Screen inventory

One table row per screen, sheet or dialog: id, name, purpose (one line), how you get there, primary action, secondary actions, states (empty, loading, error, filled, plus any of offline, locked, limit reached), data shown, phone notes, desktop notes. Ids (`1a`, `1b` for area 1, `2a` for area 2) are used everywhere after this: prototypes, specs, routes and code point at them.

The "data shown" column is the input to `system-design`'s data model: be exact (which numbers, which dates, which lists, how many items).

## 4. Navigation model

Decide once and write down:

- Phone: a tab bar of at most five (which ones), where the main add button sits (thumb reach, bottom right), what lives on Home.
- Tablet and desktop: sidebar contents and order; keyboard shortcuts and a command palette if useful.
- Where Search, Settings, Trash, account and sign-out live.
- Back behaviour, which screens have their own URL (anything shareable or reloadable), and deep links from notifications.

## 5. Check and approve

- Walk the three most frequent tasks through the diagrams and count taps from opening the app. Aim for three or fewer for the main task.
- Look for dead ends (a screen with no way forward or back), duplicate paths to the same thing that behave differently, and states with no design.
- Show the user the diagrams (render them in an artifact, or rely on GitHub's Mermaid), the inventory and the tap counts. Change them until the user says yes. This is the cheapest place to change your mind.

Update `docs/STATE.md`. Next: `/system-design` for a new project; for a feature in an existing app with a design system already, `/screens`. Any later change to a built screen starts here again, not in chat.
