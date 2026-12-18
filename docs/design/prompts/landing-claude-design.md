# Claude Design prompt: the Trackr website (0a Home)

Paste everything below the line into Claude Design. Attach `docs/design/DESIGN.md`, `docs/design/tokens.css`,
the logo (`docs/design/logo/trackr/svg/`) and four or five app screenshots (Today, the log sheet with a PR, a lift chart,
Activity with sleep) so it works from the real product. The in-repo prototype of the same concept is
`docs/design/screens/0a-home.html`; use Claude Design to push it further, not to start over.

---

Design the public website for **Trackr**, a gym log for people who lift. One long landing page, phone first (390 wide)
and desktop (1440 wide), dark theme first with a light version. It should feel like an award-winning site (Awwwards,
godly.website level): one unforgettable idea carried all the way down, huge confident type, real product, and almost
no decoration that does not mean something.

**The product, in its own words.** "The number you beat, in two taps. Trackr follows the split you actually train and
forgives the days you miss." You log weight × reps between sets in two taps; a set that beats your best flags itself
as a PR in red; a weekly streak forgives rest days; Fitbit data (steps, active minutes, calories, distance, sleep,
resting heart rate, HRV) sits next to your gym days. It is a free installable web app (no app store), built by one
lifter. No ads, no feed, no selling data, no AI training on it; export everything (JSON/CSV); disconnecting Fitbit
deletes its data; deleting the account deletes everything. Fitbit is invite-only while Google reviews the app.

**The design system is fixed; use it exactly.** It is called B1 · Calibrated, built from gym artefacts:
- Colour: warm rubber-floor black #141312 with faint coloured flecks (dark) / chalked concrete #E8E6E1 (light);
  surface #1E1C1A, well #292724; chalk-white ink #F3F0E9. Four calibrated-plate colours, each with ONE job:
  red #D8322C = PR, yellow #F4C430 = the action (buttons), blue #2F67D8 = activity/Fitbit, green #4FC174 = done/yours.
  No gradients on surfaces, no glow, no blue-charcoal darks, no purple.
- Type: Big Shoulders Display 800–900, uppercase, for headlines and every number; Sofia Sans for everything else.
  Go big: headlines at 160–260 px on desktop, 64–80 px on phone.
- Shape: radius 10 (cards), 20 (big panels), full (pills). Tone steps, not borders or shadows.
- Signature: the streak is a loaded barbell: one plate per week you hit your target (red, blue, yellow, green in turn),
  this week's plate outlined and filling up (3 of 4). The logo is exactly that bar.

**The concept: CHALK & IRON. The page is a barbell you load.**
1. **Hero (pinned while you scroll 3 screens):** "LOG THE NUMBER YOU BEAT." with BEAT in plate red. Beside it a big
   halftone/dot-matrix 3D barbell (dots sized by light, like a newspaper halftone or an LED wall) in the plate colours on
   the rubber floor. As you scroll, plates slide onto the sleeve one per week, and a caption counts: EMPTY BAR → WEEK 1 →
   … → 4-WEEK STREAK, with seven day dots. Lede: "A gym log for people who lift. Two taps between sets. A PR that flags
   itself. A streak that forgives the days you miss." One yellow pill: Start free. "Have an account? Sign in".
2. **The gym clock:** a black interval-clock housing with red seven-segment digits stepping 15.0 × 10 → 17.5 × 8 →
   20.0 × 6, and a PR lamp that lights on the last. Headline "THE PR FLAGS ITSELF."
3. **How it works:** three steps with giant outlined numerals 01 02 03 (Your split, in order · Two taps to log ·
   Watch it climb); on desktop a phone stays pinned and swaps to the real screen of the step in view.
4. **Next to how you slept:** a full-bleed plate-blue band, white type, a sleep hypnogram drawn edge to edge
   (Awake / REM / Light / Deep, 23:18 → 06:52), and four huge numbers: 7h 12m asleep · 58 bpm resting · 42 ms HRV ·
   8,412 steps. "Invite-only while in testing · Request access".
5. **Your data. Your bar.** (green): four big vows in a ruled list: No ads. Not sold. · Take it all with you ·
   Unplug Fitbit · Leave clean. Links to Privacy policy and Terms.
6. **Start with today's lift.** A big surface card: Continue with Google (yellow, primary), Sign up with email,
   Sign in, the terms line, and how to install (Android: Install button; iPhone: Share → Add to Home Screen → Add).
7. **Footer, the floor:** link columns (Trackr · Your data · Made by), a small black gym clock showing the visitor's
   live time in red segments, and the word TRACKR set so large it is cut off by the bottom edge, with the loaded
   barbell (side view, like the logo) resting on it.

**Also give me three alternatives for the hero art only**, same system: (a) an engraved/etched illustration of
calibrated plates stacked on a rack, in plate blue on chalk, like a banknote engraving; (b) a chalk-dusted
close-up of a hand on a knurled bar, rendered as a red-and-black duotone halftone; (c) the giant interval clock itself
as the hero, reading the visitor's best lift. Keep every one honest: no fake stats, no testimonials, no logo walls,
no "trusted by", no invented user counts.

Rules: one primary (yellow) action per screen; tap targets 44 px+; contrast WCAG AA in both themes; state never by
colour alone; motion only where it explains something, all of it off with reduced motion; nothing hides behind an
entrance animation. Copy is plain British English, short, in the maker's voice; no em dashes.
