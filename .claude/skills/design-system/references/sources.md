# Sources: where to look and what to use

The owner's toolbox, sorted by the job. Pick by need, then restyle to the project's tokens so nothing looks stock. Check each library's current docs and licence before installing.

## Component foundations (owned code, accessible)

| Library | Use for |
|---|---|
| [shadcn/ui](https://ui.shadcn.com) | Default component set you own and restyle (on Radix or Base UI) |
| [Radix Primitives](https://www.radix-ui.com) | Accessible dialogs, menus, popovers, tooltips |
| [Base UI](https://base-ui.com) | Primitives, including the Drawer for swipe sheets |
| [Mantine](https://mantine.dev) | A full kit with hooks, when speed beats custom look |
| [daisyUI](https://daisyui.com) | Tailwind themes in one class, for sketches |

## Focused pieces (Emil Kowalski and friends)

| Library | Use for |
|---|---|
| [Sonner](https://sonner.emilkowal.ski) | Toasts that stack well, with Undo |
| [Vaul](https://vaul.emilkowal.ski) | Native-feeling phone drawers and bottom sheets |
| [cmdk](https://cmdk.paco.me) | A ⌘K command menu |
| [NumberFlow](https://number-flow.barvian.me) | Numbers that animate when they change (stats, counters, timers) |
| Motion | Layout and gesture animation |

The `pick-ui-library` skill has the longer, opinionated list (OTP inputs, virtualisation, drag and drop, state): run it when a need is not covered here.

## Expressive components (Persuade surfaces; restyle hard)

| Library | Use for |
|---|---|
| [Magic UI](https://magicui.design) | Animated beams, marquees, shimmer, [dither](https://magicui.design/docs/components/dither) backgrounds |
| [Aceternity UI](https://ui.aceternity.com) | Hero effects and showy sections |
| [21st.dev](https://21st.dev) | Community components and AI-made UI blocks |
| [Obsidian UI](http://obsidianui.dev/components) | Components |
| [Beautiful UI](https://beautifului.dev) | AI UI components |
| [RareUI](https://rareui.in) | Components |
| [Framer Marketplace](https://www.framer.com/marketplace/components/) | Component ideas to study (not to copy) |

These are where default looks come from when used as-is. Take one piece, tune it to the tokens, and check it against `anti-slop.md`.

## Data and dashboards

| Library | Use for |
|---|---|
| Recharts | Charts in React |
| Tremor | Dashboard blocks and KPI cards |

Use the `dataviz` skill before any chart.

## Icons

| Set | Use for |
|---|---|
| [Rune Icons](https://www.runeicons.com) | One glyph in five styles (outline, duotone, fill, pixel, glass) |
| Tabler Icons | 5,900+ consistent line icons |
| Lucide | The common default; fine for Operate screens, a tell on Persuade pages |

## Inspiration galleries (study, then take one trait)

| Site | Good for |
|---|---|
| [Mobbin](https://mobbin.com) | Real app screens and flows, by pattern (the best source for Operate screens) |
| [Inspora](https://www.inspora.design/websites) | Websites |
| [Awwwards](https://www.awwwards.com) | Award-level sites, motion |
| [Dribbble](https://dribbble.com) | Visual ideas (often unbuildable; check feasibility) |
| [Monet](https://monet.design) | Design inspiration |
| [Vibrant](https://vibrant.design) | Design inspiration |
| [motionsites.ai](https://motionsites.ai) | Sites with motion |
| [typeui.sh](https://typeui.sh) | Type-led UI |

## Skills worth calling from this kit

| Skill | When |
|---|---|
| `stageshow` ([benji.org/stageshow](https://benji.org/stageshow)) | Product shots and animated demos for the marketing site |
| `pick-ui-library` ([emilkowalski/skills](https://github.com/emilkowalski/skills)) | Choosing a library for a specific need |
| `emil-design-eng`, `animate`, `choreograph` | Motion and micro-interactions in `screens` and `build` |
| `impeccable`, `designer`, `design-taste-frontend`, `frontend-design` | Extra direction, critique and polish passes |
| `break-ui` | Worst-case data on finished screens |
| [skills.sh](https://www.skills.sh) | Finding more skills |
