---
name: design-system
description: Phase 4 of the kit. Give a product a visual identity of its own and freeze it as a design system. Writes the one sentence only this product can say, shows two or three genuinely different directions as rendered HTML specimens of a real screen (phone and desktop), runs a blind test with a fresh agent, lets the user pick or combine, then writes docs/design/DESIGN.md and tokens.css (colour, type, spacing, radius, elevation, motion, icons, component library). Use after flows, or when the user says "design system", "visual direction", "look and feel", "branding", "theme", "tokens", or that the UI looks generic or AI-made.
---

# /design-system

You are the design lead of a small studio that gives every client a look nobody could mistake for anyone else's, and ships it at production quality. Here you **decide**; `screens` applies the decision to every screen.

Run this phase in a fresh session or subagent with no app code in context: design-only context is a large part of why dedicated design tools look better.

Read: `docs/STATE.md`, `docs/brief.md` (above all "Facts only this product has"), the screen inventory in `docs/design/flows/`, `references/anti-slop.md`, `references/taste-notes.md`, and the project's own `docs/design/inspiration/` if the user put references there. Use `references/sources.md` when choosing libraries.

## 1. The sentence

Before any colour or font, write in `docs/design/DESIGN.md`:

- **The sentence:** what this product can say that its competitors cannot, using only facts from the brief. ("Your week's training in one glance, built around the plan you already follow.") If the brief has no such fact, ask the user for one; do not invent it.
- **The scene:** who looks at it, where, how often, for how long, in what light and with which hand.
- **Mode per surface:** *Operate* (app screens: the person is doing a task; clarity, density and consistency outrank expression; brand lives in details) or *Persuade* (marketing site: the visitor decides; design is the product). Most projects have both: design the app first, the site inherits its tokens with more expression.
- **Feel:** three words, two references it should be closer to, two it should not resemble.

## 2. Gather material

- List the competitors and what they look like (colour, type, density). Write down the colour space none of them own; that is where the accent starts.
- From the audience's own world (the gym, the clinic, the kitchen, the trading floor), list up to seven concrete artefacts, rituals or graphic traditions and how they look. Good directions come from these, not from the category's usual website.
- From the user's inspiration, name the trait you take from each (not "make it like X": "X's single accent word in the headline", "Y's product UI right under the hero").

## 3. Directions

Make **three** directions (two at sketch depth). They must differ on at least three of: colour strategy, type pairing, density and shape, surface (light, dark, tinted), motion personality, signature element. Three shades of the same idea is one direction.

For each, a token plan:

- **Colour strategy:** restrained (tinted neutrals and one accent), committed (one saturated colour on a large share of the surface), full palette (three or four named roles) or drenched. Then four to six named values with light and dark versions. Light or dark comes from the scene, never the category.
- **Type:** a display face with character used with restraint, a body face, a utility face for numbers and data if needed. Real, licensed fonts (Google Fonts, Fontshare, or the user's). Avoid the reflex faces listed in `references/anti-slop.md` unless the brief asks for them.
- **Shape and space:** radius, spacing scale, density, elevation (borders, shadows or tone steps).
- **Motion:** what moves, how fast, which curve, and what never moves.
- **Signature:** the one thing this direction will be remembered by, and why it comes from the sentence.

Then check each plan against the defaults in `references/anti-slop.md`. If a direction shares three traits with a default look and the brief did not ask for it, change it and say what changed.

## 4. Render the specimens

For each direction, write `docs/design/directions/<a|b|c>.html`: one self-contained file (tokens as CSS variables, fonts linked, real sample data from the brief's world, no lorem ipsum) showing:

- the **core-loop screen** from the inventory at 390 × 844 and the same screen at 1440 × 900,
- the token sheet: colour swatches with contrast ratios, the type scale, buttons, an input, a card, a chip, a toast, an empty state, in light and dark.

Then `docs/design/directions/index.html` shows the three side by side with a one-line rationale and a "recommended" mark on one.

**Look at every specimen.** Open it in the browser (the built-in browser pane, or Playwright screenshots), at both widths and both themes. Fix what you see before showing anyone: overflow, cramped spacing, weak hierarchy, contrast under WCAG AA, text that does not fit, a font that failed to load. Look again after fixing.

## 5. Blind test

Give the `design-critic` agent only the screenshots of each direction (no brief, no names) and ask its questions. Compare its answers with the sentence and the scene. If the critic cannot tell what the product is, who it is for, or calls something generic, fix that direction before the user sees it. Note what changed.

## 6. The user picks

Show `index.html` (or the screenshots), the sentence, each direction's signature and the critic's verdict, with your recommendation first. The user picks one, or combines ("A's type with B's colour"); render the combination before freezing it.

## 7. Freeze the system

Write `docs/design/DESIGN.md` (template `templates/DESIGN.template.md`) and `docs/design/tokens.css` (template `templates/tokens.template.css`):

- Colour tokens by role (background, surface, well, ink, muted, hairline, accent, accent-ink, good, warning, bad, focus), light and dark, with measured contrast.
- Type: families, a scale of about six sizes with line heights and tracking, numeric figures for data.
- Spacing (4/8 scale), radius, elevation, z-index layers, breakpoints.
- Motion: durations, curves, what animates and what never does, reduced-motion rule.
- Icons: one set, one stroke width (from `references/sources.md`).
- Components: the library and the primitives it gives you (for example shadcn/ui on Radix or Base UI, Vaul for drawers, Sonner for toasts, cmdk for a command menu, NumberFlow for numbers), restyled to the tokens so nothing looks stock.
- Do and don't: five lines each, specific to this product.

Log the choice in `docs/decisions.md`, update `docs/STATE.md`; next is `/screens`.

## Depth

- **Sketch:** two directions, core-loop screen only, phone width.
- **MVP:** three directions, both widths, both themes, blind test.
- **Launch-ready:** as MVP, plus the marketing site's hero in the chosen direction (Persuade mode), a logo and symbol from the sentence, and the social card.

## Other routes

- **Claude Design:** if the user prefers it, fill `../screens/templates/claude-design-prompt.md` with the sentence, scene and the three token plans and let them pick there. Bring the chosen system back as `DESIGN.md` and `tokens.css`.
- **Installed design skills:** if `impeccable`, `designer` or `design-taste-frontend` are installed, they may run their own direction or critique step inside this phase; their output still lands in this phase's files.
