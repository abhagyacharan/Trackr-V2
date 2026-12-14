# Trackr logo: prompts for image generators

> For Gemini (Imagen / Nano Banana) and ChatGPT (GPT image). Written 2026-12-14.
> Image models give you raster pictures. Use the result as a direction, then have it redrawn as a clean SVG before it ships as the app icon (the concepts in `docs/design/logo/` are already SVG).

## How to use

1. Paste the **master prompt** first. Generate 4 or more images.
2. Then try the **direction prompts** one by one. Each one adds a single idea to the master prompt.
3. Image models are weak at spelling. Ask for the **symbol alone** first. Add the wordmark only in a second pass (GPT image spells better than Gemini).
4. Follow-ups that work well: "Same symbol, simpler, fewer parts", "Show it at 32 px next to 512 px", "Flat, one colour, black on white", "Make it work as an iOS app icon".

---

## Master prompt (paste this whole block)

```
Design a professional logo for "Trackr", a gym tracking app for people who lift weights.

WHAT TRACKR IS
Trackr is a phone-first gym tracker, installed as an app on iPhone and Android and also used on desktop. Its one job: logging a lift takes seconds, and Trackr shows whether you are getting stronger and why, next to how active you have been (steps, active minutes and calories from a Fitbit).

WHY IT EXISTS
It started as one lifter's personal app. Its idea was "Log less. Progress more.": log the number you beat, not every set. It is now being rebuilt for everyone, as its maker's comeback to the gym.

HOW IT WORKS
You open the app at the gym, between sets, holding the phone in one hand. Today's workout is already on screen. Tap an exercise, enter weight × reps, done. A personal record (PR) flags itself. A weekly streak forgives rest days: hit your weekly target and the streak survives. The streak is drawn as a barbell: each week you train adds one weight plate to the bar, and this week's plate fills up as you train (3 of 4 days).

PERSONALITY
Quick, honest, earned. Like a pocket training logbook and pencil, or the big interval clock on a gym wall that you read from across the room. Industrial and confident, not cute. NOT a social fitness feed, NOT a health dashboard with rings and gradients, NOT an aggressive bodybuilding brand.

VISUAL WORLD
Calibrated competition weight plates on a rubber gym floor. Real calibrated plates have one colour each by weight: red (25 kg), blue (20 kg), yellow (15 kg), green (10 kg). Trackr uses these colours as its system: yellow = the main action, red = a personal record, blue = activity, green = done.

COLOUR
Primary: plate yellow #F4C430 on warm rubber black #141312 (a warm black, never blue-black).
Light background: chalky concrete grey #E8E6E1, ink #1A1816.
Optional accents, used sparingly: plate red #D8322C, plate blue #2F67D8, plate green #4FC174.
The mark must also work in one flat colour (all black or all white).

TYPE (only if a wordmark is shown)
"TRACKR" in capitals, in a tall, condensed, heavy industrial sans-serif like Big Shoulders Display (signage style). Spell it exactly T-R-A-C-K-R, with no "e".

THE SYMBOL
A simple, bold, geometric symbol built from one idea, drawn with a few flat shapes. It must still read at 16 × 16 pixels as a browser favicon and at 1024 px as an app icon. One shape you can remember after a glance and draw from memory. It must look like no existing brand.

STYLE AND OUTPUT
Flat vector logo, solid fills, crisp edges, perfect geometry, centred, generous empty space around it, on a plain flat background. Square 1:1. Show the symbol alone, large, in the middle.
No gradients, no 3D, no bevels, no glow, no shadows, no textures, no photo-realism, no mockups, no extra text, no taglines, no watermark.

AVOID THESE CLICHÉS
Dumbbells, flexed arms or biceps, kettlebells, heartbeat or ECG lines, lightning bolts, flames, upward-arrow-in-a-circle, stick figures lifting, neon on black, shields and crests.
```

---

## Direction prompts (add one after the master prompt)

**1. Plate in four quarters (the streak)**
```
Symbol idea: a round weight plate seen from the front, with its centre hole, divided into four quarters by thin gaps. Three quarters are solid plate yellow; the fourth is only an outline, still to be earned. It stands for this week's training: three of four days done.
```

**2. Rising plates**
```
Symbol idea: three round weight plates seen from the front, each with a centre hole, growing in size from bottom-left to top-right like steps, small green, medium yellow, large red, the real colours of calibrated plates in rising weight. It reads as plates and as progress at the same time.
```

**3. The T made of a barbell**
```
Symbol idea: a monogram letter T whose crossbar is a loaded barbell seen from the side (thin bar, a tall rounded plate on each end) and whose stem is the upright of a squat rack. It must read as the letter T first.
```

**4. Plate with a T-shaped hole**
```
Symbol idea: a solid round plate-yellow weight plate whose centre hole is cut in the shape of a bold letter T. Nothing else.
```

**5. The tally that beats the week**
```
Symbol idea: four bold vertical tally strokes, crossed by a fifth diagonal stroke that rises from bottom-left to top-right, like counting gym days in a notebook. Flat, chunky, hand-cut feel.
```

**6. Calibrated plate emblem (for stickers and merch, not the app icon)**
```
Symbol idea: an emblem shaped like a calibrated competition plate seen from the front: a yellow disc with a raised rim, the word "TRACKR" stamped along the top of the rim and "LOG LESS · PROGRESS MORE" along the bottom, a ring groove and a centre hub. Flat vector, still simple.
```

---

## App icon pass (after you like a symbol)

```
Take this symbol and make it a mobile app icon: a square 1024 × 1024 tile in warm rubber black #141312, the symbol in plate yellow #F4C430, centred, filling about 60% of the tile so it survives the rounded-corner mask of iOS and Android. Flat, no gradients, no shadow, no text. Also show it at 180, 64, 32 and 16 px on one sheet.
```

## Wordmark pass

```
Add the wordmark "TRACKR" to the right of this symbol: capitals, tall condensed heavy industrial sans-serif (like Big Shoulders Display, weight 800), ink #1A1816 on chalk grey #E8E6E1, the cap height equal to about 70% of the symbol's height. Spell it exactly T-R-A-C-K-R. Then show the same lockup stacked (symbol above, word below), and a one-colour white version on #141312.
```

## Short version (if a tool limits prompt length)

```
Flat vector logo symbol for "Trackr", a fast gym-lifting tracker app ("Log less. Progress more."). Built from calibrated weight plates: plate yellow #F4C430 on warm rubber black #141312, optional accents red #D8322C, blue #2F67D8, green #4FC174. One bold geometric idea, few shapes, reads at 16 px and as an app icon, works in one colour. Industrial, quick, honest. Square, centred, plain background. No gradients, 3D, shadows, text, dumbbells, biceps, heartbeat lines, lightning bolts or neon.
```
