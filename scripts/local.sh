#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .local
supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >/dev/null
# A Docker VM without host mounts creates an empty directory in place of a bind-mounted file.
# Kong follows the directory redirect, so provide the same public template as its index.
if docker exec supabase_kong_team-calendar test -d /home/kong/templates/email/magic_link.html; then
    docker cp supabase/templates/code.html supabase_kong_team-calendar:/home/kong/templates/email/magic_link.html/index.html
    docker restart supabase_auth_team-calendar >/dev/null
fi
supabase status -o env | awk -F'"' '/^ANON_KEY=/{print "VITE_CALENDAR_KEY=" $2}' > .env.local.tmp
grep -q '^VITE_CALENDAR_KEY=.' .env.local.tmp
echo 'VITE_CALENDAR_URL=http://127.0.0.1:57421' >> .env.local.tmp
mv .env.local.tmp .env.local
echo "Календарь готов к запуску через npm run dev"
