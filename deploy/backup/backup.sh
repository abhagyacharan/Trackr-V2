#!/usr/bin/env bash
# Nightly backup: pg_dump -Fc | age -r RECIPIENT | rclone -> $RCLONE_REMOTE/trackr-YYYY-MM-DD.dump.age
# The dump is encrypted in the pipe and streamed to the remote: no plaintext (and no file) on local disk.
# Env: DATABASE_URL, BACKUP_AGE_RECIPIENT, RCLONE_REMOTE (e.g. oci:trackr-backups, or a local path for tests),
#      rclone remote config via RCLONE_CONFIG_<NAME>_* variables.
#      BACKUP_PING_URL (optional): a Healthchecks.io-style URL, pinged on success and at <url>/fail on
#      failure, so a backup that fails or stops running (the check's grace runs out) sends an alert.
set -Eeuo pipefail

# Best effort: a ping that cannot be sent never changes the backup's own result.
ping() { [ -n "${BACKUP_PING_URL:-}" ] && wget -q -T 10 -O /dev/null "${BACKUP_PING_URL%/}$1" 2>/dev/null || true; }
fail() { echo "backup: FAILED: $*" >&2; ping /fail; exit 1; }
trap 'ping /fail' ERR

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is not set}"
: "${RCLONE_REMOTE:?RCLONE_REMOTE is not set}"

name="trackr-$(date -u +%F).dump.age"
remote="${RCLONE_REMOTE%/}"
started=$(date +%s)

# Upload under a .partial name so a failed dump never leaves a file that looks complete.
if ! pg_dump -Fc --no-owner "$DATABASE_URL" \
  | age -r "$BACKUP_AGE_RECIPIENT" \
  | rclone rcat "$remote/$name.partial"; then
  rclone deletefile "$remote/$name.partial" >/dev/null 2>&1 || true
  fail "pg_dump, age or upload returned an error ($name)"
fi

rclone moveto "$remote/$name.partial" "$remote/$name" || fail "could not finalise $name"

bytes=$(rclone size --json "$remote/$name" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')
[ -n "$bytes" ] && [ "$bytes" -gt 0 ] || fail "$name is empty or missing on the remote"

echo "backup: ok $name ${bytes} bytes in $(( $(date +%s) - started ))s"
ping ""
