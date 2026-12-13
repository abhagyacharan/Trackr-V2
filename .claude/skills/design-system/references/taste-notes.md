# Taste notes

What the kit's owner likes, and why, gathered from their saved inspiration. The `design-system` phase reads this before making directions: it is the owner's taste as evidence, not a style to copy. Add to it; `/retro` keeps it honest.

## From the inspiration sites (looked at 2026-12-13)

Sites: aarivi.com, backdoorai.app, github.com, deployx.bharathships.me, feega.app, marqueeai.dev, doomers.ai, context.dev, runeicons.com.

What they share:

1. **The product is the hero.** Aarivi, Feega and Marquee put the real app UI (populated tables, an editor) directly under the headline; DeployX puts a working terminal there. The visitor sees the thing before scrolling.
2. **One short, plain headline, centred, two lines, very large.** "Your job hunt, on autopilot." "design in your codebase." "Search & scrape infrastructure for AI products and agents." The promise is concrete.
3. **One accent move in the headline.** DeployX "Seconds" in purple, Marquee a yellow emoji and word, GitHub "still starts with you" in green, Doomers *ENGINEER* in red italic serif. One colour, one place.
4. **Texture instead of a flat fill.** Dithered pixel fields (Aarivi), clouds (Backdoor), light streaks (DeployX), dot grids (Context, Marquee), isometric line drawing (Rune). The background has atmosphere but stays behind the content.
5. **One or two CTAs, high contrast**, usually black or white pills, with a short line of reassurance under them ("100% free · No signup · Takes 2 min").
6. **Restraint everywhere else:** a slim nav, lots of space, almost no decoration around the product shot.
7. **Lowercase personality is allowed** (Feega's lowercase serif headline) when it fits the product's voice.

The tension to keep in mind: several of these moves (the eyebrow pill, the accent word, the grid background, the black-pill CTA pair) are on the defaults list in `anti-slop.md`. They work on these sites because of **execution** (the product shot is real and populated, the texture is crafted, the copy is specific) and because each site has **one signature** (Aarivi's dither field, Backdoor's sky, Rune's isometric drawing). Copying the moves without the signature gives the default. Take the principle ("show the product first", "one accent, one place") rather than the surface.

These are mostly **Persuade** pages (landing pages). For **Operate** screens (the app itself), the matching taste is: dense but calm, real data first, one accent for the action, motion only where it explains a change.

## From saved X posts (read 2026-12-13)

- **Tobi, "How to Make Claude Brand Like a Real Designer":** a brand is the rules that make a hundred things look like they came from one place, not a logo. The method, now in `design-system`: write the one sentence from facts first; the symbol must mean one thing you can say out loud; take the colour no competitor owns; know the four default brands; run a blind test with a fresh agent that sees only the image. Warning: "make it unique" gives strange for the sake of strange; aim for **specific**. Everything drawn in code so logos are real vectors.
- **Saboor's "can Claude make websites like these?" (two posts):** the examples are Framer templates built around one striking image (a classical statue, a Renaissance painting, clouds) with real product UI below. Replies: "the main special piece is a fancy background image"; "these are someone else's Framer templates"; "I have seen these everywhere". Lessons: (1) a Persuade page often lives or dies on **one art-directed image**, which code cannot draw: the kit needs an image step (licensed photo, commissioned art, or an image model) and must say so instead of faking it with CSS; (2) a trend copied enough becomes the next default (now in `anti-slop.md` as "Framer classic").
- **Yasir's "16 footers":** footers are a place for a signature (oversized wordmark, a closing scene), not a four-column link dump. A reply from the photographer whose images were used without credit: **every image needs a licence and credit**; the kit records the source of each image in DESIGN.md.
- **Keileth's and Drapz's logo collections:** strong logos are simple geometry with one idea, readable at 16 px, and come as a system (symbol, wordmark, lockups). Used at launch-ready depth.
- **clayo's "15 GitHub repos":** the stack of choice is skill → components → style → animate → chart → ship: Anthropic's frontend-design skill, shadcn/ui, Radix, cmdk, Impeccable, Magic UI, Sonner, Tailwind, Storybook, Vaul, Tabler Icons, Tremor, Recharts, Mantine, daisyUI. Most are in `sources.md`.

## Still to add

- Notes from saved Instagram reels (owner is collecting them).
- For each new inspiration: the link, the one trait worth taking, and why.
