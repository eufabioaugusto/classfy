#!/usr/bin/env bash
# Rehearsal against the isolated Colima profile. No remote URL or credentials accepted.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
export DOCKER_HOST="unix://$HOME/.colima/classfy/docker.sock"
unset DOCKER_CONTEXT PGHOST PGPORT PGUSER PGDATABASE PGSERVICE PGPASSWORD
container=supabase_db_classfy-staging
project=staging/local/supabase/config.toml
grep -qx 'project_id = "classfy-staging"' "$project"
[[ -S "$HOME/.colima/classfy/docker.sock" ]]
image=$(docker inspect -f '{{.Config.Image}}' "$container")
[[ "$image" == public.ecr.aws/supabase/postgres:* ]]
private_dir="$HOME/.classfy-cutover-local"
mkdir -p "$private_dir"
[[ ! -L "$private_dir" && -O "$private_dir" ]]
chmod 700 "$private_dir"
work=$(mktemp -d "$private_dir/restore.XXXXXX")
dump="$work/classfy-local.dump"
docker exec "$container" pg_dump -U postgres -d postgres --format=custom --no-owner \
  --schema=public --schema=auth --schema=storage --schema=classfy_internal --schema=supabase_migrations > "$dump"
test -s "$dump"
shasum -a 256 "$dump" > "$work/checksum"
shasum -a 256 -c "$work/checksum"
# Only aggregate counts go into the evidence, never user records.
cat > "$work/counts.sql" <<'SQL'
select 'migrations', count(*) from supabase_migrations.schema_migrations
union all select 'users', count(*) from auth.users
union all select 'profiles', count(*) from public.profiles
union all select 'subscriptions', count(*) from public.classfy_memberships
union all select 'invoices', count(*) from public.classfy_invoices
union all select 'creator_ledger', count(*) from public.classfy_creator_ledger
union all select 'points', count(*) from public.classfy_point_awards
union all select 'wallet_transactions', count(*) from public.wallet_transactions
union all select 'withdrawals', count(*) from public.withdraw_requests
union all select 'storage_metadata', count(*) from storage.objects
order by 1;
SQL
docker exec -i "$container" psql -X -U postgres -d postgres -At -v ON_ERROR_STOP=1 < "$work/counts.sql" > "$work/before"
# New, disposable PostgreSQL instance. No network or host mounts, no existing DB touched.
docker run --rm --pull=never --network none --user postgres --entrypoint sh \
  --tmpfs /tmp:rw,mode=1777,size=512m -i "$image" -ec '
  export PGHOST=/tmp PGDATA=/tmp/restore PGUSER=postgres PGDATABASE=postgres
  initdb -D "$PGDATA" --auth=trust --no-locale -E UTF8 >/dev/null
  pg_ctl -D "$PGDATA" -o "-c listen_addresses= -k /tmp" -l /tmp/pg.log start >/dev/null
  trap "pg_ctl -D /tmp/restore -m fast stop >/dev/null" EXIT
  psql -X -v ON_ERROR_STOP=1 -q <<SQL
  create role anon; create role authenticated; create role service_role bypassrls;
  create role authenticator; create role dashboard_user; create role supabase_admin;
  create role supabase_auth_admin; create role supabase_storage_admin; create role supabase_functions_admin;
  create role supabase_realtime_admin; create role supabase_read_only_user; create role supabase_superuser;
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create extension "uuid-ossp" with schema extensions;
SQL
  cat > /tmp/archive
  pg_restore -l /tmp/archive | grep -v " SCHEMA - public " > /tmp/restore-list
  pg_restore --use-list=/tmp/restore-list --no-owner --exit-on-error --single-transaction -d postgres /tmp/archive
  psql -X -v ON_ERROR_STOP=1 -At -c "$1"
' restore "$(cat "$work/counts.sql")" < "$dump" > "$work/after" 2> "$work/restore.log" || {
  printf 'Falha na restauração isolada. Evidência local em %s\n' "$work" >&2
  exit 1
}
cmp "$work/before" "$work/after"
printf 'Restauração local verificada em %s\n' "$work"
cat "$work/after"
