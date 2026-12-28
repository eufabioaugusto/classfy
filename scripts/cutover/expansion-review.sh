#!/usr/bin/env bash
# Use a synthetic, minimal baseline in an isolated instance, never the staging DB.
set -euo pipefail
cd "$(dirname "$0")/../.."
export DOCKER_HOST="unix://$HOME/.colima/classfy/docker.sock"
unset DOCKER_CONTEXT PGHOST PGPORT PGUSER PGDATABASE PGSERVICE PGPASSWORD
[[ -S "$HOME/.colima/classfy/docker.sock" ]]
image=$(docker inspect -f '{{.Config.Image}}' supabase_db_classfy-staging)
[[ "$image" == public.ecr.aws/supabase/postgres:* ]]
{
  cat <<'SQL'
create role anon;
create role authenticated;
create role service_role;
create table public.profiles(id uuid primary key);
create table public.waitlist(id uuid primary key);
create table public.creator_requests(id uuid primary key);
create table public.contents(id uuid primary key);
create table public.courses(id uuid primary key);
insert into public.profiles values (gen_random_uuid());
SQL
  cat docs/cutover/expansao.sql
  cat <<'SQL'
do $$
begin
 if (select count(*) from public.profiles)<>1 then raise exception 'old row changed'; end if;
 if (select count(*) from public.classfy_prices)<>8 then raise exception 'invalid catalogue'; end if;
 if (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'
   and relname like 'classfy_%' and relrowsecurity)<>12 then raise exception 'missing RLS'; end if;
 if exists (select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'classfy_%'
   and (has_table_privilege('anon',oid,'select,insert,update,delete') or
        has_table_privilege('authenticated',oid,'select,insert,update,delete') or
        has_table_privilege('service_role',oid,'select,insert,update,delete')))
 then raise exception 'early permission'; end if;
 if exists(select 1 from pg_trigger where not tgisinternal) then raise exception 'unexpected trigger'; end if;
 if (select count(*) from information_schema.columns where table_schema='public'
   and table_name in ('waitlist','creator_requests','contents','courses') and is_nullable='YES')<>6
 then raise exception 'invalid columns'; end if;
end;
$$;
SQL
} | docker run --rm --pull=never --network none --user postgres --entrypoint sh \
  --tmpfs /tmp:rw,mode=1777,size=256m -i "$image" -ec '
  export PGHOST=/tmp PGDATA=/tmp/expansion PGUSER=postgres PGDATABASE=postgres
  initdb -D "$PGDATA" --auth=trust --no-locale -E UTF8 >/dev/null
  pg_ctl -D "$PGDATA" -o "-c listen_addresses= -k /tmp" -l /tmp/pg.log start >/dev/null
  trap "pg_ctl -D /tmp/expansion -m fast stop >/dev/null" EXIT
  psql -X -q -v ON_ERROR_STOP=1
'
printf 'PASS expansão sintética · 6 colunas opcionais, 12 tabelas com RLS, 8 preços, sem ativação\n'
