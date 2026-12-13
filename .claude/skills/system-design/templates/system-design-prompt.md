# Claude Design prompt: system design diagram

Fill the angle brackets, then paste everything below the line into Claude Design. It makes one landscape diagram for the README (export as PNG at 2x and SVG; save to `docs/design/system-design.png`).

---

Design a single system architecture diagram for **<App name>**, <one-line description>. It goes at the top of a GitHub README, so it must read well at 1200 px wide, in both a light and a dark version.

**Style**

- Clean, technical, calm. Flat shapes, thin 1.5 px strokes, rounded rectangles (12 px), generous spacing, no 3D, no gradients, no clip-art people.
- Colours: <neutral background>, ink text, one accent <hex> used only for the main request path. Outside services in a muted second tone. A dashed border for anything optional.
- Type: <UI font> for labels, <mono font> for routes, ports and table names.
- Every box has a small line icon and a two-line label: name, then what it does in six words or fewer.

**Layout, left to right, in four lanes**

1. **People and devices**: <phone with the installed PWA, laptop browser, admin/owner>.
2. **Edge**: <Cloudflare (DNS, TLS) and the Cloudflare Tunnel, an outbound-only connection from the server>.
3. **Server** (one large rounded container labelled "<host, e.g. Oracle Cloud Always Free, ARM, Docker Compose>"), holding:
   - <app container: framework, what it serves>, with small chips for its parts: <pages, server actions, API routes such as /api/..., background tick every N s>.
   - <one-shot migrate job> (dashed, runs on each deploy).
   - <database container, with port not published>, listing key tables in mono: <tables>.
   - <backup sidecar> with an arrow to an "off-site storage" box outside the server (<rclone to ...>, encrypted with age).
4. **Outside services**, each with what flows to it: <e.g. Groq (speech to text, language model), Resend (email), Razorpay (checkout, subscriptions, signed webhook back to /api/billing/webhook), Google (OAuth sign-in), push services (FCM, Apple, Mozilla)>.

**Arrows** (label each in mono, short)

- Device → Cloudflare → Tunnel → app: "HTTPS".
- App ↔ database: "SQL (Drizzle)".
- App → each outside service, with what is sent; webhook arrows point back into the app.
- Background tick → push services: "Web Push, VAPID".
- <GitHub → server: "git pull and docker compose up (deploy script)" or "deploy on push">.

**Also include**

- A small legend: solid = always on, dashed = optional or scheduled, accent = main user request.
- A footer strip: "<stack in one line>".
- Notes in two places at most: "No inbound ports: only the tunnel reaches the app", and "<the one security rule that matters most, e.g. every query is filtered by the signed-in user>".

Do not invent services or numbers that are not listed here.
