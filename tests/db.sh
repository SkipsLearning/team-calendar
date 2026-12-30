#!/usr/bin/env bash
# Fresh temporary server with no TCP listener. Never use the caller's cluster.
set -euo pipefail
cd "$(dirname "$0")/.."
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSFILE PGSSLMODE
export PGHOST="$(mktemp -d /tmp/calendar-test.XXXXXXXX)" PGUSER=postgres PGPORT=58631 PGDATABASE=postgres PGTZ=UTC
export PGDATA="$PGHOST/data"
trap 'if test -s "$PGDATA/postmaster.pid"; then pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null || exit 1; fi; if [[ "$PGHOST" == /tmp/calendar-test.???????? ]]; then python3 -c "import os,shutil;shutil.rmtree(os.environ[\"PGHOST\"])"; fi' EXIT
initdb -U postgres --encoding=UTF8 --no-locale -A trust >/dev/null
pg_ctl -D "$PGDATA" -o "-c listen_addresses='' -k $PGHOST -p $PGPORT" -l "$PGHOST/log" -w start >/dev/null
psql -Xqv ON_ERROR_STOP=1 <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
SQL
for f in supabase/migrations/*.sql; do psql -Xqv ON_ERROR_STOP=1 -f "$f"; done
psql -Xqv ON_ERROR_STOP=1 -f tests/access.sql
if test -f tests/roundtrip.py; then python3 tests/roundtrip.py; fi
