#!/bin/sh
# Creates CafeSync's database and its two database users inside a Postgres that already exists
# (the one your other projects use). Safe to run twice: it skips what is already there.
#
#   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=... \
#   CAFEOS_ADMIN_PASSWORD=... CAFEOS_APP_PASSWORD=... sh docker/shared-db-setup.sh
#
# PGUSER must be allowed to create roles and databases (usually "postgres"). It is used only here and is
# never stored. Other projects' databases are not touched.
set -eu
: "${CAFEOS_ADMIN_PASSWORD:?set CAFEOS_ADMIN_PASSWORD}" "${CAFEOS_APP_PASSWORD:?set CAFEOS_APP_PASSWORD}"
DB="${DB_NAME:-cafeos}"

q() { psql -X -v ON_ERROR_STOP=1 -d postgres -tA "$@"; }

[ "$(q -c "SELECT 1 FROM pg_roles WHERE rolname='cafeos_admin'")" = 1 ] || \
  q -v pw="$CAFEOS_ADMIN_PASSWORD" <<'SQL'
CREATE ROLE cafeos_admin WITH LOGIN BYPASSRLS NOCREATEDB NOCREATEROLE NOSUPERUSER PASSWORD :'pw';
SQL
[ "$(q -c "SELECT 1 FROM pg_roles WHERE rolname='cafeos_app'")" = 1 ] || \
  q -v pw="$CAFEOS_APP_PASSWORD" <<'SQL'
CREATE ROLE cafeos_app WITH LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB PASSWORD :'pw';
SQL
[ "$(q -c "SELECT 1 FROM pg_database WHERE datname='$DB'")" = 1 ] || q -c "CREATE DATABASE \"$DB\" OWNER cafeos_admin"
# Other projects' users on this server must not even be able to connect.
q -c "REVOKE CONNECT, TEMPORARY ON DATABASE \"$DB\" FROM PUBLIC"
q -c "GRANT CONNECT ON DATABASE \"$DB\" TO cafeos_app"
echo "CafeSync database '$DB' is ready. Next: docker compose -f docker/compose.shared.yml --env-file docker/.env up -d --build"
