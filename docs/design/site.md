# The website (0a Home): design system

> **Status:** built 2026-12-29 on `feat/site-calibrated`, revised 2027-01-01 after the maker's first look. It replaces "Chalk & Iron". What the page contains and links to: `docs/specs/landing.md`. The app's own system stays `DESIGN.md`; the website uses the same tokens and adds only what is listed here. There is no prototype: the maker gave free rein, so the code is the reference.

## The idea

**The page is a barbell, and scrolling loads it.** Trackr's palette is the colour code of calibrated plates, so each plate is a section and means what its colour means in the app.

| Plate | Bar | Section | Says |
| --- | --- | --- | --- |
| 15 kg yellow | 20 → 50 kg | Logging | pick a lift, two taps, also with no signal |
| 25 kg red | → 100 kg | PRs | a record flags itself |
| 20 kg blue | → 140 kg | Activity | sleep and activity next to your lifts |
| 10 kg green | → 160 kg | Streak | rest days do not cost you |

Each plate rolls in until its face is the screen and holds while you read. Then it splits in two and **one slides onto each end of the bar**, as you load a real one.

The hero stands still: the headline and two screens of the app. The plates start with the first scroll.

**Show, don't claim.** The demos are the app's own components (the dial, set chips, streak card, habit tiles) and the app's own PR rules, on made-up data that says so.

## Rules

- **Colour:** a section is flooded with one plate colour. Yellow over a large area is allowed here only; in the app it stays for the one primary action. Text on a plate uses that plate's `--on-*` token.
- **Type:** Big Shoulders at `--site-mega`, `--site-hero`, `--site-title`; the nav's kilos gain weight as the bar does. Body text is `--site-lede`.
- **Motion:** things are heavy. They roll and land with `--site-drop`, and only the scroll moves the stage. Nothing moves on its own. Nav links jump without a scroll animation.
- **Text reads in** (`read.tsx`, `reveal.ts`): headings and lines fill in word by word as they scroll up, tied to the scroll with a top speed, and finish by themselves when the scrolling stops. Words never un-read, and text on screen at load is never hidden.
- **Links** in the nav, under Your data and in the footer underline from left to right on hover (`.ul`).
- **Sound:** off until the visitor turns it on; made in code (WebAudio), no files.
- **Light:** one sun and shadows on the floor. A plate's face must match its token at rest (tune the light, not the colour).
- **The gym clock:** `--led-*`, the same in both themes. `--led-housing` is also the phones' case.

## The stage

`src/modules/landing/stage/`: three.js, one fixed canvas behind the words, 1 unit = 1 CSS pixel at z = 0.

| File | Does |
| --- | --- |
| `timeline.ts` | pure: scroll position → where each plate is |
| `geometry.ts`, `glyphs.ts` | plates, bar and lettering as geometry; no model or font files. `scripts/make-glyphs.py` writes the glyphs |
| `stage.ts` | the scene |
| `sound.ts` | the sounds |

`../motion.tsx` joins the stage to the page.

## The footer

From 1024 px the page is a sheet that lifts off the footer (`.reveal-foot`, only when the footer fits the window). Under it: the links, a gym clock in the visitor's own time (`seg7.ts`) and a dotted barbell that loads as the sheet lifts (`iron.ts`). On a phone it follows the page as usual.

## Sign up and sign in (0b, 0d)

`src/modules/auth/components/door.tsx`: half the window is a plate colour with one line in `--site` size type and a screen of the app, the form is the other half; on a phone the colour is a band on top. Yellow is sign up, red is sign in. Google comes first when it is configured, then the email form. The prototypes 0b and 0d show the older column; the code is the reference.

## The still page

The same content, each section a flat field of its colour, the bar as an SVG. It shows for: reduced motion, no WebGL 2, no graphics card, a window under 480 px high (a phone on its side), a lost WebGL context, no script, and `?gl=0`. `?gl=1` draws the stage even without a graphics card (the e2e test).

## Cost

three.js is about 154 kB gzipped in a chunk of its own, fetched after the page is up and only when the stage will run. The service worker leaves it out of its precache, so an installed app never downloads it. The shaders compile beside the page before the stage shows (`ready` in `stage.ts`). Chrome's software renderer counts as no graphics card: it froze the page for seconds.
