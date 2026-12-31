#!/usr/bin/env bash
# Called exclusively inside the disposable cluster started by tests/db.sh.
set -euo pipefail
[[ "$PGHOST" == /tmp/calendar-test.???????? && "$PGDATA" == "$PGHOST/data" && -f "$PGDATA/postmaster.pid" ]] || exit 1
psql -Xqv ON_ERROR_STOP=1 -c "insert into auth.users(id) values(md5('fixture')::uuid)"
if psql -Xqf scripts/initialize-empty.sql >"$PGHOST/not-empty.log" 2>&1; then exit 1; fi
grep -q 'Non-empty instance' "$PGHOST/not-empty.log"
test "$(psql -XqAtc 'select count(*) from auth.users')" = 1
test "$(psql -XqAtc 'select count(*) from private.migration_receipt where released_at is null')" = 1
psql -Xqv ON_ERROR_STOP=1 -c "delete from auth.users where id=md5('fixture')::uuid"
psql -Xqf scripts/initialize-empty.sql
test "$(psql -XqAtc 'select count(*) from private.migration_receipt where released_at is not null')" = 1
test "$(psql -XqAtc 'select count(*) from public.profiles')" = 0
if psql -Xqf scripts/initialize-empty.sql >"$PGHOST/repeated.log" 2>&1; then exit 1; fi
grep -q 'already initialized' "$PGHOST/repeated.log"
echo 'PASS new installation, non-empty and repeat initialization refused'
