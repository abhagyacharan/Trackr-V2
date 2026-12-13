# Runbook: Oracle Cloud Always Free (ARM) behind a Cloudflare Tunnel

From Ledge's move to Oracle (full guide in Ledge: `docs/guides/deploy-oracle.md`). Waiting time: the account check can take a day, and creating the ARM machine can fail with "out of host capacity" for days in busy regions **(check)**. Start in week one.

## Why and what to know first

- Free, with the same Docker Compose file as the home server. Moving to a paid host later is: new machine, same compose, restore the latest backup, point the tunnel.
- The free Ampere A1 machines are **ARM** (`aarch64`). Every image must have an arm64 build (Node and Postgres do). Nothing may be built x86-only.
- **Idle free machines can be reclaimed** and free accounts have few guarantees **(check)**. Backups must leave the machine every night; this is not optional.
- Upgrading to Pay As You Go keeps Always Free resources free and improves capacity access **(check)**; set a budget alert if you do.

## Steps

1. Create the account (card check, not charged), turn on two-step sign-in, pick a home region with ARM capacity **(check)**.
2. Create an `A1.Flex` machine within the free limits (for example 2 OCPU, 12 GB; the free total is about 4 OCPU and 24 GB **(check)**), Ubuntu, your SSH key. Confirm `uname -m` prints `aarch64`.
3. Lock it down: update packages; the only inbound rule is SSH (22) with key login only, both in the cloud security list and on the machine; no HTTP ports, because the tunnel connects outward.
4. Install Docker, git and openssl; clone; fill `.env` (public `https://` URL, every optional feature's variables).
5. `docker compose up -d --build` (builds natively on ARM); check `/api/health`.
6. Connect the Cloudflare Tunnel (bundled `cloudflared` with a token, or cloudflared as a system service) and add the hostname route.
7. Backups: set an `age` public key (`BACKUP_AGE_RECIPIENT`), keep the private key off the server, copy the backup folder off Oracle nightly with rclone, check it after a few days.
8. Move existing data: copy the latest dump over and restore it live; then do one practice restore into a scratch database.

## Gotchas seen

- **Compose must pass every setting to the app container.** Ledge's compose file did not list `OWNER_EMAIL` and the Razorpay variables, so billing was silently off in production. Add a test that compares compose with `.env.example`, and log at start which optional features are on.
- Free-tier facts (limits, reclaim rules, capacity) change; re-read Oracle's "Always Free Resources" page once a year.
