# Trackr logo: The streak

> **Status:** approved 2026-12-14 (concept N, round 5 of `docs/design/logo/`). This folder is the source of truth for the logo. Concept boards: the claude.ai canvas "Trackr logo concepts".

## The idea

The logo is the app's own streak. In Trackr your streak is a barbell: every week you train puts one plate on the bar, in the order calibrated plates go on (red, blue, yellow, green), and this week's plate is a dashed outline that fills as you train (here three of four gym days). The brand and the product are one drawing: `src/components/loaded-bar.tsx` draws the same bar on Today and the welcome screen.

## Parts

| Part | Use | Files (`svg/`) |
|---|---|---|
| Mark | the picture alone: app icon, avatar, favicon art | `trackr-mark-{dark,light,black,white}.svg` |
| Small-size cut | 16–32 px: two plates and this week's (solid outline) | `trackr-mark-small-{dark,light}.svg` |
| Horizontal lockup | headers, the website, documents (the default) | `trackr-horizontal-{dark,light,black,white}.svg` |
| Stacked lockup | square spaces: splash, social, stickers | `trackr-stacked-{dark,light,black,white}.svg` |
| Wordmark | where the mark is already near, or there is no room for it | `trackr-wordmark-{dark,light,black,white}.svg` |

`dark` and `white` are for dark backgrounds, `light` and `black` for light ones. Colour versions are the default; one-colour versions are for single-colour printing, embossing, and photos where colour fights the picture.

The wordmark is **TRACKR** in Big Shoulders Display 800 (SIL Open Font License), drawn as outlines with tracking +40/1000 and hand-kerned pairs, so no font is needed to show it.

## Colour

The plate colours are the design system's tokens, so the logo always matches the app.

| Part | Dark backgrounds | Light backgrounds | Token |
|---|---|---|---|
| Plate 1 | #D8322C | #D8322C | `--pr-fill` |
| Plate 2 | #2F67D8 | #2F67D8 | `--act-fill` |
| Plate 3 and this week | #F4C430 | #F4C430, 2 px edge #B88A00 | `--accent`, `--accent-edge` |
| Plate 4 | #4FC174 | #1D6B37 | `--good` |
| Bar and collar | #ABA59B | #5C5750 | `--muted` |
| Wordmark | #F3F0E9 | #1A1816 | `--ink` |
| Bore stripe | the plate's colour with 18 % black | same | `--bore` |
| Icon background | #141312 rubber black | (icons are always dark) | `--background` (dark) |

## Size and space

- **Clear space:** one plate width (31 units in the 256 grid, about 13 % of the mark's width) on every side. Nothing else enters it.
- **Minimum sizes:** the full mark at 48 px wide on screen (12 mm in print). Below that, use the small-size cut, which holds down to 16 px. The horizontal lockup at 120 px wide.
- **Lockup proportions:** horizontal: word cap height = 64 % of the plate height, centred on the bar, gap = one plate plus its gap. Stacked: the word is as wide as the mark, 34 units under it.

## Icons (`png/`, sources in `icons-src/`)

| File | Size | Where |
|---|---|---|
| `icon-192.png`, `icon-512.png` | 192, 512 | PWA manifest, `purpose: any` (desktop install, Android) |
| `icon-maskable-512.png` | 512 | PWA manifest, `purpose: maskable`: the mark sits inside the 80 % safe circle |
| `apple-touch-icon.png` | 180 | iPhone home screen; full-bleed square, iOS rounds the corners |
| `favicon.ico` | 16, 32, 48 | browser tab (`src/app/favicon.ico`) |
| `icons-src/favicon.svg` | any | browser tab, SVG (`public/icons/icon.svg`) |
| `google-oauth-logo-120.png` | 120 | Google Cloud console → OAuth consent screen → App logo (upload by hand) |
| `app-icon-1024.png`, `app-icon-rounded-1024.png` | 1024 | store listings, social avatars, presentations |
| `trackr-horizontal-{dark,light}-1200.png` | 1200 × 300 | email headers, READMEs, slides |

The app already uses the first five; the Google logo is uploaded in the console (it shows on the consent screen after Google reviews it).

## Don't

- Don't recolour the plates, reorder them, or add a fifth colour. The order is the app's.
- Don't fill this week's plate completely, or remove it: the open plate is the idea.
- Don't stretch, slant, outline, shadow or put the mark on a gradient or a busy photo.
- Don't put the colour mark on a mid-tone background: use rubber black, concrete, white, or a one-colour version.
- Don't set the word in another font or retype it: use the outlined files.

## Known risk

Red, blue, yellow and green in a row read close to Google's colours at a glance. Accepted on 2026-12-14 because they are the app's real plate colours; the bar, the bore stripes and the open plate keep it Trackr's. Check this when the app is shown next to Google sign-in.

## Rebuilding

The files are generated from the concept code (round 5). To change a dimension, edit the generator and re-export rather than editing the SVGs by hand; a trademark search has not been done.
