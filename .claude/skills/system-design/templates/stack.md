# Stack defaults

Use these unless the brief gives a reason not to. Check each library's current docs before writing code: versions move faster than training data. Pin exact versions.

| Concern         | Default                                                                                                    | Notes from Ledge                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| App             | Next.js (App Router), TypeScript strict                                                                    | Read `node_modules/next/dist/docs/` first; `middleware` is `proxy` since Next 16           |
| UI              | Tailwind, shadcn/ui (Radix), Base UI Drawer for swipe sheets, Motion, NumberFlow, Lucide                   | Line icons, no colour emoji; one accent colour; tokens as CSS variables                    |
| Data            | PostgreSQL, Drizzle ORM and drizzle-kit                                                                    | Composite FKs on `(id, user_id)`; `COLLATE "C"` on fractional-index columns; `timestamptz` |
| Money           | Integer minor units (paise, cents), integer maths for percentages                                          | Never floats                                                                               |
| Dates           | date-fns, chrono-node for typed dates; "floating" dates and times read in the user's time zone             | Never parse user dates with `new Date(string)`                                             |
| Auth            | Better Auth: email and password, Google, DB sessions, rate limits, email verification                      | Generate its tables with its CLI; sign-in through its HTTP client so rate limits apply     |
| Validation      | Zod at every boundary; one env module that fails fast                                                      | A test that every `.env.example` variable reaches the container                            |
| Actions         | Server Actions through one `guarded()` wrapper: require user, Zod, typed result, revalidate                | Every data function takes `userId`                                                         |
| Tests           | Vitest against a real Postgres (separate `_test` DB), Playwright with axe                                  | Fast test users that skip password hashing; property tests for date maths                  |
| Email           | Resend over `fetch`; in-memory outbox in dev and tests                                                     | Verify the sending domain early                                                            |
| AI              | One provider, called from the server only, strict JSON schemas, fake mode, usage rows, limits              | The model never sees ids; the server checks every field it returns                         |
| Phone           | PWA: manifest, maskable icons, service worker caching static files only, Web Push                          | iPhone push needs the app on the Home Screen (iOS 16.4+)                                   |
| Jobs            | A tick inside the app (`instrumentation.ts`) with row claims, before adding a queue                        | Claim with a conditional update so nothing runs twice                                      |
| Deploy          | Docker Compose: db, one-shot migrate, app on 127.0.0.1, backup sidecar; Cloudflare Tunnel                  | Multi-arch base images (Oracle free tier is ARM)                                           |
| CI              | GitHub Actions: typecheck, lint, format, unit and integration with a Postgres service, e2e smoke, gitleaks | Secret scan from the first commit when the repo is public                                  |
| Payments        | Razorpay (India); a merchant of record for abroad (Dodo Payments, Paddle)                                  | Premium set only from the provider's signed webhook plus a refetch                         |
| Package manager | pnpm, exact versions                                                                                       |                                                                                            |
