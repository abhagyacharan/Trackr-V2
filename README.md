# Trackr V2

A phone-first gym tracker (installable web app): logging a lift takes seconds, and Trackr shows whether you are getting stronger, next to how active you have been (Fitbit steps, active minutes, calories and distance). Email or Google sign-in.

Status: in design (system design approved 2026-12-13). Brief: `docs/brief.md`. State: `docs/STATE.md`. Architecture, data model and contracts: `docs/architecture.md`.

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

Not scaffolded yet (milestone M0). Commands and setup will be listed here and in `CLAUDE.md`.
