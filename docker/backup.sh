#!/bin/sh
# Database + uploaded files. Run nightly from the server's crontab:
#   30 2 * * * /opt/cafeos/docker/backup.sh
# With the shared PostgreSQL (compose.shared.yml) add the mode, and have pg_dump installed:
#   30 2 * * * COMPOSE=compose.shared.yml /opt/cafeos/docker/backup.sh
# Copy the results off this server too — a backup on the same disk is not a backup.
set -eu
cd "$(dirname "$0")"
FILE="${COMPOSE:-compose.prod.yml}"
DIR="${BACKUP_DIR:-/var/backups/cafeos}"
STAMP="$(date +%F-%H%M)"
umask 077
mkdir -p "$DIR"
compose() { docker compose -f "$FILE" --env-file .env "$@"; }
setting() { sed -n "s/^$1=//p" .env | tail -n 1; }

if [ "$FILE" = compose.shared.yml ]; then
  DB="$(setting DB_NAME)"; PORT="$(setting DB_PORT)"
  PGPASSWORD="$(setting CAFEOS_ADMIN_PASSWORD)" pg_dump -h "${PGHOST:-127.0.0.1}" -p "${PORT:-5432}" -U cafeos_admin -Fc "${DB:-cafeos}" > "$DIR/db-$STAMP.dump"
else
  compose exec -T postgres pg_dump -U postgres -Fc cafeos > "$DIR/db-$STAMP.dump"
fi
compose exec -T app tar -C /data -czf - uploads > "$DIR/uploads-$STAMP.tar.gz"
# Only our own old files: the folder may be shared with other projects' backups.
find "$DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'uploads-*.tar.gz' \) -mtime +14 -delete
echo "Backup written to $DIR ($STAMP)"
