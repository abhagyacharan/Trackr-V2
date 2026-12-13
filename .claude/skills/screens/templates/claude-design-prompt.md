# Claude Design prompt: <name>

The alternative route for the `design-system` and `screens` phases. Fill the angle brackets from `docs/design/flows/` (inventory, navigation) and `docs/design/DESIGN.md` (if the system is already frozen, paste its tokens into the design-system section instead of the placeholders; if not, paste the three direction plans and ask for them as three canvases). Then paste everything below the line into Claude Design and export the screens into `docs/design/screens/` with the same ids.

---

Design the screens for **<App name>**, <one-line description>. The person using it is <who>, usually <context: on a phone, one-handed, in short bursts>. The feel is <three words, e.g. calm, quick, exact>, closer to <references, e.g. Linear, Things> than to <anti-references, e.g. a busy finance dashboard>.

**The sentence this design must say:** <from DESIGN.md>. **Signature element:** <from DESIGN.md>. Avoid the default looks: cream and terracotta with a serif name; purple-blue gradients with glow; near-black with one neon accent and a grid background; the eyebrow pill over a two-line headline.

## Canvas

Lay every screen out on one canvas in id order, each labelled with its id and name. Phone frames at 390 × 844 first; desktop frames at 1440 × 900 for the screens listed under "Desktop". Draw arrows between screens for the flows below, labelled with the user action. Show every listed state as its own frame next to the main one.

## Design system (define this first and use it on every screen)

- **Colour tokens**, with light and dark values: background, surface (cards), well (inset areas), ink, muted ink, hairline, one accent <hex> for the main action and the current place, good, warning, bad. Accent text on white must pass WCAG AA (4.5:1); use a darker accent for text.
- **Type**: <body face>, <display face for titles and big numbers>, <mono face for numbers, dates and labels>. A scale of about six sizes.
- **Shape**: radius <n> px for cards, full round for pills and the main button; spacing on a 4 / 8 px scale.
- **Icons**: <Lucide> line icons, 1.5 px stroke. No colour emoji.
- **Motion**: 150 to 250 ms, ease-out; sheets slide, lists fold; nothing decorative. Respect reduced motion.
- **Components**: buttons (primary, secondary, quiet, danger), inputs, chips, segmented control, sheet (bottom on phone, side panel on desktop), toast with Undo, empty state (one sentence and one action), skeleton loader matching the real layout, tab bar, sidebar.

## Rules for every screen

- Tap targets at least 44 px; the main action within thumb reach on phones.
- Never show state by colour alone: add a word or an icon.
- Real-looking sample data in <locale, e.g. en-IN with ₹ and Indian dates>: <a sample name>, realistic amounts and dates. No lorem ipsum.
- One clear thing per block: one big number, one list or one breakdown.

## Navigation

<From the flow document: tab bar items, sidebar order, where + sits, where Search and Settings live.>

## Screens

<Repeat for each row of the inventory:>

### <1a> <Name>

- **Purpose:** <one line>.
- **Content, top to bottom:** <...>.
- **Primary action:** <...>. **Secondary:** <...>.
- **States to draw:** <empty: "...", loading (skeleton), error: "...", filled, plus others>.
- **Desktop:** <how it differs, or "same, centred column">.

## Flows to draw as arrows

1. <1a Home → tap + → 1c Add sheet → Enter → 1a with toast>
2. <...>

Do not add features, screens or data that are not listed here. If something is missing to make a screen work, add a short note on the canvas instead of inventing it.
