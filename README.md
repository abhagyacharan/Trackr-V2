# Trackr V2

A phone-first gym tracker (installable web app): logging a lift takes seconds, and Trackr shows whether you are getting stronger, next to how active you have been (Fitbit steps, active minutes, calories and distance). Email or Google sign-in.

Status: M0 walking skeleton built (email and Google sign-in, the Today shell, deploy, backups); not deployed yet. Brief: `docs/brief.md`. State: `docs/STATE.md`. Architecture, data model and contracts: `docs/architecture.md`.

## System

```mermaid
flowchart LR
  P["Phone PWA<br/>service worker + IndexedDB queue"] -->|HTTPS| CF["Cloudflare<br/>DNS, TLS"]
  B["Desktop browser"] -->|HTTPS| CF
  CF -->|"Tunnel (outbound from VM)"| APP
  subgraph VM["Oracle A1 VM (ARM) · Docker Compose · no inbound HTTP"]
    APP["trackr-app<br/>Next.js 16, 127.0.0.1:3100<br/>pages, actions, /api/sync, tick 60 s"]
    MIG["trackr-migrate<br/>one-shot on deploy"]
    DB[("trackr-db<br/>Postgres, own user,<br/>port not published")]
    BK["trackr-backup<br/>nightly pg_dump + age"]
    DEP["deploy timer<br/>pull image every 2 min"]
  end
  APP -->|"SQL (Drizzle)"| DB
  MIG -->|migrations| DB
  BK -->|dump| DB
  BK -->|"encrypted dump, rclone"| OS[("Oracle Object Storage<br/>30-day retention")]
  APP -->|"verify and reset emails"| RS["Resend"]
  APP -->|"sign-in (openid, email, profile)"| GA["Google OAuth"]
  APP -->|"dailyRollUp: steps, active minutes,<br/>calories, distance"| GH["Google Health API v4"]
  GH -.->|"webhooks (backlog)"| APP
  GHA["GitHub Actions<br/>CI, arm64 image"] -->|push image| GHCR["GHCR"]
  DEP -->|pull| GHCR
```

## Development

Needs Node 26, pnpm 12.18 and Docker.

```
pnpm install
cp .env.example .env.local   # then fill in the required values, see below
pnpm db:up                   # Postgres 17 on 127.0.0.1:5434 with trackr_dev and trackr_test
pnpm db:migrate
pnpm dev                     # http://localhost:3000
```

For local work `.env.local` needs `DATABASE_URL=postgres://trackr:trackr@127.0.0.1:5434/trackr_dev`, `TEST_DATABASE_URL=postgres://trackr:trackr@127.0.0.1:5434/trackr_test`, a `BETTER_AUTH_SECRET` of 32+ characters, `BETTER_AUTH_URL=http://localhost:3000` and `ENABLE_DEV_OUTBOX=1` (emails then appear at `/api/dev/outbox` instead of being sent). Google sign-in shows only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

Checks: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm check:tokens && pnpm test`, then `pnpm test:e2e`. CI runs the same on every push, plus gitleaks; after CI passes on `main`, `image.yml` builds the arm64 images the VM pulls. Deploying and backups: `docs/runbook.md`.
