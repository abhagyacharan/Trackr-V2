# Claude Design prompt: system design diagram

Fill the angle brackets, then paste everything below the line into Claude Design. It makes one landscape diagram for the README (export as PNG at 2x and SVG; save to `docs/design/system-design.png`).

---

Design a single system architecture diagram for **Trackr**, a phone-first gym tracker that logs lifts in seconds and shows them next to Fitbit activity. It goes at the top of a GitHub README, so it must read well at 1200 px wide, in both a light and a dark version.

**Style**

- Clean, technical, calm. Flat shapes, thin 1.5 px strokes, rounded rectangles (12 px), generous spacing, no 3D, no gradients, no clip-art people.
- Colours: white (dark version: near-black #0c0c0c), ink text, one accent (the accent token from docs/design/DESIGN.md, once chosen) used only for the main request path. Outside services in a muted second tone. A dashed border for anything optional.
- Type: the UI font from docs/design/DESIGN.md for labels, its mono font for routes, ports and table names.
- Every box has a small line icon and a two-line label: name, then what it does in six words or fewer.

**Layout, left to right, in four lanes**

1. **People and devices**: phone with the installed PWA (offline queue on the phone), laptop browser.
2. **Edge**: Cloudflare (DNS, TLS) and the Cloudflare Tunnel, an outbound-only connection from the server.
3. **Server** (one large rounded container labelled "Oracle Cloud Always Free, ARM, Docker Compose (shared with two other apps)"), holding:
   - trackr-app: Next.js 16, pages and API on 127.0.0.1:3100, with small chips for its parts: pages, server actions, /api/sync, /api/today, /api/google/callback, tick every 60 s (Fitbit sync).
   - trackr-migrate (dashed, runs on each deploy).
   - trackr-db: Postgres, own DB user, port not published, listing key tables in mono: profile, exercise, split_day, lift_set, habit, habit_tick, google_connection, activity_day.
   - trackr-backup with an arrow to an "off-site storage" box outside the server (rclone to Oracle Object Storage, 30 days, encrypted with age).
4. **Outside services**, each with what flows to it: Resend (verification and reset emails), Google OAuth (sign-in), Google Health API (daily steps, active minutes, calories, distance; polled nightly), GHCR (container images).

**Arrows** (label each in mono, short)

- Device → Cloudflare → Tunnel → app: "HTTPS".
- App ↔ database: "SQL (Drizzle)".
- App → each outside service, with what is sent; webhook arrows point back into the app.
- Background tick → Google Health API: "dailyRollUp, nightly".
- GitHub Actions → GHCR: "arm64 image"; server timer → GHCR: "pull every 2 min".

**Also include**

- A small legend: solid = always on, dashed = optional or scheduled, accent = main user request.
- A footer strip: "Next.js 16 · Better Auth · Drizzle · Postgres · Serwist + IndexedDB · Docker Compose · Cloudflare Tunnel".
- Notes in two places at most: "No inbound ports: only the tunnel reaches the app", and "Every query is filtered by the signed-in user; Fitbit tokens are encrypted".

Do not invent services or numbers that are not listed here.
