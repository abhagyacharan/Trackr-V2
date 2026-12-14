#!/usr/bin/env bash
# trackr-restore.sh: put Trackr's live database back to a backup, in one command.
# Lives in the deploy folder on the VM (~/trackr), next to compose.yaml and .env.
#
#   ./trackr-restore.sh list              backups in the bucket, oldest first
#   ./trackr-restore.sh latest            restore the newest backup
#   ./trackr-restore.sh 2026-12-14        restore that day's backup (or give the file name,
#                                         trackr-2026-12-14.dump.age)
#   ./trackr-restore.sh undo              go back to the database the last restore replaced
#   ./trackr-restore.sh cleanup           drop the old databases earlier restores kept
#
# A restore:
#   1. asks for the private age key: paste the AGE-SECRET-KEY-... line. It is kept only in
#      memory-backed /dev/shm for this run and shredded on exit, never on disk.
#   2. restores the backup into a new database next to the live one and prints its row counts.
#      The live database is untouched so far; you can still say no.
#   3. after you type RESTORE: pauses the deploy timer, stops the app and the backup job, renames
#      the live database to <db>_before_<time> and the restored one to <db>, runs migrations and
#      starts the app, waits until it is healthy, and starts the timer again.
# The replaced database is kept, so `undo` can put it back; `cleanup` drops it when you are sure.
set -Eeuo pipefail
cd "$(dirname "$(readlink -f "$0")")"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\ntrackr-restore: %s\n' "$*" >&2; exit 1; }

[ -f compose.yaml ] && [ -f .env ] || die "run me from the deploy folder (it holds compose.yaml and .env)"

# psql as the database owner inside trackr-db, on the maintenance database.
sql() {
  docker compose exec -T trackr-db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -Atc "$1"' sh "$1"
}

timer=trackr-deploy.timer
paused=0
app_stopped=0
keyfile=""

pause_deploys() {
  if command -v systemctl >/dev/null && systemctl is-active --quiet "$timer"; then
    sudo systemctl stop "$timer"
    paused=1
    while systemctl is-active --quiet trackr-deploy.service; do sleep 2; done
  fi
}

resume_deploys() {
  if [ "$paused" = 1 ]; then
    sudo systemctl start "$timer" && paused=0
  fi
}

on_exit() {
  local rc=$?
  if [ -n "$keyfile" ] && [ -f "$keyfile" ]; then shred -u "$keyfile" 2>/dev/null || rm -f "$keyfile"; fi
  if [ "$rc" -ne 0 ] && [ "$app_stopped" = 1 ]; then
    printf '\nSomething failed after the app was stopped; starting it again.\n' >&2
    docker compose up -d >&2 || true
  fi
  resume_deploys || true
}
trap on_exit EXIT

docker compose exec -T trackr-db true 2>/dev/null || die "trackr-db is not running (docker compose up -d trackr-db first)"
live=$(docker compose exec -T trackr-db printenv POSTGRES_DB | tr -d '\r')
[[ "$live" =~ ^[a-z][a-z0-9_]*$ ]] || die "unexpected database name '$live'"
stamp=$(date -u +%Y%m%d_%H%M%S)

read_key() {
  keyfile=$(mktemp -p /dev/shm trackr-age.XXXXXX 2>/dev/null || mktemp)
  chmod 600 "$keyfile"
  printf '\nPaste the private key line (it starts AGE-SECRET-KEY-), then press Enter. It is not shown.\n> '
  local key
  IFS= read -rs key
  echo
  key=$(printf '%s' "$key" | tr -d '\r[:space:]')
  [[ "$key" == AGE-SECRET-KEY-* ]] || die "that is not an age private key (the line starts AGE-SECRET-KEY-)"
  printf '%s\n' "$key" >"$keyfile"
}

wait_healthy() {
  say "Waiting for the app to be healthy"
  local id status i
  id=$(docker compose ps -q trackr-app)
  for i in $(seq 1 60); do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo missing)
    if [ "$status" = healthy ]; then
      curl -fsS http://127.0.0.1:3100/api/health && echo
      return 0
    fi
    sleep 3
  done
  die "the app is not healthy after 3 minutes. Look at: docker compose logs --tail 50 trackr-migrate trackr-app
If the restored data is the problem, ./trackr-restore.sh undo puts the previous database back."
}

# Make <new> the live database; the current live one is renamed to <aside>.
swap_in() {
  local new=$1 aside=$2
  say "Pausing deploys and stopping the app and the backup job"
  pause_deploys
  app_stopped=1
  docker compose stop trackr-app trackr-backup
  sql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('$live', '$new') AND pid <> pg_backend_pid()" >/dev/null
  say "Swapping databases: $live -> $aside, $new -> $live"
  sql "ALTER DATABASE \"$live\" RENAME TO \"$aside\""
  if ! sql "ALTER DATABASE \"$new\" RENAME TO \"$live\""; then
    sql "ALTER DATABASE \"$aside\" RENAME TO \"$live\"" || true
    die "could not rename $new to $live; the live database was put back as it was"
  fi
  say "Running migrations and starting the app"
  docker compose up -d
  wait_healthy
  app_stopped=0
  resume_deploys
}

list_backups() {
  docker compose exec -T trackr-backup sh -c 'rclone lsf --files-only --format sp --separator "  " "$RCLONE_REMOTE"' |
    grep -E 'trackr-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump\.age$' | sort -k2 |
    awk '{ printf "  %s  (%.1f KB)\n", $2, $1 / 1024 }'
}

kept_databases() {
  sql "SELECT datname FROM pg_database WHERE datname ~ '^${live}_(before|undone|restore)_[0-9]{8}_[0-9]{6}\$' ORDER BY datname"
}

cmd="${1:-}"
case "$cmd" in
  list)
    say "Backups in the bucket"
    list_backups
    ;;

  latest | trackr-*.dump.age | [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9])
    which="$cmd"
    [[ "$which" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] && which="trackr-$which.dump.age"
    [[ "$which" == latest || "$which" =~ ^trackr-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump\.age$ ]] ||
      die "backup names look like trackr-2026-12-14.dump.age (see ./trackr-restore.sh list)"
    scratch="${live}_restore_${stamp}"
    read_key
    say "Restoring $which into a new database ($scratch); the live one is untouched"
    if ! docker compose run --rm -v "$keyfile:/run/age-identity.txt:ro" trackr-backup restore.sh "$scratch" "$which"; then
      sql "DROP DATABASE IF EXISTS \"$scratch\"" >/dev/null || true
      die "the restore failed (wrong key, or no such backup?). Nothing was changed."
    fi
    printf '\nThis replaces the live database "%s" with the backup above.\n' "$live"
    printf 'The app is down for about a minute. The current database is kept as "%s_before_%s" (undo puts it back).\n' "$live" "$stamp"
    printf 'Type RESTORE to go ahead, anything else to stop: '
    read -r answer
    if [ "$answer" != RESTORE ]; then
      sql "DROP DATABASE \"$scratch\"" >/dev/null
      echo "Stopped. Nothing was changed."
      exit 0
    fi
    swap_in "$scratch" "${live}_before_${stamp}"
    say "Done: the live database is now the backup restored above. Undo with ./trackr-restore.sh undo"
    ;;

  undo)
    aside=$(sql "SELECT datname FROM pg_database WHERE datname ~ '^${live}_before_[0-9]{8}_[0-9]{6}\$' ORDER BY datname DESC LIMIT 1")
    [ -n "$aside" ] || die "no database from an earlier restore to go back to"
    printf '\nThis puts back "%s" as the live database "%s".\n' "$aside" "$live"
    printf 'The current live database is kept as "%s_undone_%s". The app is down for about a minute.\n' "$live" "$stamp"
    printf 'Type UNDO to go ahead, anything else to stop: '
    read -r answer
    [ "$answer" = UNDO ] || { echo "Stopped. Nothing was changed."; exit 0; }
    swap_in "$aside" "${live}_undone_${stamp}"
    say "Done: $aside is the live database again."
    ;;

  cleanup)
    kept=$(kept_databases)
    [ -n "$kept" ] || { echo "No databases from earlier restores. Nothing to clean up."; exit 0; }
    say "Databases kept by earlier restores"
    printf '  %s\n' $kept
    printf '\nThese are dropped for good (undo is no longer possible). Type DELETE to go ahead: '
    read -r answer
    [ "$answer" = DELETE ] || { echo "Stopped. Nothing was changed."; exit 0; }
    for db in $kept; do
      sql "DROP DATABASE \"$db\"" >/dev/null && echo "  dropped $db"
    done
    ;;

  *)
    sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
