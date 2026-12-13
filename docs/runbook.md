# Runbook: Trackr on the Oracle VM

> **Status:** draft 2026-12-14 (M0). The maker runs these steps; agents have no access to the VM (decisions 2026-12-14). Paste back any output that looks wrong.

What runs where: `deploy/compose.yaml` (project `trackr`) on the VM in `/opt/trackr`: `trackr-db` (Postgres 17, no published port), `trackr-migrate` (one-shot), `trackr-app` (`127.0.0.1:3100`), `trackr-backup` (nightly at 02:30 UTC). Images come from GHCR (`ghcr.io/abhagyacharan/trackr-v2`, `-migrate`, `-backup`), built by `.github/workflows/image.yml` after CI passes on `main`. A systemd timer pulls them every 2 minutes.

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

_To be completed after wp2 (redirect URI `https://<host>/api/auth/callback/google`, scopes `openid email profile`, Testing mode test users)._

## 7. Resend

_To be completed after wp2 (sending domain DNS records, API key, `EMAIL_FROM`)._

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

_To be completed: install from Safari (Share → Add to Home Screen), sign in with Google inside the installed app, note whether it stays in the app; run `spikes/health-api/` (its README)._
