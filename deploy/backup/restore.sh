#!/usr/bin/env bash
# Restore a backup into a SCRATCH database and print row counts. Never into the live database.
#
# Usage: restore.sh <scratch_db_name> [backup_file_name|latest]
# Env:   RCLONE_REMOTE, rclone config (as for backup.sh)
#        AGE_IDENTITY_FILE   path to the age private key (default /run/age-identity.txt; keep it off the VM,
#                            mount it only for the restore)
#        DATABASE_URL        server to restore on (the scratch db is created next to the live one, same server)
# The dump is decrypted in the pipe into pg_restore: no plaintext on disk.
set -Eeuo pipefail

scratch="${1:-}"
which="${2:-latest}"
[ -n "$scratch" ] || { echo "usage: restore.sh <scratch_db_name> [backup_file|latest]" >&2; exit 2; }
[[ "$scratch" =~ ^[a-z][a-z0-9_]*$ ]] || { echo "restore: scratch db name must match [a-z][a-z0-9_]*" >&2; exit 2; }

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${RCLONE_REMOTE:?RCLONE_REMOTE is not set}"
identity="${AGE_IDENTITY_FILE:-/run/age-identity.txt}"
[ -r "$identity" ] || { echo "restore: age identity file not readable: $identity" >&2; exit 2; }

remote="${RCLONE_REMOTE%/}"
live_db="${DATABASE_URL##*/}"; live_db="${live_db%%\?*}"
base="${DATABASE_URL%/*}"
case "$scratch" in
  "$live_db"|postgres|template0|template1)
    echo "restore: refusing to restore into '$scratch' (the live or a system database)" >&2
    exit 2 ;;
esac

if [ "$which" = "latest" ]; then
  which=$(rclone lsf --files-only "$remote" | grep -E '^trackr-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump\.age$' | sort | tail -n 1 || true)
  [ -n "$which" ] || { echo "restore: no backups found in $remote" >&2; exit 1; }
fi
echo "restore: using $which -> database $scratch"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$scratch\"" -c "CREATE DATABASE \"$scratch\""
rclone cat "$remote/$which" | age -d -i "$identity" | pg_restore --no-owner --no-acl --exit-on-error -d "$base/$scratch"

echo "restore: row counts in $scratch"
for t in user users profile profiles; do
  exists=$(psql "$base/$scratch" -Atc "select to_regclass('public.\"$t\"') is not null")
  if [ "$exists" = "t" ]; then
    printf '  %s: %s\n' "$t" "$(psql "$base/$scratch" -Atc "select count(*) from public.\"$t\"")"
  fi
done
echo "restore: done. Drop the scratch database when finished: DROP DATABASE \"$scratch\";"
