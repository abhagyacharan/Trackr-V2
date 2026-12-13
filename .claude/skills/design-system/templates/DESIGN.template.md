# <App name>: design system

> **Status:** direction <a|b|c> picked <date>. Tokens in `docs/design/tokens.css` are the source of truth; this file is the why and the rules. Every screen and component uses tokens, never raw values.

## The sentence

<What only this product can say, from facts in the brief.>

## Scene and modes

- **Scene:** <who, where, how often, how long, light, hand>.
- **App screens:** Operate. **Marketing site:** Persuade (same tokens, more expression).
- **Feel:** <three words>. Closer to <ref>, <ref>. Not <anti-ref>, <anti-ref>.

## Signature

<The one element people remember, and how it follows from the sentence.>

## Colour

| Role | Light | Dark | Use | Contrast on background |
|---|---|---|---|---|
| background | | | page | |
| surface | | | cards, sheets | |
| well | | | inset areas, inputs | |
| ink | | | body text | |
| muted | | | secondary text | |
| hairline | | | borders, dividers | |
| accent | | | primary action, current place | |
| accent-ink | | | accent used as text | |
| good / warning / bad | | | state (always with a word or icon) | |
| focus | | | focus ring | |

Strategy: <restrained | committed | full palette | drenched>. Why: <...>.

## Type

| Role | Family | Weights | Use |
|---|---|---|---|
| display | | | titles, big numbers |
| body | | | text, controls |
| utility | | | numbers, dates, labels (tabular figures) |

Scale: <xs 12/16 · sm 14/20 · base 16/24 · lg 20/28 · xl 28/34 · 2xl 40/44>. Tracking: <...>.

## Space, shape, depth

Spacing 4/8 scale. Radius: <sm, md, lg, full>. Elevation: <borders | shadows | tone steps>, <how many levels>. Breakpoints: 390 (phone), 768, 1024, 1440.

## Motion

Durations <fast 120 ms · base 200 ms · slow 320 ms>, curve <...>. Moves: <sheets, list folds, number changes>. Never moves: <...>. Reduced motion: <fades only>.

## Icons and imagery

Icons: <set>, <stroke> px, <sizes>. Imagery: <photos, illustration, none>, where it comes from and its licence.

## Components

Library: <e.g. shadcn/ui on Radix, restyled>. Also: <Vaul, Sonner, cmdk, NumberFlow, charts>. Rules: <button hierarchy, one primary per view, sheet on phone, side panel on desktop, toast with Undo, skeletons that match the layout>.

## Do

- <specific to this product>

## Don't

- <specific to this product>
