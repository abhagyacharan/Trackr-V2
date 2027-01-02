# Trackr: design system

> **Status:**
> - Direction **B1 · Calibrated**, picked 2026-12-14 after three rounds.
> - `docs/design/tokens.css` is the source of truth for values. This file holds the why and the rules.
> - Every screen and component uses tokens, never raw values.
> - Reference specimen: `docs/design/directions/b1.html` (Today, log sheet, desktop, token sheet; light and dark). Screenshots are in `directions/shots/b1-*.png`.

## The sentence

**The number you beat, in two taps. Trackr follows the split you actually train and forgives the days you miss.**

Each part comes from the brief and the flows:
- V1's idea was "Log less. Progress more."
- Repeating last time's numbers takes 2 taps.
- The split is a rotation that skipping never shifts.
- The weekly streak forgives rest days.

## Scene and modes

- **Scene, at the gym:** the maker, and people like him, between sets or just after a lift. They stand by a bench or a rack, holding the phone in one hand at arm's length; the other hand may be chalked or holding a dumbbell. Each look takes 5 to 20 seconds, about 5 to 15 times a session, 3 or 4 sessions a week. The light is mixed: harsh overhead fluorescents in one gym, dim mood lighting in another, a window in the morning. Sweat, gloves, noise. Nobody reads a paragraph here.
- **Scene, at home:** on the sofa in the evening, two-handed, a minute or two. They look at progress charts and the week's activity next to gym days. They are calmer and read more.
- **Light and dark:** both scenes happen in both kinds of light, so both themes are first-class. The app follows the system setting until the person picks Light or Dark in Settings → Preferences (per device; no "System" choice, added 2026-12-18). Each direction below has a home theme, chosen from its idea rather than from the category.
- **App screens:** Operate. Clarity, speed and big targets come before expression. The brand lives in the numbers, the PR moment and the streak.
- **Marketing site:** Persuade: one page at `/`, with the same tokens and more expression. Its own rules are in `site.md`.
- **Feel:** *quick, honest, earned*.
  - Closer to a pocket training logbook with a pencil, and the gym's big interval clock that you read from across the room.
  - Not a social fitness feed full of cards and likes, and not a health dashboard of rings and gradients.

## Signature

- **The streak is a loaded bar.** One calibrated plate goes on the bar for each streak week (red, blue, yellow, green in turn). This week's plate is outlined and fills as gym days add up (3 of 4). A forgiven rest week keeps its plate. The seven days sit beside the bar as dots. This comes from "forgives the days you miss".
- **Plates with one job each:**
  - red = PR,
  - yellow = the action,
  - blue = activity,
  - green = done.
- **The rubber floor:** warm black with faint flecks. It sits behind content only, never on cards.

## Colour

Values are in `tokens.css`. Contrast was measured 2026-12-14 against the background (bg), surface and well; WCAG AA needs 4.5:1 for text.

| Role | Dark | Light | Use | Contrast dark (bg / surface / well) | Contrast light |
|---|---|---|---|---|---|
| background | #141312 | #E8E6E1 | page, with flecks | | |
| surface | #1E1C1A | #F6F5F2 | cards, list, sheet, panel | | |
| well | #292724 | #DAD7D0 | dials, chips, secondary buttons, habit tiles on desktop | | |
| ink | #F3F0E9 | #1A1816 | text | 16.3 / 14.9 / 13.1 | 14.2 / 16.2 / 12.3 |
| muted | #ABA59B | #5C5750 | secondary text | 7.6 / 6.9 / 6.1 | 5.7 / 6.6 / 5.0 |
| hairline | #36332F | #C7C3BA | outlines of empty states, dashed plate | decorative | decorative |
| accent (plate yellow) | #F4C430 | #F4C430 | Log set, +, Add exercise, this week's plate | on-accent text 11.3 | on-accent 10.8; 1 px #B88A00 edge in light |
| accent-ink | #F6CF55 | #7A5800 | yellow as text, active tab icon, "Show all" | 12.3 / 11.3 / 9.9 | 5.2 / 6.0 / 4.5 |
| pr (plate red text) | #FF5A52 | #B32420 | PR as text | 6.0 / 5.5 / 4.8 | 5.2 / 5.9 / 4.5 |
| pr-fill | #D8322C | #D8322C | PR disc, PR set chip | white text 4.8 | 4.8 |
| act / act-fill (plate blue) | #5B8EF0 / #2F67D8 | #1F57C4 / #2F67D8 | activity, Fitbit numbers | 5.8 / 5.3 / 4.7 | 5.2 / 6.0 / 4.5 |
| good (plate green) | #4FC174 | #1D6B37 | ticked habit, synced | 8.1 / 7.5 / 6.5 | 5.2 / 6.0 / 4.6 |
| warning | #F4A63A | #845000 | reconnect Fitbit, waiting to sync | 9.2 / 8.4 / 7.3 | 5.4 / 6.2 / 4.7 |
| bad | #FF7A70 | #B3261E | errors (always with words) | 7.3 / 6.7 / 5.9 | 5.2 / 6.0 / 4.5 |
| focus | #F4C430 | #1A1816 | focus ring, 3 px, 2 px offset | 11.3 vs bg | 14.2 vs bg |

**Strategy:** full palette. Four named plate colours sit on a neutral rubber or concrete base, and each colour has exactly one job. Everything else is ink on tone steps. Why: the plates are the one graphic system every gym shares, and blue and neon-on-black are already taken by other apps.

## Type

| Role | Family | Weights | Use |
|---|---|---|---|
| display | Big Shoulders Display (OFL) | 800–900 | day name (uppercase), section headings (uppercase), every number: sets, weights, dials, streak |
| body | Sofia Sans (OFL) | 400–800 | names, labels, buttons, text |

- **Scale:** xs 13/17 · sm 15/20 · base 17/24 · lg 22/26 · xl 32/34 · 2xl 64/56 · 3xl 112/96.
- **Numbers:** `font-variant-numeric: tabular-nums` and display weight 800. "20 × 6" uses a real multiplication sign.
- **Uppercase** for the day name and section headings only (PUSH, HABITS, WORKOUT). Exercise names are sentence case.
- Never use Big Shoulders below 18 px: it gets hard to read.
- Self-host the fonts via `next/font/local` from `directions/fonts/`.

## Space, shape, depth

- **Spacing:** the 4/8 scale. The phone gutter is 16 px.
- **Radius:** sm 6, md 10 (rows, tiles, dials), lg 20 (sheet top), full (chips, switches, round steppers, island, +). Every labelled button is md, the tall ones too (the maker, 2027-01-01).
- **Elevation:** tone steps (background → surface → well). Rows are separated by 2 px gaps of background colour, not lines. Only the tab island and the + button cast a shadow (`--shadow-float`), because they float over content.
- **Targets:** 44 px minimum, 52 px steppers in the sheet, 64 px island and + button, 60 px exercise rows.
- **Cursor:** the hand on everything that can be clicked, "not allowed" when it is off: one rule in `globals.css`, so a new button needs no class. A reorder handle keeps the grab hand.
- **Breakpoints:** 390 (phone), 768, 1024, 1440. From 1024 up, the desktop layout applies.

## Layout

- **Phone, Today (1a):**
  - top to bottom: day header (PUSH · Day 1 of 6 · Change), streak card, HABITS (Show all N) with a 2×2 grid, then WORKOUT (N exercises) with the exercise list.
  - At the bottom: the floating tab island, about 80% wide, with the round yellow + beside it (Add exercise), and a fade behind them.
- **Phone, Log sheet (1b):**
  - Contents: the exercise name, unit, date chip and Done, then weight and reps dials (64–76 px numbers, round ± buttons), today's sets as chips (the PR set is solid red; of several in a day, only the newest), and Log set as a full-width, tall yellow button.
  - Nothing else appears on the sheet. The sheet covers the island.
- **Desktop:**
  - On the left, a 400 px full-height panel: wordmark, date, the day name at 112 px, Change day, the streak card, HABITS, and the tabs at the bottom.
  - On the right: WORKOUT with Add exercise, the exercise list (max 680 px), and a side column (Next up).

## Motion

- **Durations:** fast 120 ms (presses, ticks) · base 200 ms (sheet, plate sliding on) · slow 320 ms (the sheet's first open). Ease-out curve.
- **What moves:**
  - the sheet slides up;
  - a plate slides onto the bar when a week completes;
  - this week's plate fills when you log the first set of a day;
  - numbers change with NumberFlow;
  - the PR chip turns red with one 120 ms scale (1 → 1.06 → 1), plus a haptic on Android.
  - the active tab's pill slides to the new tab (base 200 ms; added 2026-12-14);
- **What never moves:** the list, the headings, the island itself. Nothing loops, and nothing waits behind an entrance animation.
- **Reduced motion:** all durations are 0, and changes happen in place.

## Icons and imagery

- **Icons:** Lucide, stroke 2, at 20 px (24 px in the island).
- **Muscle icons** (added 2026-12-14, redrawn 2026-12-17 as a body map): one small figure on the 24 grid, filled, no stroke, in `--ink`. The body is ink at 30 % and the trained muscle is filled in full: chest (two pecs), back (the figure from behind, lats filled, the spine drawn in `--well`), shoulders (both delts), arms (both forearms and biceps), legs (both legs), core (the waist). They read like the muscle maps of other lifting apps (Hevy, Fitbod, JEFIT) and leave room to fill a subgroup later. They mark exercises by the muscle they train on exercise rows only (1d, 4c, 4e), on a `--well` tile. The muscle chips (1d, 1e, 4c add sheet) are text only: at 16 px the filled part was too small to help. A custom exercise with no muscle shows Lucide `dumbbell`. No emoji: only arms and legs have one, and they look different on every phone. Paths: `docs/design/screens/_app.js` (`MI`) and `src/modules/exercises/components/muscle-icon.tsx`; the directions compared are in `docs/design/directions/muscle-icons.html`.
- **Custom drawing:** the plate bar is our own SVG.
- **Logo** (approved 2026-12-14): the streak bar itself, a plate per week and this week's plate filling. Files, colours, sizes and rules: `docs/design/logo/trackr/README.md`. In the app it is `LogoMark` beside the word in `Wordmark`.
- **No photos or illustrations** in the app. The marketing site (later) uses real screens of the app.
- **Fonts:** both from Google Fonts, SIL OFL.

## Components

- **Sources:** `components.md` lists the library each component comes from (library first, restyled to these tokens).
- **Library:** shadcn/ui on Radix, restyled to these tokens, plus:
  - Base UI Drawer for the sheets,
  - Sonner for toasts (with Undo),
  - NumberFlow for numbers,
  - our own SVG for the streak bar and the charts.
- **Buttons:**
  - Primary is the yellow fill (one per view: Log set, +, Add exercise).
  - Secondary is the well fill.
  - Ghost is text.
  - Danger is a red outline.
- **Overlays:** sheets on the phone, dialogs on desktop. Toasts sit above the island.
- **Skeletons** match the layout: header, streak card, 2×2 tiles, rows.
- **Habit tile:** a ring, then green with a check when done. Tapping it toggles, and it is a checkbox for screen readers.
- **PR:**
  - on a Today row, a red plate disc, with "PR" in the meta text;
  - in the sheet, the set chip turns solid red.
  - Red is never used for anything else except errors, which always carry words.

## Do

- Put the number first: the weight × reps is the largest thing in a row and in the sheet.
- Give each plate colour its one job, and keep that job everywhere (Activity uses blue, PRs red, actions yellow).
- Keep the log sheet to weight, reps, today's sets and Log set.
- Show habits above the exercises, four at a time.
- Use uppercase Big Shoulders only for the day name and section headings.

## Don't

- No hard offset shadows or thick borders (V1's neo-brutal look). Use tone steps.
- No yellow on large areas. It marks the one action.
- No red for anything that is not a PR or an error.
- No extra lines in the sheet ("to beat", PR sentences, history). History lives in Progress.
- No glow, gradients on surfaces, or blue-charcoal darks. The black is warm.

## History of the choice

### Material

### Competitors, and the colour nobody owns

Recalled from knowledge, not checked against the stores this session.

| App | Look |
|---|---|
| Strong | white iOS lists, system blue, SF type, very plain |
| Hevy | bright blue on white or charcoal, social feed of workout cards |
| Fitbod | near-black, coral-red, muscle heat-maps |
| Jefit | blue, dense, busy, ads |
| Boostcamp | dark, blue-purple gradients |
| Liftosaur | light, minimal, indigo |
| Whoop | black, white type, recovery green/yellow/red, strain blue |
| Fitbit app | dark, teal and pink rings |

Blue and dark-with-neon are taken. **Nobody owns warm light surfaces (paper, chalk), lime-yellow (V1's own colour), turf green, or the calibrated-plate colours as a system.** The accents below start there.

### Artefacts from the gym

1. **The paper training log:** a spiral pocket notebook with grid paper, pencil, rows of "100 × 5", PRs circled or highlighted, and tally marks for weeks.
2. **Calibrated plates:** red 25, blue 20, yellow 15, green 10, white 5 kg. Painted faces, numbers stamped in the rubber rim, stacked on a bar.
3. **Rubber flooring:** warm black with coloured flecks, chalk handprints on it.
4. **The turf lane:** a green artificial-grass strip for sled pushes, with chalk-white yard lines and hash marks.
5. **The interval clock:** big red seven-segment digits on the wall, readable from 10 m.
6. **Chalk:** a white bowl of it, white marks on dark iron and on hands.
7. **The dumbbell rack:** numbers engraved on hex heads, ordered left to right, 2.5 kg apart.

### Inspiration

`docs/design/inspiration/` is empty. From the kit owner's taste notes we take: the real product as the hero (populated, believable data); one accent, one place; texture that stays behind the content; restraint everywhere else. On Operate screens that means dense but calm, real data first, and motion only where it explains a change.

### Directions

Specimens are in `docs/design/directions/`, with `index.html` showing all three. Each specimen shows 1a Today and 1b Log sheet (PR state) at 390 × 844 in light and dark, 1a at 1440 × 900, and the token sheet in both themes. All fonts are SIL Open Font License, from Google Fonts, and are kept locally in `directions/fonts/`.

### A · Logbook (light home theme, restrained)

- **Idea:** the pocket training log, made faster. Paper, graphite, and a highlighter for what you beat.
- **Colour:**
  - Ledger-paper neutral tinted faintly green, with graphite ink.
  - One accent: highlighter lime, a nod to V1's #C8F04D. It is never used as a text colour, only as a mark behind ink.
  - The primary button is graphite.
  - Dark theme: graphite page and paper-white ink, with the same highlighter.
- **Type:** Familjen Grotesk for display and numbers (ink traps, a little hand-cut); Figtree for body.
- **Shape and space:** dense ledger rows with hairline rules, radius 6, no shadows. Elevation comes from hairlines and one paper tone step.
- **Motion:** the highlighter stroke wipes in left to right (320 ms) when a PR lands. Nothing else animates beyond 120 ms fades.
- **Signature:** **the highlighter swipe on a PR**, plus **the week as tally marks** (one stroke per gym day, the fifth crossing the four). Both come from "the number you beat". You mark what you beat, like you would in the notebook.

### B · Calibrated (dark home theme, full palette)

- **Idea:** the plates on the floor, made into a system. Warm rubber black, with the four calibrated-plate colours as named roles.
- **Colour:**
  - Rubber black, warm and never blue-charcoal, with chalk-white ink.
  - The four plate colours:
    - plate red is the PR,
    - plate yellow is the primary action,
    - plate blue is activity,
    - plate green is good and synced.
  - Light theme: chalked concrete grey with the same plates.
- **Type:** Big Shoulders Display, an industrial face cut from Chicago signage, for numbers and titles; Sofia Sans for body.
- **Shape and space:** chunky, round where a plate is round, radius 10. Elevation comes from tone steps on the rubber, never shadows.
- **Motion:** plates slide onto the bar with a short ease-out (200 ms). Numbers tick with NumberFlow.
- **Signature:** **the streak is a loaded bar**. Each streak week is a plate on the bar. This week's plate fills as gym days add up (3 of 4), and a forgiven rest week still holds its plate. It comes from "forgives the days you miss".

### C · Turf (both themes, committed colour)

- **Idea:** the sled lane. Turf green covers a large share of the screen, chalk-white numbers sit on it, and yard lines give the scale.
- **Colour:**
  - Committed turf green: the Today header and the whole log sheet.
  - Chalk white on it, and paper white for lists below.
  - Dark theme: a night-turf green, deeper and less saturated, with the same chalk.
- **Type:** Bricolage Grotesque at large optical size for the giant numbers; Onest for body.
- **Shape and space:** soft and big, radius 20, generous padding, the largest touch targets of the three.
- **Motion:** springy. The number to beat rolls, and the weight scrubs along yard-line hash marks.
- **Signature:** **the yard-line scrubber**. In the log sheet the weight sits on a ruler of chalk hash marks, one tick per 2.5 kg. Drag it like walking the lane, or tap ±. The giant "to beat" number sits above it. It comes from "in two taps": the number is the screen.

### Checked against the default looks (`anti-slop.md`)

- **A vs Artisan:**
  - Shares a light paper page and line icons.
  - Avoids cream (the paper is cool green-grey), a terracotta accent (highlighter lime instead), a serif (grotesk instead) and tracked mono labels.
  - 2 traits: kept.
- **A vs Editorial:**
  - Hairlines are shared.
  - No italic serif and no kicker labels.
  - 1 trait.
- **B vs Dark dev tool:**
  - Near-black is shared.
  - The black is warm, not blue. There are four accents rather than one neon, and no glow, grid or terminal.
  - 1 trait.
- **B vs Neo-brutal:**
  - The condensed display face and flat saturated colour are shared.
  - It has no hard offset shadows, which were V1's look and are dropped on purpose.
  - 2 traits: kept, but watch the chips. If they turn into flat saturated blocks, that makes 3.
- **C vs Startup:**
  - Rounded shapes are shared.
  - It has no gradient, no purple, no blob and no glow.
  - 1 trait.
- **All three:**
  - Lucide icons are a known tell, but the stack (CLAUDE.md) uses Lucide for Operate screens, so each direction sets its own stroke weight (A 1.5, B 2, C 2.25) instead.
  - No empty state uses a big icon.
  - No chart uses library colours: charts are our own SVG.

### Blind test (2026-12-13)

The `design-critic` agent saw only the 12 phone screenshots, with no names, brief or explanation. It identified all three as a strength-training log: a split day, last numbers, tap to log weight × reps.

| | Remembered | Generic or unclear | Verdict |
|---|---|---|---|
| A | the highlighter on "20 × 6", the tally marks | a plain list with chevrons under the paper; tally too small; greyed-out habits; dead space in the sheet | clear but generic |
| B | the barbell loaded with plates as the streak | condensed caps and rounded cards read a little like a sports template; the red PR disc can read as an error | distinct and clear; **first for one-handed use between sets** |
| C | the mowed stripes, the chalk circle | the ruler is a known weight-entry pattern and hard to drag with sweaty hands; the light theme barely shows in the green sheet | distinct but less clear; last for one-handed use |

**Changed after the test:**
- A: bigger tally marks, ticked habits no longer greyed out, a shorter sheet.
- B and C: re-shot. Two of B's screenshots and one of C's were taken before the streak bar and ruler fixes, which caused the light/dark mismatch the critic saw.

**Critic's ideas for later:**
- A: the logged sets in the sheet look like highlighted notebook lines.
- B: the barbell becomes the weight control, with plates added as you step. This needs to know which lifts use a barbell; there is no field for that today.
- C: stripes as data, one per training day.

### Round 2 (2026-12-14): three versions of B

The maker's feedback on round 1:
- A is out.
- B is loved: fonts, layout, colour.
- C's desktop layout is loved.

These changes apply to every version:
- **Habits sit under the streak, before the lifts**, as one swipeable row. A long list can never push them off screen.
- **The tab bar is a floating island** about 80% wide. A **separate round + button** (Add exercise) sits beside it on the same line.
- **Desktop uses C's layout:** a full-height panel on the left (day, streak, habits, nav) and the lifts on the right.

The three versions (`directions/b1.html`, `b2.html`, `b3.html`; the page is `directions/index.html`; round 1 is in `round-1.html`):
- **B1 · Calibrated:** exactly the changes above, dark first.
- **B2 · Calibrated Chalk:** light first. Each split day wears a plate colour (Push = blue), which fills the Today header and the desktop panel. Watch out: blue is also activity's colour, and it is the category's colour.
- **B3 · Calibrated Platform:** darker. Lifts are an attempt board with Last next to Today, and a PR lights three white judge lights instead of the red disc.

### Round 3 (2026-12-14): B1 against two different systems

The maker picked B1, asked for two systems that share nothing with it, and made these screen changes (the flows and decision log are updated):
- Today: a "Habits" heading with "Show all N", habits in a 2×2 grid, and a "Workout" heading over the exercises.
- Log sheet: only weight, reps and today's sets. The PR set turns red, with no "to beat" line, PR sentence or last session.

The two new systems:
- **D · Interval** (`d.html`):
  - The gym's interval clock: a black housing with red dot-matrix digits (Doto, big numbers only) on a white wall.
  - Schibsted Grotesk, square corners, 1 px ink rules, light first.
  - Red means live: the action and a PR.
- **E · Pictogram** (`e.html`):
  - The 1972 Olympic look: flat sky-blue and green fields on white, everything lowercase (Albert Sans), and a stick-figure pictogram per split day.
  - PRs are orange.

Blind test:

| Design | Verdict | One-handed use |
|---|---|---|
| B1 | distinct and clear | first |
| E | a distinct banner on a generic base; clear | second |
| D | distinct, but dot-matrix digits read slower | third |

Fixed after the test: B1's PR row used red three times (now only the disc), B1's day letters were too small, and D's dash rows now show a chevron.


### Pick

**B1 · Calibrated**, confirmed by the maker 2026-12-14 after comparing it with D (Interval) and E (Pictogram). Values were adjusted at freeze for contrast:
- dark pr-fill #E23B35 → #D8322C;
- light pr #C42B26 → #B52521 → #B32420 (2027-01-01: PR on a well was 4.49, just under AA);
- light good #22783E → #1D6B37;
- light warning #8F5600 → #845000;
- light yellow fills get a 1 px #B88A00 edge.
