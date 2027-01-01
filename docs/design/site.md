# The website (0a Home): design system

> **Status:** built 2026-12-29 on `feat/site-calibrated`, revised twice on 2027-01-01 from the maker's notes. It replaces "Chalk & Iron". What the page contains and links to: `docs/specs/landing.md`. The app's own system stays `DESIGN.md`; the website uses the same tokens and adds only what is listed here. There is no prototype: the maker gave free rein, so the code is the reference.

## The idea

**The page is a barbell, and scrolling loads it.** Trackr's palette is the colour code of calibrated plates, so each plate is a section and means what its colour means in the app.

| Plate | Bar | Section | Says |
| --- | --- | --- | --- |
| 15 kg yellow | 20 → 50 kg | Logging | pick a lift, two taps, also with no signal |
| 25 kg red | → 100 kg | PRs | a record flags itself |
| 20 kg blue | → 140 kg | Activity | sleep and activity next to your lifts, and every set on your heart rate |
| 10 kg green | → 160 kg | Streak | rest days do not cost you |

Each plate rolls in from the left until its face is the screen, holds while you read, and rolls off to the right. Behind it is the bar, and **a pair of that plate slides in from both sides of the screen onto its two ends**.

The hero stands still: the headline and two screens of the app. The plates start with the first scroll.

**Show, don't claim.** The demos are the app's own components (the dial, set chips, streak card, habit tiles) and the app's own PR rules, on made-up data that says so.

## Rules

- **Colour:** a section is flooded with one plate colour. Yellow over a large area is allowed here only; in the app it stays for the one primary action. Text on a plate uses that plate's `--on-*` token.
- **Type:** Big Shoulders at `--site-mega`, `--site-hero`, `--site-title`; the kilos gain weight as the bar does. Body text is `--site-lede`.
- **Motion:** things are heavy. They roll and land with `--site-drop`, and only the scroll moves the stage. Nothing moves on its own, and nothing passes through anything else. A card that changes size grows or shrinks to fit (`Sheet` in `demos.tsx`). Nav links jump without a scroll animation.
- **Text reads in** (`read.tsx`, `reveal.ts`): headings and lines fill in word by word as they scroll up, tied to the scroll with a top speed, and finish by themselves when the scrolling stops. Words never un-read, and text on screen at load is never hidden.
- **Links** in the nav (Sign in too), under Your data and in the footer underline from left to right on hover (`.ul`).
- **The bar** is seen straight on and level, in the middle of the screen; on a narrow screen it is a shorter bar, so the plates stay big. The floor is one plate radius under it, so every plate stands on it.
- **Light:** one high, central sun, so both ends are lit and shaded alike, and the shadow lies under each plate. A plate's face must match its token at rest (tune the light, not the colour).
- **Phones:** the case is `--phone-case`, the same in both themes.

## The stage

`src/modules/landing/stage/`: three.js, one fixed canvas behind the words, 1 unit = 1 CSS pixel at z = 0.

| File | Does |
| --- | --- |
| `timeline.ts` | pure: scroll position → where each plate is |
| `geometry.ts`, `glyphs.ts` | plates, bar and lettering as geometry; no model or font files. `scripts/make-glyphs.py` writes the glyphs |
| `stage.ts` | the scene |

`../motion.tsx` joins the stage to the page.

## The footer

From 1024 px the page is a sheet that lifts off the footer (`.reveal-foot`, only when the footer fits the window). Under it: one big line, the links and a dotted barbell that loads as the sheet lifts (`iron.ts`), its plates in the page's order: yellow, red, blue, green from the collar out. On a phone it follows the page as usual.

## Sign up and sign in (0b, 0d)

`src/modules/auth/components/door.tsx`: half the window is a plate colour with one line in `--site` size type and a screen of the app, the form is the other half; on a phone the colour is a band on top. Yellow is sign up, red is sign in. Google comes first when it is configured, then the email form. The prototypes 0b and 0d show the older column; the code is the reference.

## The still page

The same content, each section a flat field of its colour, with no bar and no kilos between them. It is the page on every phone, folding phone and upright tablet (`WIDE` in `wide.ts`: the stage needs 1024 × 480 px), and it also shows for reduced motion, no WebGL 2, no graphics card, a lost WebGL context, no script, and `?gl=0`. `?gl=1` draws the stage even without a graphics card (the e2e test). Turning a tablet or unfolding a phone past that width starts the page again as the other kind.

The three sets play by themselves there (`startClimb` in `motion.tsx`): one number knocks the last one out, and the PR turns the page red, into the red section. With reduced motion they stand as a list.

## Every screen

- **Under 640 px:** one column; the hero shows one whole phone with room under it before the yellow.
- **640 to 1023 px** (unfolded phones, upright tablets, a phone on its side): the words beside the phone.
- **Under 900 px** Your data is a list: a title in its colour, a line of text, a hairline between them. From 900 px it is the 2 × 2.
- **Under 344 px** (a folding phone's outside screen): headings at 15vw, the app's cards shrink whole.
- `tests/e2e/screens.spec.ts` checks that nothing sticks out sideways at 14 sizes from 280 to 2560 px, on the website and in the app.

## Cost

three.js is about 154 kB gzipped in a chunk of its own, fetched after the page is up and only when the stage will run. The service worker leaves it out of its precache, so an installed app never downloads it. The shaders compile beside the page before the stage shows (`ready` in `stage.ts`). Chrome's software renderer counts as no graphics card: it froze the page for seconds.
