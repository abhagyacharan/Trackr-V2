# Runbook: Trackr on the Oracle VM

> **Status:** 2026-12-14 (M0). The maker runs these steps; agents have no access to the VM (decisions 2026-12-14). Paste back any output that looks wrong. Values in `<angle brackets>` are yours to fill in; `trackr.<domain>` means your Trackr hostname, for example `trackr.example.com`.

## How deploys work

1. You push or merge to `main`. GitHub Actions runs CI (types, lint, tests, e2e, gitleaks).
2. If CI passes, `.github/workflows/image.yml` builds three Docker images on GitHub's arm64 machines and pushes them to the GitHub Container Registry (GHCR). Pushes to other branches and pull requests run CI only; they never build or deploy. A push that changes only docs (`docs/`, `.claude/`, `*.md`) since the last build is skipped too, so nothing restarts.
   - `ghcr.io/abhagyacharan/trackr-v2`: the app (Next.js server).
   - `ghcr.io/abhagyacharan/trackr-v2-migrate`: runs the database migrations once, then exits.
   - `ghcr.io/abhagyacharan/trackr-v2-backup`: the nightly encrypted backup and the restore script.

   Each is tagged `:main` (newest) and `:<commit sha>` (that exact version, for rollback). They are public, so the VM pulls them without logging in; they hold no secrets (secrets live only in the VM's `.env`).

3. On the VM, a systemd timer runs `docker compose pull && docker compose up -d` every 2 minutes. When `:main` changed, compose restarts migrate, then the app. Nothing is built on the VM.

What runs on the VM (compose project `trackr`, folder `~/trackr`, next to `~/ledge`): `trackr-db` (Postgres 17, no published port), `trackr-migrate` (one-shot), `trackr-app` (on `127.0.0.1:3100`, reachable only from the VM itself), `trackr-backup` (nightly at 02:30 UTC). The VM's one Cloudflare tunnel, `oracle`, carries `https://trackr.<domain>` to `localhost:3100`; its connector runs on its own in `~/oracle-tunnel` (B7), not inside any app, and no port is opened on the VM.

## Order

Part A is on your laptop and needs no VM. Do it first: the VM's `.env` needs its values, and compose refuses to start while any required value is empty (Resend, the backup key and the bucket included). Then Part B on the VM, then Part C on the phone.

| Step                                 | Where                   | Time              |
| ------------------------------------ | ----------------------- | ----------------- |
| A1 Choose the hostname               | your head               | 1 min             |
| A2 Resend                            | Resend + Cloudflare DNS | 15 min + DNS wait |
| A3 Google project and sign-in client | Google Cloud console    | 20 min            |
| A4 Backup key                        | laptop                  | 5 min             |
| A5 Backup bucket                     | Oracle console          | 15 min            |
| B1–B6 VM, first start, deploy timer  | VM over SSH             | 30 min            |
| B7 Shared tunnel, Trackr route       | VM + Cloudflare         | 20 min            |
| B8 Check from outside                | laptop browser          | 10 min            |
| B9 First backup and practice restore | VM                      | 15 min            |
| B10 Memory limits                    | VM, a day later         | 5 min             |
| C1 iPhone, C2 Health API spike       | phone, laptop           | 30 min            |

---

## Part A: on your laptop

### A1. Choose the hostname

A hostname is the address people type, for example `trackr.<domain>` on the domain you already have in Cloudflare. You do **not** create it now: Cloudflare creates its DNS record for you in step B7, when you add it to the `oracle` tunnel. You only need to decide the name, because Google (A3) and the VM's `.env` (B4) need it written down.

- Pick: `trackr.<domain>`. Write it down.
- Check it is free: Cloudflare dashboard → your domain → DNS → Records: there must be no record named `trackr` yet.

### A2. Resend (sending email)

Resend needs a domain it may send from. That is separate from the hostname: use a subdomain such as `mail.<domain>`, so its mail records never touch your main domain's.

1. resend.com → sign up (free tier: 3,000 emails a month, 100 a day).
2. **Domains → Add domain** → `mail.<domain>`. Region: the one nearest the VM.
3. Resend shows the DNS records: an MX and a TXT (SPF) on `send.mail`, and a TXT (DKIM) on `resend._domainkey.mail`. Either:
   - click **Auto configure** (Sign in with Cloudflare) and let it add them, or
   - add each by hand in Cloudflare → your domain → DNS → Records → Add record, copying type, name and value exactly. Set **Proxy status: DNS only** (grey cloud) on every one.
4. Optional but helps Gmail trust the mail: if your domain has no DMARC record yet, add TXT `_dmarc` with value `v=DMARC1; p=none;`.
5. Back in Resend, click **Verify DNS records**. Wait until the domain says **Verified** (minutes, sometimes an hour).
6. **API Keys → Create API key**: name `trackr-vm`, permission **Sending access**, domain `mail.<domain>`. Copy the key (it starts with `re_` and is shown once) into your password manager.
7. Note for `.env`: `RESEND_API_KEY=re_…` and `EMAIL_FROM="Trackr <no-reply@mail.<domain>>"` (keep the quotes).

### A3. Google Cloud project and the sign-in client

Use a **new project called Trackr**, not one shared with another app: its test users, consent screen and clients then belong to Trackr only, and the Health API spike (C2) and Fitbit connect (M3) use the same project later.

1. console.cloud.google.com → the project picker at the top → **New project**. Name `Trackr`, Organization: none (personal account) → **Create**. Select it in the picker.
2. ☰ → **APIs & Services → Library** → search **Google Health API** → **Enable**. (Not needed for sign-in; it saves a trip for the spike.)
3. ☰ → **Google Auth Platform** → **Get started**:
   - App information: App name `Trackr`, User support email: your Gmail.
   - Audience: **External**.
   - Contact information: your Gmail.
   - Agree to the policy → **Create**.
4. **Branding**:
   - Application home page: `https://trackr.<domain>`.
   - Privacy policy and terms links: leave empty for now (the pages arrive in M4; they are required only to leave Testing).
   - Authorized domains: add your root domain, `<domain>` (not `trackr.<domain>`).
   - App logo: leave empty (a logo sends the app to Google review).
   - **Save**.
5. **Audience**: publishing status stays **Testing**. Under **Test users → Add users**, add your own Gmail and every person who will test (up to 100). While in Testing only these accounts can use "Continue with Google"; everyone can still sign up by email. Going to Production later (after M4's privacy page) needs no Google review for the sign-in scopes.
6. **Data access → Add or remove scopes**: tick `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile` → **Update** → **Save**. Nothing else (the Health scope is added in C2).
7. **Clients → Create client**:
   - Application type: **Web application**. Name: `Trackr sign-in`.
   - Authorized JavaScript origins: `https://trackr.<domain>` and `http://localhost:3000`.
   - Authorized redirect URIs: `https://trackr.<domain>/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`.
   - **Create**. Copy the **Client ID** and **Client secret** into your password manager now (the secret may not be shown again; downloading the JSON also works).
8. Note for `.env`: `GOOGLE_CLIENT_ID=…` and `GOOGLE_CLIENT_SECRET=…`.

The Health API client for the spike is a second client in this project, made in C2.

### A4. Backup encryption key

Backups are encrypted with [age](https://age-encryption.org) before they leave the VM. The VM gets only the public half; the private half stays with you, so a stolen bucket or VM cannot read them.

```powershell
winget install FiloSottile.age
```

Open a new terminal, then:

```powershell
age-keygen -o trackr-backup.key
```

It prints `Public key: age1…`. Note it for `.env` as `BACKUP_AGE_RECIPIENT`. The file `trackr-backup.key` holds three lines: `# created: …`, `# public key: age1…`, and the **private key**, one long line starting `AGE-SECRET-KEY-` (`AGE-SECRET-KEY-PQ-1…` from newer age, whose public keys start `age1pq1`). The terminal shows only the public key; check the private line is in the file (`Get-Content .\trackr-backup.key`), put the whole file in your password manager (as an attachment or its text), then delete the file. Without the private key no backup can ever be restored.

### A5. Backup bucket on Oracle Object Storage

1. Oracle Cloud console → ☰ → **Storage → Buckets** → pick your compartment → **Create bucket**: name `trackr-backups`, Standard tier, everything else default (buckets are private by default) → **Create**.
2. Open the bucket → **Lifecycle policy rules → Create rule**: name `delete-after-30-days`, action **Delete**, 30 days → **Create**.
   - Error `InsufficientServicePermissions` naming `objectstorage-<region>`? Lifecycle rules are run by Oracle's Object Storage service, which needs a one-time IAM policy first. ☰ → **Identity & Security → Policies** → choose the **root compartment** in the compartment picker → **Create policy**: name `objectstorage-lifecycle`, description `Lets Object Storage run lifecycle rules`, **Show manual editor**, paste `Allow service objectstorage-<region> to manage object-family in tenancy` (the service name from the error, for example `objectstorage-ap-hyderabad-1`) → **Create**. Wait a minute, then create the rule again.
3. On the bucket's details, note the **Namespace** (a short random string). Note your **region identifier** too: the region menu at the top shows its name; its identifier looks like `eu-frankfurt-1` or `ap-mumbai-1` (Governance → Regions lists both).
4. Profile icon (top right) → **My profile** → **Customer secret keys → Generate secret key**, name `trackr-backup`. Copy the **secret** at once (shown once); the **Access key** is shown in the list afterwards.
5. Note for `.env`:

```
RCLONE_REMOTE=oci:trackr-backups
RCLONE_CONFIG_OCI_ENDPOINT=https://<namespace>.compat.objectstorage.<region>.oraclecloud.com
RCLONE_CONFIG_OCI_REGION=<region>
RCLONE_CONFIG_OCI_ACCESS_KEY_ID=<access key>
RCLONE_CONFIG_OCI_SECRET_ACCESS_KEY=<secret>
```

This key carries your Oracle user's permissions. Tighter later: a separate user whose policy allows only this bucket.

---

## Part B: on the VM

SSH in as usual (`ssh ubuntu@<vm ip>`).

### B1. Look before changing anything

The VM already runs other apps, so check first and paste back anything surprising:

```bash
whoami                                  # the user; the deploy service assumes "ubuntu"
docker --version && docker compose version
free -m                                 # memory in use by the other apps
ss -ltnp | grep -E ':3100\b' || echo "3100 is free"
docker compose ls                       # projects already running (Ledge's, ...)
systemctl status cloudflared --no-pager 2>/dev/null | head -3
docker ps --format '{{.Names}}  {{.Image}}' | grep -i cloudflared
```

- If port 3100 is taken, tell me: compose then needs another port (and B7 uses it).
- If `docker compose ls` already lists a project named `trackr` (an old V1 deploy, say), stop and tell me: the deploy timer runs `up --remove-orphans`, which would remove that project's containers. Ledge's project and containers are untouched: everything of Trackr's is named `trackr-…` (containers `trackr-trackr-app-1` and so on, network `trackr_default`, volume `trackr_trackr-db-data`), with its own Postgres.
- The last two lines show where the tunnel connector runs today (on this VM: the container `ledge-cloudflared-1`, inside Ledge's project). B7 moves it out on its own, once, so every app can use the `oracle` tunnel.

### B2. Docker (only if B1 found none)

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit
```

SSH in again, then `docker compose version` must print a version.

### B3. The deploy folder

Like Ledge's, Trackr's folder lives in your home directory. Only the deploy files go there, not the code: the app arrives as images from GHCR, so there is nothing to clone or build. The repository is public, so the VM fetches them directly:

```bash
mkdir -p ~/trackr && cd ~/trackr
base=https://raw.githubusercontent.com/abhagyacharan/Trackr-V2/main/deploy
curl -fsSLO $base/compose.yaml
curl -fsSLO $base/systemd/trackr-deploy.service
curl -fsSLO $base/systemd/trackr-deploy.timer
curl -fsSLO $base/trackr-restore.sh && chmod +x trackr-restore.sh
curl -fsSL  $base/env.example -o .env && chmod 600 .env
ls -la
```

`compose.yaml` on the VM does not update itself: when a change to it is merged, fetch it again with the same `curl` line, then `docker compose up -d`.

### B4. Fill in `.env`

Make the two secrets:

```bash
openssl rand -hex 24    # for POSTGRES_PASSWORD
openssl rand -hex 32    # for BETTER_AUTH_SECRET
```

Then `nano .env` and fill it in:

```
TRACKR_TAG=main
POSTGRES_USER=trackr
POSTGRES_PASSWORD=<first value>
POSTGRES_DB=trackr
DATABASE_URL=postgres://trackr:<first value>@trackr-db:5432/trackr
BETTER_AUTH_SECRET=<second value>
BETTER_AUTH_URL=https://trackr.<domain>
GOOGLE_CLIENT_ID=<from A3>
GOOGLE_CLIENT_SECRET=<from A3>
RESEND_API_KEY=<from A2>
EMAIL_FROM="Trackr <no-reply@mail.<domain>>"
BACKUP_AGE_RECIPIENT=<age1… from A4>
RCLONE_REMOTE=oci:trackr-backups
RCLONE_CONFIG_OCI_ENDPOINT=<from A5>
RCLONE_CONFIG_OCI_REGION=<from A5>
RCLONE_CONFIG_OCI_ACCESS_KEY_ID=<from A5>
RCLONE_CONFIG_OCI_SECRET_ACCESS_KEY=<from A5>
```

Leave **empty**: `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`, `TOKEN_ENC_KEY` (all three together arrive in M3; one alone stops the app) and `FITBIT_ACCESS_CONTACT`. Never add `ENABLE_DEV_OUTBOX` (the app refuses to start with it on an https address). Keep `RCLONE_CONFIG_OCI_TYPE` and `_PROVIDER` as they are.

Check that compose accepts it (prints nothing but "env ok" when all is well; it never prints the values):

```bash
docker compose config -q && echo "env ok"
```

### B5. First start

```bash
cd ~/trackr
docker compose pull
docker compose up -d
docker compose ps
```

Expect `trackr-db` healthy, `trackr-migrate` exited (0), `trackr-app` healthy (after about 30 s), `trackr-backup` running. Then:

```bash
docker compose logs trackr-migrate | tail -5
docker compose logs trackr-app | grep '\[env\]'
curl -s http://127.0.0.1:3100/api/health; echo
```

- The `[env]` line should say `Google sign-in on, Resend on, Health API off, contact address on|off` (Health and the contact address turn on once their variables are set).
- Health should answer `{"ok":true,"db":true,…}`.
- If the app keeps restarting, `docker compose logs trackr-app | head -20` names the missing or wrong value. Paste it back.

### B6. The deploy timer

The service assumes user `ubuntu` and folder `/home/ubuntu/trackr`. If `whoami` in B1 said otherwise, `nano trackr-deploy.service` and change `User=` and `WorkingDirectory=` first.

```bash
sudo cp trackr-deploy.service trackr-deploy.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now trackr-deploy.timer
systemctl list-timers trackr-deploy.timer --no-pager
sudo systemctl start trackr-deploy.service && journalctl -u trackr-deploy.service -n 10 --no-pager
```

From now on every successful build of `main` is live within about 2 minutes.

### B7. One tunnel connector for the whole VM, then Trackr's route

The `oracle` tunnel's connector runs inside Ledge's compose project today, so the tunnel reaches only Ledge's Docker network and stops whenever Ledge does. This step moves it, once, into a folder of its own with **host networking**: inside it `localhost` is the VM, so every route points at `localhost:<port>`, and each app only publishes its own port on `127.0.0.1` (Ledge 3000, portfolio 3001, Trackr 3100). It is the same tunnel and the same token; only where the connector runs changes. Ledge and portfolio give a 502 for about a minute during step 4.

1. **Write down the current routes** (your way back): Zero Trust → **Networks → Tunnels** → `oracle` → **Public hostnames** (newer dashboards: **Published application routes**). Note each hostname and its service URL.

2. **Make the connector's folder.** The token is copied from Ledge's `.env` without being printed:

   ```bash
   mkdir -p ~/oracle-tunnel && cd ~/oracle-tunnel
   grep '^TUNNEL_TOKEN=' ~/ledge/.env > .env; chmod 600 .env
   grep -c '^TUNNEL_TOKEN=.' .env        # must print 1
   cat > compose.yaml <<'EOF'
   # The VM's one Cloudflare Tunnel connector (tunnel "oracle"), outside every app.
   # Host networking: dashboard routes point at localhost:<port>, one port per app.
   name: oracle-tunnel
   services:
     cloudflared:
       image: cloudflare/cloudflared:latest
       restart: unless-stopped
       network_mode: host
       command: tunnel --no-autoupdate run
       environment:
         TUNNEL_TOKEN: ${TUNNEL_TOKEN:?set TUNNEL_TOKEN in .env}
       mem_limit: 128m
   EOF
   docker compose config -q && echo "ok"
   ```

   If the count printed `0`: open the `oracle` tunnel in the dashboard → **Configure** → the **Docker** install command, and put the long value after `--token` into `.env` as `TUNNEL_TOKEN=<token>` (`nano .env`).

3. **Find what starts Ledge's connector**, so it does not come back on Ledge's next deploy:

   ```bash
   grep -rn -e 'profile' -e 'COMPOSE_PROFILES' ~/ledge/.env ~/ledge/*.sh ~/ledge/scripts /etc/systemd/system/*.service 2>/dev/null
   crontab -l 2>/dev/null
   ```

   Anything that says `--profile tunnel` or `COMPOSE_PROFILES=tunnel` must lose it (in `.env`: delete the line). If it is in a script or a service you are unsure about, paste it back first.

4. **The switch** (the minute of 502s):

   ```bash
   cd ~/oracle-tunnel && docker compose up -d
   cd ~/ledge && docker compose --profile tunnel rm -sf cloudflared
   ```

   Then in the dashboard, edit each existing route's service to Type **HTTP** and URL **`localhost:3000`** (Ledge) or **`localhost:3001`** (portfolio).

5. **Check:**

   ```bash
   docker compose -f ~/oracle-tunnel/compose.yaml logs | grep -i registered | tail -2
   docker ps --format '{{.Names}}' | grep cloudflared    # only oracle-tunnel-cloudflared-1
   ```

   The dashboard shows `oracle` **Healthy** with one connector (two means Ledge's is still running). Open Ledge's and the portfolio's sites.

6. **Add Trackr:** `oracle` → **Public hostnames** → **Add**: Subdomain `trackr`, Domain `<domain>`, Path empty, Type **HTTP**, URL **`localhost:3100`** → **Save**. Cloudflare creates the `trackr` DNS record itself. Any later app on this VM is the same: publish a free `127.0.0.1` port, add a route.

**Back out** (only if step 5 fails): `cd ~/oracle-tunnel && docker compose down`, then `cd ~/ledge && docker compose --profile tunnel up -d cloudflared`, and put the routes back as written down in step 1.

**Later, in Ledge's and the portfolio's own repositories:** the `cloudflared` service in Ledge's compose and any network the portfolio joins to reach it are no longer used; remove them there when convenient, so nobody starts the old connector again.

**Two Cloudflare settings for Trackr's hostname.** Cloudflare can rewrite pages, which breaks a React app. Rules → **Configuration Rules → Create rule**: name `trackr`, "Hostname equals `trackr.<domain>`", then set **Email Obfuscation: Off** and **Rocket Loader: Off** → Deploy. (Email obfuscation rewrites any address on a page, such as "We sent a link to you@…", and the page then fails to start.)

### B8. Check from outside

On your laptop:

1. `https://trackr.<domain>/api/health` → `{"ok":true,"db":true,…}`.
2. `https://trackr.<domain>` → Welcome (0a). Sign up with a real email address: the verification email should arrive within a minute (look in spam the first time; mark it "not spam"). Open the link: "Email confirmed" (0g).
3. Sign out, then **Continue with Google** with a test-user account from A3: it should land on Today.
4. Response headers (browser dev tools → Network → the page): `strict-transport-security` and `content-security-policy: frame-ancestors 'none'` are present.

### B9. First backup and the practice restore

```bash
cd ~/trackr
docker compose exec trackr-backup backup.sh
docker compose exec trackr-backup sh -c 'rclone lsf "$RCLONE_REMOTE"'
```

The first prints `backup: ok trackr-YYYY-MM-DD.dump.age N bytes in Ns`; the second lists that file. The next morning, `docker compose logs trackr-backup | tail -3` should show the 02:30 UTC run.

Practice restore, into a scratch database (the private key comes to the VM only for this, then is destroyed). On your laptop, save the key from your password manager as `trackr-backup.key`, then:

```powershell
scp .\trackr-backup.key ubuntu@<vm ip>:/tmp/age.key
```

On the VM:

```bash
cd ~/trackr
docker run --rm --network trackr_default --env-file .env \
  -v /tmp/age.key:/run/age-identity.txt:ro \
  ghcr.io/abhagyacharan/trackr-v2-backup:main restore.sh trackr_restore_check latest
shred -u /tmp/age.key
docker compose exec trackr-db psql -U trackr -d trackr -c 'DROP DATABASE trackr_restore_check'
```

It prints the row counts of `user` and `profile` (they should match what you signed up in B8). Delete `trackr-backup.key` from the laptop again. `restore.sh` refuses the live database and the system databases.

### B10. Memory limits (a day after B8)

```bash
docker stats --no-stream
free -m
```

Paste both back. The starting limits in `compose.yaml` are db 512m, app 512m, backup 128m, migrate 256m; we set them from these numbers and record them in `docs/decisions.md`.

---

## Part C: the phone and the spike (M0 exit)

### C1. iPhone

1. Open `https://trackr.<domain>` in Safari → Share → **Add to Home Screen** → Add. The icon should be the Trackr plate on the dark background.
2. Open Trackr from the home screen (no Safari bars should show). Tap **Continue with Google**, pick your account.
3. Write down: did sign-in finish **inside** the installed app and land on Today, or did it open Safari and leave the app signed out? Also sign up by email in the installed app and open the verification email's link (it opens in Safari): is the app then still signed in?
4. Paste the answers back. If Google bounces to Safari, 0a on an installed iPhone shows "Sign in with email" first (flows 00, decision 2).

### C2. Health API spike

In the Trackr project from A3:

1. **Google Auth Platform → Data access → Add or remove scopes**: add `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly` (paste it under "Manually add scopes") → Update → Save.
2. **Clients → Create client**: Web application, name `Trackr Health spike`, redirect URI `http://127.0.0.1:8765/callback` → Create. Copy its ID and secret.
3. The Fitbit must be paired in the Fitbit / Google Health app on your phone and synced at least once.
4. Run `spikes/health-api/` on your laptop as its README says (PowerShell; the script listens on `127.0.0.1:8765`, so the redirect URI only answers while it runs) and paste the output back. Sign in with the Google account your Fitbit or Google Health data is on; another account gets `ACCOUNT_NOT_LINKED`. The answers go into `docs/decisions.md`; the folder stays until the M3 freshness re-run.

Done 2026-12-14, except freshness (decisions).

M0 is done when C1 and C2 are answered, B9 has run, and B10's limits are set.

---

## Reference

### Rolling back

```bash
cd ~/trackr
sed -i 's/^TRACKR_TAG=.*/TRACKR_TAG=<commit sha>/' .env
docker compose pull && docker compose up -d
```

The SHA is on the commit in GitHub (full 40 characters). While `TRACKR_TAG` is a SHA the timer keeps that version; set it back to `main` to resume deploys. Migrations are not rolled back.

### Restoring a backup into the live database

`~/trackr/trackr-restore.sh` does every step in one command. Fetch it once if the folder predates it:

```bash
cd ~/trackr && curl -fsSLO https://raw.githubusercontent.com/abhagyacharan/Trackr-V2/main/deploy/trackr-restore.sh && chmod +x trackr-restore.sh
```

| Command | Does |
| --- | --- |
| `./trackr-restore.sh list` | backups in the bucket, oldest first |
| `./trackr-restore.sh latest` | restore the newest backup |
| `./trackr-restore.sh 2026-12-14` | restore that day's backup |
| `./trackr-restore.sh undo` | put back the database the last restore replaced |
| `./trackr-restore.sh cleanup` | drop the databases earlier restores kept (no undo after this) |

A restore asks you to paste the private key line (`AGE-SECRET-KEY-…`, from your password manager; it is held in memory for the run and shredded, never written to disk), restores into a new database and shows its row counts while the live one is untouched, then asks you to type `RESTORE`. Only then does it pause the deploy timer, stop the app, swap the databases by renaming (the old one is kept as `trackr_before_<time>`), run migrations, start the app, wait until it is healthy and start the timer again. The app is down for about a minute. Data written after the backup was taken (it runs at 02:30 UTC) is in the kept database, not the restored one.

### When something is wrong

| Symptom                                           | Look at                                                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `https://trackr.<domain>` gives 502 or 1033       | `curl -s http://127.0.0.1:3100/api/health` on the VM; if that works, `docker compose -f ~/oracle-tunnel/compose.yaml logs \| tail -20` and the route's URL (`localhost:3100`, B7) |
| App container restarting                          | `docker compose logs trackr-app \| head -20`: it lists the bad `.env` values                                          |
| No verification email                             | Resend dashboard → Emails (shows each send and why it failed); the domain must be Verified                            |
| Google says `redirect_uri_mismatch`               | A3 step 7: the redirect URI must match `https://trackr.<domain>/api/auth/callback/google` exactly                     |
| Google says "access blocked" or "not a test user" | A3 step 5: add that account as a test user                                                                            |
| New version not live                              | `journalctl -u trackr-deploy.service -n 20 --no-pager`, and the Image workflow on GitHub Actions. "pull failed, trying again" followed by "Finished" is fine                      |
| Backup failed                                     | `docker compose logs trackr-backup \| tail`: lines start `backup: FAILED:` with the reason                            |
