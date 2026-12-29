# The website (0a Home): design system

> **Status:** built 2026-12-29 on `feat/site-calibrated`. It replaces "Chalk & Iron". What the page contains and links to: `docs/specs/landing.md`. The app's own system stays `DESIGN.md`; the website uses the same tokens and adds only what is listed here. There is no prototype: the maker gave free rein, so the code is the reference.

## The idea

**The page is a barbell, and scrolling loads it.** Trackr's palette is the colour code of calibrated plates, so each plate is a section and means what its colour means in the app.

| Plate | Bar | Section | Says |
| --- | --- | --- | --- |
| 25 kg red | 20 → 70 kg | PRs | a record flags itself |
| 20 kg blue | → 110 kg | Fitbit | sleep and activity next to your lifts |
| 15 kg yellow | → 140 kg | Logging | two taps, also with no signal |
| 10 kg green | → 160 kg | Streak | rest days do not cost you |

Each plate rolls in until its face is the screen, holds while you read, then shrinks and slides onto the sleeve. At the end you **press and hold to lift** the 160 kg you loaded; three white lights if you hold to the lockout.

**Show, don't claim.** The demos are the app's own components (the dial, set chips, streak card, habit tiles) and the app's own PR rules, on made-up data that says so.

## Rules

- **Colour:** a section is flooded with one plate colour. Yellow over a large area is allowed here only; in the app it stays for the one primary action. Text on a plate uses that plate's `--on-*` token.
- **Type:** Big Shoulders at `--site-mega`, `--site-hero`, `--site-title`; the nav's kilos gain weight as the bar does. Body text is `--site-lede`.
- **Motion:** things are heavy. They drop, roll and knock with `--site-drop`; nothing fades up on scroll. Only the scroll, a finger or a hold moves the stage.
- **Sound:** off until the visitor turns it on; made in code (WebAudio), no files.
- **Light:** one sun and shadows on the floor. A plate's face must match its token at rest (tune the light, not the colour).
- **Judges' lights:** `--judge-*`, the same in both themes.

## The stage

`src/modules/landing/stage/`: three.js, one fixed canvas behind the words, 1 unit = 1 CSS pixel at z = 0.

| File | Does |
| --- | --- |
| `timeline.ts` | pure: scroll position → where each plate is |
| `roll.ts` | pure: plates rolling and knocking on a floor |
| `lift-sim.ts` | pure: the hold-to-lift bar, its bend and its drop |
| `geometry.ts`, `glyphs.ts` | plates, bar and lettering as geometry; no model or font files. `scripts/make-glyphs.py` writes the glyphs |
| `stage.ts` | the scene |
| `sound.ts` | the sounds |

`../motion.tsx` joins the stage to the page and `../bus.ts` joins it to the lift button.

## The still page

The same content, each section a flat field of its colour, the bar as an SVG. It shows for: reduced motion, no WebGL 2, no graphics card, a window under 480 px high (a phone on its side), a lost WebGL context, no script, and `?gl=0`. `?gl=1` draws the stage even without a graphics card (the e2e test).

## Cost

three.js is about 154 kB gzipped in a chunk of its own, fetched after the page is up and only when the stage will run. The service worker leaves it out of its precache, so an installed app never downloads it.
