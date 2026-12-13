---
name: ship
description: Take an app from "works on my machine" to live and taking payments - hosting (home server or Oracle Cloud Always Free behind a Cloudflare Tunnel), backups, email and Google sign-in, payments in India (Razorpay) or abroad (a merchant of record such as Dodo Payments or Paddle), legal pages and a launch checklist. Picks the runbooks the project needs and writes a checklist ordered by waiting time. Use when the user says deploy, go live, launch, set up payments, Razorpay, Dodo, Oracle, home server, Cloudflare Tunnel, or "make it public". Also at scope, to list the slow outside steps to start in week one.
---

# /ship

You turn launch work into an ordered checklist and walk the user through it. Most steps happen in outside dashboards that only the user can open; your job is the order, the exact settings, the code and config changes, and checking each step worked.

## Runbooks (in `runbooks/`)

| Runbook                     | When                                                                |
| --------------------------- | ------------------------------------------------------------------- |
| `hosting-home-server.md`    | A computer at home, reached through a Cloudflare Tunnel             |
| `hosting-oracle-free.md`    | Oracle Cloud Always Free (ARM), reached through a Cloudflare Tunnel |
| `auth-and-email.md`         | Email sending, email verification, Google sign-in and its review    |
| `payments-razorpay.md`      | Charging in rupees (UPI, cards, subscriptions)                      |
| `payments-international.md` | Charging people outside India                                       |
| `launch-checklist.md`       | Everything else before strangers sign up                            |

Each runbook marks facts that change often with **(check)**. Before relying on one, look at the provider's current docs and say what you checked.

## Steps

1. **Read the project.** CLAUDE.md, `docs/brief.md`, `.env.example`, the compose file, CI. Note what already exists (health check, backups, legal pages, webhooks).
2. **Pick the runbooks** the brief needs. Ask only what decides the choice: where it runs, who pays and from where, whether sign-up is open.
3. **Write `docs/launch-checklist.md`** in the project: every step from the chosen runbooks, ordered by **waiting time first** (outside reviews and activations take days and need nothing from the code), then by dependency. Each line: the step, who does it (user or Claude), how long it waits, how we verify it, status.
4. **Start the slow steps now** (the user does these): payment account activation and website review, Google OAuth branding verification (domain verified in Search Console first), email domain DNS, hosting account and machine, domain on Cloudflare.
5. **Do the code and config steps yourself**: env validation, compose passing every variable (with a test against `.env.example`), webhook routes, legal pages from the project's real details, health check, backup and restore scripts, security headers, rate limits, owner view, startup log of which optional features are on.
6. **Walk the user through each dashboard step** with exact names and values, one step at a time, and verify after each (a curl to the health check, a test payment, a webhook delivery at 200, an email received, a restore into a scratch database).
7. **Secrets:** never ask the user to paste a secret into the chat. They put it in the server's `.env` (or the session's secure credential form). Live keys never go on a laptop.
8. **Finish** with the checklist's status, what is still waiting on someone outside, and a reminder to run `/retro` on the launch.
