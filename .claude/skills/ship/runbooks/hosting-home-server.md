# Runbook: a home server behind a Cloudflare Tunnel

From Ledge's deploy (full guide in Ledge: `docs/guides/deploy.md`). Waiting time: none, apart from the domain if you do not have one yet.

## Shape

```
phone or laptop → Cloudflare (DNS, HTTPS) → tunnel (outbound from the server) → app on 127.0.0.1:3000 → Postgres (not published)
```

No router ports are opened. HTTPS comes from Cloudflare, which secure cookies need.

## Compose services

- `db`: Postgres with a named volume and a health check; its port is **not** published.
- `migrate`: one-shot, runs the migrations and exits; `app` and `backup` wait for it with `service_completed_successfully`, so a bad migration stops the deploy instead of serving a broken app.
- `app`: the production build as a non-root user, port bound to `127.0.0.1` only.
- `backup`: nightly `pg_dump`, gzip, verify (`gzip -t` and a minimum size), keep 14 daily and 8 weekly, optional `age` encryption.
- `cloudflared` under a `tunnel` profile, only for a machine without its own tunnel.

## Steps

1. Install Docker (Compose v2), git and openssl. Clone the repo.
2. `cp .env.production.example .env`; make secrets with `openssl rand -base64 32`; set the public `https://` URL. Create the backups folder yourself (owned by your user) before the first start.
3. `docker compose up -d --build`, then `curl http://127.0.0.1:3000/api/health` until it answers ok.
4. **Tunnel: one per machine, one route per app.** If the machine already runs cloudflared for other sites, add a public hostname route (`app.<domain>` → `http://localhost:3000` for a system service, or `http://app:3000` for a cloudflared container joined to the compose network). Otherwise use the bundled `cloudflared` with a tunnel token.
5. Set the client-IP header (`cf-connecting-ip`) for rate limits; safe only because the app port is reachable through the tunnel alone.
6. Create your account, then close sign-up if it is private (`ALLOW_SIGNUP=false`, `docker compose up -d`).
7. Backups off the machine (rclone to a cloud drive or a second disk) and **one practice restore** into a scratch database.
8. A deploy script: safety backup, `git pull --ff-only`, rebuild, wait for the health check, prune old images only if healthy. Better: deploy on push (a self-hosted GitHub Actions runner on the server, after CI passes).
9. Outside uptime check on `/api/health` (Cloudflare Health Checks, UptimeRobot or Healthchecks.io) that also alerts when the nightly backup stops.

## Gotchas seen

- A `# syntax=docker/dockerfile:1` line made every build download a frontend from Docker Hub, which failed over IPv6 on a server without an IPv6 route. Current Docker does not need the line.
- `docker compose exec` swallowed typed confirmations; scripts that need no input read `/dev/null`.
- Windows checkouts turned shell scripts into CRLF and broke them in Linux containers: `.gitattributes` forces LF on scripts and container files.
- Old per-app tunnels and their `cfargotunnel.com` CNAMEs linger; delete them when an app moves onto the main tunnel. Keep any SSH route behind Cloudflare Access, and turn on domain auto-renew.
- Pin image versions (cloudflared ran `latest`).
