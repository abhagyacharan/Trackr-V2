# Runbook: Trackr on the Oracle VM

> **Status:** draft 2026-12-14 (M0). The maker runs these steps; agents have no access to the VM (decisions 2026-12-14). Paste back any output that looks wrong.

What runs where: `deploy/compose.yaml` (project `trackr`) on the VM in `/opt/trackr`: `trackr-db` (Postgres 17, no published port), `trackr-migrate` (one-shot), `trackr-app` (`127.0.0.1:3100`), `trackr-backup` (nightly at 02:30 UTC). Images come from GHCR (`ghcr.io/abhagyacharan/trackr-v2`, `-migrate`, `-backup`), built by `.github/workflows/image.yml` after CI passes on `main`. A systemd timer pulls them every 2 minutes.

**Order:** the app will not start on an `https` `BETTER_AUTH_URL` without `RESEND_API_KEY` and `EMAIL_FROM`. So pick the hostname (step 5) and do Resend (step 7) before the first start (step 4); Google (step 6) can come before or after. Steps 6 and 7 need no VM and can be done first, on the laptop.

## 1. VM prerequisites (Ubuntu 24.04 arm64)

```
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu   # log out and in again
docker compose version
```

## 2. Deploy folder and env file

Copy `deploy/compose.yaml`, `deploy/env.example` and `deploy/systemd/*` to the VM, then:

```
sudo mkdir -p /opt/trackr && sudo chown ubuntu: /opt/trackr
cd /opt/trackr
cp env.example .env && chmod 600 .env
openssl rand -hex 24      # POSTGRES_PASSWORD
openssl rand -base64 48   # BETTER_AUTH_SECRET
```

- `DATABASE_URL=postgres://USER:PASSWORD@trackr-db:5432/DB`, matching the three `POSTGRES_*` values.
- `BETTER_AUTH_URL` = the public `https://` origin (step 5).
- Leave `ENABLE_DEV_OUTBOX` unset. Leave `TRACKR_TAG=main` (a SHA pins a version, see step 12).
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` from step 6, `RESEND_API_KEY` / `EMAIL_FROM` from step 7.

## 3. Make the GHCR packages public

They appear after the first successful `image.yml` run. GitHub → your profile → Packages → `trackr-v2`, `trackr-v2-migrate`, `trackr-v2-backup` → Package settings → Change visibility → Public. (Alternative: a read-only PAT with `read:packages` and `docker login ghcr.io` on the VM.) Also check repo Settings → Actions → General → Workflow permissions allow writing packages.

## 4. First start and the deploy timer

`deploy/systemd/trackr-deploy.service` assumes `User=ubuntu` and `WorkingDirectory=/opt/trackr`; edit if yours differ.

```
cd /opt/trackr && docker compose pull && docker compose up -d
curl -s http://127.0.0.1:3100/api/health
sudo cp trackr-deploy.service trackr-deploy.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now trackr-deploy.timer
systemctl list-timers trackr-deploy.timer
```

## 5. Cloudflare Tunnel

In the existing tunnel, add a public hostname (for example `trackr.<your domain>`) with service `http://127.0.0.1:3100` (or `http://localhost:3100` if cloudflared runs on the host). Then `https://<host>/api/health` should answer `{"ok":true,"db":true,...}`.

## 6. Google sign-in client

Use the same Google Cloud project as the Health API spike (`spikes/health-api/README.md`).

1. Google Auth Platform → Branding: app name Trackr, your support email, the app domain (your Trackr host). Leave the logo empty until verification (a logo forces review).
2. Data access: the sign-in scopes `openid`, `email`, `profile` are not restricted; add nothing else here for sign-in.
3. Audience: while the app is in **Testing**, only listed test users can sign in with Google, so add every tester's Google account (max 100). Email sign-in works for everyone.
4. Clients → Create client → Web application, name "Trackr sign-in":
   - Authorized JavaScript origin: `https://<host>`
   - Authorized redirect URI: `https://<host>/api/auth/callback/google`
   - For local testing also add `http://localhost:3000` and `http://localhost:3000/api/auth/callback/google`.
5. Put the client id and secret in the VM's `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then `docker compose up -d`. The app log says `Google sign-in on` at start.

A Google sign-in links to an existing email account only if that address is verified (decisions 2026-12-14).

## 7. Resend

1. Create a Resend account → Domains → Add domain: a subdomain of yours such as `mail.<your domain>` keeps your main domain's mail records separate.
2. Add the DNS records Resend shows (SPF `TXT`, DKIM `TXT`/`CNAME`, optional MX for bounces) in Cloudflare DNS, **DNS only** (grey cloud). Wait for Verified.
3. API Keys → Create, permission **Sending access**, limited to that domain.
4. In the VM's `.env`: `RESEND_API_KEY=…` and `EMAIL_FROM=Trackr <no-reply@mail.<your domain>>`, then `docker compose up -d`. The app log says `Resend on`.
5. Check: sign up with a real address on the live site; the verification email should arrive within a minute (look in spam the first time).

Without `RESEND_API_KEY` the app keeps emails in memory and never sends them, so production must have it.

## 8. Oracle Object Storage

- Create a private bucket, for example `trackr-backups`, with a lifecycle rule: delete objects after 30 days.
- Create a customer secret key (Profile → User settings → Customer secret keys); note the namespace and region.
- In `.env`:

```
RCLONE_REMOTE=oci:trackr-backups
RCLONE_CONFIG_OCI_ENDPOINT=https://<namespace>.compat.objectstorage.<region>.oraclecloud.com
RCLONE_CONFIG_OCI_REGION=<region>
RCLONE_CONFIG_OCI_ACCESS_KEY_ID=...
RCLONE_CONFIG_OCI_SECRET_ACCESS_KEY=...
```

## 9. Backup encryption key (on your laptop, never the VM)

```
age-keygen -o trackr-backup.key
```

Put the printed public key (`age1…`) in the VM's `.env` as `BACKUP_AGE_RECIPIENT`. Keep `trackr-backup.key` in your password manager. Then `docker compose up -d trackr-backup`.

## 10. First backup and the practice restore

```
docker compose exec trackr-backup backup.sh
docker compose exec trackr-backup sh -c 'rclone lsf "$RCLONE_REMOTE"'
```

It logs `backup: ok trackr-YYYY-MM-DD.dump.age N bytes`. Next day, check `docker compose logs trackr-backup` for the 02:30 UTC run.

Practice restore (copy the private key over only for this, then delete it):

```
scp trackr-backup.key ubuntu@VM:/tmp/age.key
docker run --rm --network trackr_default --env-file .env \
  -v /tmp/age.key:/run/age-identity.txt:ro \
  ghcr.io/abhagyacharan/trackr-v2-backup:main restore.sh trackr_restore_check latest
shred -u /tmp/age.key
docker compose exec trackr-db psql -U <POSTGRES_USER> -d <POSTGRES_DB> -c 'DROP DATABASE trackr_restore_check'
```

It prints the row counts of `user` and `profile`. `restore.sh` refuses the live database's name.

## 11. Memory limits

```
docker stats --no-stream
free -m
```

Edit `mem_limit` in `/opt/trackr/compose.yaml` (starting values: db 512m, app 512m, backup 128m, migrate 256m), then `docker compose up -d`. Record the numbers in `docs/decisions.md`.

## 12. Rolling back

```
cd /opt/trackr
sed -i 's/^TRACKR_TAG=.*/TRACKR_TAG=<sha>/' .env
docker compose pull && docker compose up -d
```

The SHA is in GitHub Actions or `docker images`. Set it back to `main` to resume auto-deploys. Migrations are not rolled back.

## 13. iPhone and the Health API spike (M0 exit)

On the iPhone:

1. Open `https://<host>` in Safari, Share → Add to Home Screen → Add. The icon should be the Trackr plate on the dark background.
2. Open Trackr from the home screen (no Safari bars should show). Tap Continue with Google, pick your account.
3. Write down what happened: did sign-in finish **inside** the installed app and land on Today, or did it open Safari and leave the app signed out? Also try sign-up by email in the installed app, and opening the verification email's link (it opens in Safari: is the app then still signed in?).
4. Paste the answers back. If Google bounces to Safari, 0a on an installed iPhone shows "Sign in with email" first (flows 00, decision 2).

On your laptop: run `spikes/health-api/` as its README says and paste the output back; the answers go into `docs/decisions.md` and the spike folder can then be deleted.

M0 is done when these are answered, the backup and practice restore have run, and the memory limits are set from `docker stats`.
