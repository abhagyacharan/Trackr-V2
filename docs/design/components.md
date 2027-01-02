# Trackr: component plan

> **Status:** draft 2026-12-14, for M1 (the maker reviews it before the M1 build). Every component in the app comes from a maintained library first, restyled to `tokens.css`; we write our own only where no library has it (the plate bar, the charts, the muscle icons). The screens in `docs/design/screens/` stay the spec for how each one looks; this file says where its code comes from.

## Rules

1. **Library first.** Before building a component, look here. If it is listed, install it from its source (the shadcn CLI copies the code into `src/components/ui/`, so we own and restyle it). If it is not listed, find a maintained source (shadcn registry, Base UI, Animate UI, Dice UI, Origin UI) and add a row here before writing code.
2. **Restyle to tokens only.** Library defaults (shadcn's neutral palette, its radii and shadows) are replaced by our tokens; `pnpm check:tokens` fails on raw values.
3. **Behaviour stays the library's.** Focus handling, keyboard, ARIA, gestures and animation physics are what we take a library for: do not rewrite them.
4. **One component per job.** No second button, sheet or toast style. The kit page `/dev/kit` shows every one, in both themes.
5. **Check it rendered.** Each component is checked in a browser at phone and desktop width, in both themes, next to its prototype, before a screen uses it.

## Foundations (installed in M1's first package)

| Package | Why | Notes |
| --- | --- | --- |
| shadcn/ui (CLI, `components.json`) | the base kit: accessible Radix primitives, code we own | Tailwind 4 setup; style `radix-vega` (shadcn 4's name for the classic New York look); its colour names mapped onto our tokens in `globals.css` (not `muted`, `accent`, `background`: ours mean other things); `utils` alias points at `@/lib/cn` |
| `motion` | shared-layout and spring animation (tab pill, PR chip, sheet content) | respects reduced motion (`MotionConfig reducedMotion="user"`) |
| `@base-ui/react` (renamed from `@base-ui-components/react`) | Drawer (sheets) and NumberField (weight and reps) | 1.9.0: Drawer is stable (swipe to dismiss, snap points), so no Vaul fallback (checked 2026-12-14). `src/components/ui/sheet.tsx` wraps it; `responsive-sheet.tsx` picks sheet, dialog or popover by width |
| `sonner` | toasts with Undo | via shadcn's `sonner` wrapper |
| `@number-flow/react` | animated numbers (set values, totals, streak) | |
| `cmdk` | the exercise search list in 1d | via shadcn `command` |
| `@dnd-kit/*` | reordering split days (0k, 4b) | via Dice UI `sortable`, registry URL `https://diceui.com/r/styles/radix-vega/sortable.json` (the old `/r/sortable` is gone); brings `@base-ui/utils` |
| `lucide-react` | icons | already installed; muscle icons stay our own SVG |

## Components by area

### App shell

| Component | Screens | Source | Notes |
| --- | --- | --- | --- |
| Tab island (phone) with sliding pill | all tab roots | **Animate UI** "tabs / highlight" pattern on Motion `layoutId`, or Motion Primitives `AnimatedBackground` | Fixes M0: the shell moves into `(app)/layout.tsx` so the island persists across tabs and the pill slides (base 200 ms, ease-out) instead of re-rendering. Icon 24 px over label, equal columns, label one line |
| Desktop panel nav | all tab roots | same component, vertical | the pill slides vertically |
| + button (Log an exercise) | 1a and tab roots | shadcn `button` (icon size), our accent styles | turns on in M1 |
| Page title, wordmark | all | ours (type tokens only) | already built |

### Actions and inputs

| Component | Screens | Source | Notes |
| --- | --- | --- | --- |
| Button (primary, secondary, ghost, danger, pill, small, icon, block, busy) | everywhere | shadcn `button` + `spinner` | replaces our M0 button; one primary per view |
| Text field with label, hint, error | 0b–0f, 0k, 1e | shadcn `field`, `input`, `label` | replaces our M0 field |
| Password field | 0b, 0d, 0f | shadcn `input-group` (input + Show/Hide button) | replaces our M0 password field |
| Search with clear | 1d | shadcn `input-group` inside `command` | |
| Choice cards (one of several) | 0h units, 0j split | shadcn `radio-group` with the `field` choice-card pattern | |
| Segmented control | 0i, 1e (kg/lb), 1b, 2a (sort), 2b (range) | shadcn `toggle-group` (single) + Motion pill | same sliding pill as the tabs |
| Number picker (days a week) | 0i | shadcn `toggle-group` | |
| Weight and reps steppers | 1b set row | Base UI `NumberField` (increment, decrement, scrub) | values in grams under the hood; steps 2.5 kg / 5 lb |
| Switch | 1e | shadcn `switch` | |
| Haptics (helper + 4a row) | 1b, 1c, 1a, 4a, 4g, 4i | ours: `src/lib/haptics.ts` (`haptic(kind)`, `useHapticsEnabled`); the 4a row is a `SettingsRow` + shadcn `switch` | per device, hidden when unsupported; vibrate on Android, hidden-switch tap on iPhone |
| FadeIn + SkeletonMark | every screen with a skeleton | ours: `src/components/ui/fade-in.tsx` | data fades in over its skeleton (base duration, ease-out, opacity only); only right after a skeleton, never on an instant render or with reduced motion; a desktop panel inside fades on its own |
| Subgroup chips | 1d, 4c add sheet | ours: `src/modules/exercises/components/subgroup-chips.tsx`, kit `Toggle` restyled | outlined chips, filled when pressed; 1e's subgroup is a shadcn toggle group |
| Theme switch (4a Preferences) | 4a | shadcn `toggle-group` (segment), as the units control | Light / Dark, per device (`src/lib/theme.ts`) |
| Muscle chips (filter) | 1d, 1e | shadcn `toggle-group` (multiple), styled as chips | text only, no icon (2026-12-17) |
| Keyboard hint | 1b, 1d (desktop) | shadcn `kbd` | |

### Lists and content

| Component | Screens | Source | Notes |
| --- | --- | --- | --- |
| Row (lead icon, name, sub, trailing) | 0k, 1a, 1c, 1d | shadcn `item` | the list look in every screen |
| Group header | 1d | shadcn `item` group / our heading token | |
| Sortable list with handles | 0k, 4b | Dice UI `sortable` (dnd-kit) | touch and keyboard reordering |
| Empty state | 0k, 1d | shadcn `empty` | |
| Skeleton | 0j, 1d, 1a | shadcn `skeleton` | shaped like the real layout |
| Card / well | 0i, 1a | ours (two classes, tokens) | too small to need a library |
| Badge, tag, PR tag | 0j, 1b | shadcn `badge` | PR chip pops with Motion (1 → 1.06 → 1, 120 ms) |
| Step list (install hint) | 1f | ours | an ordered list with icons |
| Set chip (tap to edit, swipe to delete) | 1b | ours on Motion `drag` (`src/modules/lifts/components/set-chip.tsx`) | no library has a swipeable chip; the PR tag and pop follow the PR tag row; a Delete button does the same as the swipe |
| Banner, error card, offline note | auth, 1a | shadcn `alert` | replaces our M0 versions |
| Habit tile | 1a, Show all sheet | ours: a native `button` with `role="checkbox"` (`src/modules/habits/components/habit-tile.tsx`) | no library has a ring-to-check tile; the ring fills green in 120 ms ease-out, no bounce, instant under reduced motion (the duration token is 0 there); ", saved on this phone" for screen readers while a tick waits to sync |
| Show all habits | 1a | `responsive-sheet` (sheet on the phone, dialog on desktop) + habit tiles in one column | spec m2 Q4; "Edit habits" leads to 4d |
| Habit row (handle, name, last-7 squares, options) | 4d | shadcn `item` + Dice UI `sortable` (as 4b) + `responsive-sheet` popover for the row menu (`habit-menu.tsx`) | the seven squares are ours (eight-pixel squares in `good` or hairline); archive folds the row out in 200 ms (a grid-rows transition), Undo in a Sonner toast |
| Suggestion chip | 4d empty | shadcn `button` (secondary, small, pill) | one tap adds the habit |
| Exercise list row | 4e | shadcn `item` + `muscle-icon`; search is `input-group` | the same row look as 1d and 4b; archived ones collapse under "Show archived" with Restore |
| Activity tiles (today's numbers, 7-day averages) | 3a | ours (`src/modules/activity/components/activity-tiles.tsx`; resting heart rate and HRV are `HeartTiles`): surface cards on the grid, numbers via NumberFlow (`AnimatedNumber`) | one grid of six since M8: 2 across on the phone, 3 on desktop; plate blue numbers, muted when access ended; screen readers get "Steps: 8,412" |
| Activity chart card and day card | 3a | shadcn `dropdown-menu` (metric, since M8: a radio group in a menu, the page dimmed and blurred behind it) and `toggle-group` (range, as `segment`) + our `BarChart`; the day card is ours (`day-card.tsx`) | steps first; Sleep, Resting HR, HRV only when granted (sleep in hours, "avg 6 h 58"); today chosen at first; "Gym day" in words beside the ink square; the day card's "Night" line (bed → wake, asleep, bpm resting, ms HRV) only for what is granted |
| Sleep row (sleep tile, "Not allowed · Allow" tile, "Add sleep and heart rate" card) | 3a (M6) | ours (`src/modules/activity/components/sleep-heart.tsx`): surface tiles as the activity tiles, numbers via `AnimatedNumber`, `button` (secondary, small, a link to `/api/google/connect`) and the act `ConnectButton` | no library has a sleep stage bar: a flex row of four token-coloured spans, `aria-hidden`, the stages named in text beside it; durations read "7 hours 12 minutes" (`Duration`); a row of its own under the six tiles (M8); muted when access ended; Allow disabled offline |
| Connect Fitbit card | 3a | ours (`connect-card.tsx`): `button` (act variant, as a link to `/api/google/connect`) + `alert` (bad) for Google's `?error=` | what is read and never read; "Invite-only while in testing · Request access" (mailto `FITBIT_ACCESS_CONTACT`, hidden when unset); disabled offline |
| Settings row (link, button, or a control at the right) | 4a | shadcn `item` (`src/modules/settings/components/settings-row.tsx`) | the same row look as 4b and 4e; a disabled row keeps its place and says "Needs a connection" |
| Units, gym days, time zone | 4a | shadcn `toggle-group` (segment) + `button` (icon) for the stepper + the onboarding `TimeZoneSheet` | saved in place; "Saving…" replaces the units hint; a failure is a Sonner toast with Retry and the old value comes back |
| Account card | 4a | ours (`account-card.tsx`): a card on the surface, the initial on the well | email wraps; "Not confirmed · Resend link" is words, the colour only backs it up; in the desktop panel it steps one tone as every `data-card` |
| Export sheet | 4h | `responsive-sheet` + shadcn `radio-group` (`RadioChoice`) + `alert` + `button` (loading) | the file is fetched and saved from the browser (blob, `download` link), then its name and size show |
| Delete account | 4i | shadcn `dialog` (role alertdialog) on desktop, `sheet` (full) on the phone + `text-field` + `button` (new `danger-fill` variant) | Delete forever is the one filled red in the app; enabled only when the typed email matches |

### Overlays and feedback

| Component | Screens | Source | Notes |
| --- | --- | --- | --- |
| Sheet (phone) | 1b, 1c, 1d, 1e, 1f | Base UI `Drawer` (fallback shadcn `drawer`) | drag to dismiss, snap points for 1d |
| Dialog (desktop) | 1b, 1d, 1e, 1f | shadcn `dialog` | the same content as the sheet; one wrapper picks by width |
| Popover (desktop day switcher) | 1c | shadcn `popover` | |
| Menu | 3a metric, 3d options | shadcn `dropdown-menu` (M8) | 220 px, 44 px rows, the chosen one ticked; `scrim` dims and blurs the page behind it (3a) |
| Start activity | 3b | `responsive-sheet` + `radio-group` (`start-sheet.tsx`) | weight training chosen first and across both columns; the ring at the end of each card |
| Running bar | every tab (M8) | ours (`src/modules/workouts/components/run-bar.tsx`): a link | no library has one; above the tab island with a plain fade behind it, in the panel on desktop; paused in words and by icon |
| Activity row | 3a, 3e | ours (`workout-row.tsx`): links in a list, as 2a's rows | PRs in words as well as red |
| Big clock and its totals | 3c | ours (`running-clock.tsx`): a `role="timer"` that re-renders alone once a second | time worked out from saved times, never counted up; NumberFlow would roll every second |
| Training lists | 3c | 1a's `ExerciseRow` and the log sheet, in `running-view.tsx` | fades out under Log next set, plain fade |
| More menu on an activity | 3c, 3d | `dropdown-menu` (`activity-menu.tsx`) | Rename, Edit times (3d only), Delete; the sheet opens once the menu has given the focus back |
| Rename | 3c, 3d | `responsive-sheet` with `toggle-group` chips and `text-field` (`rename-sheet.tsx`) | the line above Save says what happens to next up (`rename.ts`) |
| Sets per muscle | 3d | ours (`summary-muscles.tsx`): plain bars, the number in words beside them | a list for screen readers |
| Finish?, Still going?, delete, edit times | 3c, 3d | `responsive-sheet` (`finish-sheet.tsx`, `running-still-going.tsx`, `delete-sheet.tsx`, `edit-times-sheet.tsx`) | delete is the solid red button; times are native time fields; Finish always asks, its clock running on |
| Summary cards | 3d | ours (`summary-view.tsx`), rows as 2b's | PRs in words as well as red |
| Heart chart | 3d | ours (`heart-chart.tsx`), an SVG like the other charts | sets marked under the axis; Left / Right go through them; a line over it names the sets and steady cardio when there is any; every state on `/dev/kit` |
| Toast with Undo | 1b, habits | shadcn `sonner` | sits above the island |
| Animated numbers | 1b, 1a, 2a | NumberFlow | |

### Ours, by design

| Component | Why ours |
| --- | --- |
| Plate bar (streak) | the product's signature, an SVG drawn for Trackr (DESIGN.md) |
| Charts (2a, 2b, 3a) | small SVG charts; no chart library (decisions 2026-12-13) |
| LineChart (2b) | `src/components/charts/line-chart.tsx` (+ `line-geometry.ts`): one series, PR days as red dots, 3 y labels, month labels, crosshair and tooltip on tap or hover, Left / Right read each day; viewBox follows the drawn width so text stays at `--text-chart` |
| Sparkline (2a) | `src/components/charts/sparkline.tsx`: the last 8 logged days, 72 × 28, ink line and end dot; `aria-hidden` (the row says the numbers) |
| BarChart (3a) | `src/components/charts/bar-chart.tsx`: one value per day as plate-blue bars with 4 px rounded tops, a dashed average line, an ink square under each gym day; tap or Left / Right (Home / End) choose a bar (the others dim); bars redraw in place (no grow-from-zero); a day without data draws no bar, a 0 a stub; viewBox follows the drawn width |
| Muscle icons | six body-map figures, the trained muscle filled (DESIGN.md, redrawn 2026-12-17) |
| Loaded bar | the signature loading indicator, already built |
| Ready to train tile (3a) | `src/modules/today/components/ready-tile.tsx`: the 1a card's mark and word in a tile, opens the 1g sheet; ours, from the existing mark and sheet |
| Ready strip (1g, M7) | `src/modules/today/components/ready-strip.tsx`: 14 days as dots on a zoomed scale, a shaded normal band, a dashed line at your normal, today labelled in text, a missing night as a dashed stub; a text summary for screen readers |
| Sleep vs lift bars (2b, M7) | `src/modules/progress/components/sleep-lift.tsx`: two bars from a centre line (below / trend / above) in ink, each with its value and day count in text |
| The website's stage and demos (0a Home) | `src/modules/landing/` (`site.md`): three.js for the plates and bar; the demos reuse Dial, SetChip, StreakCard, HabitTile, `toggle-group` and `switch` |
| The sign-up and sign-in page frame (0b, 0d) | `src/modules/auth/components/door.tsx` (`site.md`): our own layout around the existing form fields and buttons |

## Considered, not used in the app

| Library | What it is | Verdict |
| --- | --- | --- |
| [ObsidianUI](https://www.obsidianui.dev) (looked at 2026-12-14) | about 11 animated showcase pieces on Motion + Tailwind, copy or CLI: text effects (flip text, text reel), a draggable marquee, hover image, art gallery, parallax slider, dashboard and status showcases | Made for landing pages, not app controls: none of its pieces is a tab bar, field, stepper, sheet or list. Keep for the marketing site (later); the app's animated numbers stay NumberFlow |

## Open questions for the maker

- Libraries you want considered as well (paste links or skill names).
- Any screen whose component you want to see before the build (a quick render of the island options, say)?
