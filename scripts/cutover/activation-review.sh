#!/usr/bin/env bash
# Offline rehearsal. A schema-only export from the local Colima DB is rebuilt
# in a disposable, networkless PostgreSQL cluster. No account data is copied.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
export DOCKER_HOST="unix://$HOME/.colima/classfy/docker.sock"
unset DOCKER_CONTEXT PGHOST PGPORT PGUSER PGDATABASE PGSERVICE PGPASSWORD
container=supabase_db_classfy-staging
grep -qx 'project_id = "classfy-staging"' staging/local/supabase/config.toml
[[ -S "$HOME/.colima/classfy/docker.sock" ]]
image=$(docker inspect -f '{{.Config.Image}}' "$container")
[[ "$image" == public.ecr.aws/supabase/postgres:* ]]
shasum -a 256 -c docs/cutover/migrations.sha256 >/dev/null
private_dir="$HOME/.classfy-cutover-local"
mkdir -p "$private_dir"
[[ ! -L "$private_dir" && -O "$private_dir" ]]
chmod 700 "$private_dir"
work=$(mktemp -d "$private_dir/activation.XXXXXX")
docker exec "$container" pg_dump -U postgres -d postgres --format=custom --schema-only --no-owner \
  --schema=public --schema=auth --schema=storage --schema=classfy_internal > "$work/schema.dump"
pg_restore -l "$work/schema.dump" | grep -Ev 'classfy_|creator_requests_waitlist_id|waitlist_creator_application_valid|full_lessons_paid_access|courses_paid_access|calculate_eligible_revenue_v1|close_economic_cycle_v1|run_reconciliation_v1| SCHEMA - public ' > "$work/baseline.list"
pg_restore -L "$work/baseline.list" --no-owner --no-privileges -f "$work/legacy.sql" "$work/schema.dump"
# Reconstruct the four pre-expansion tables inside the disposable instance only.
python3 - "$work/legacy.sql" <<'PY'
import re,sys
from pathlib import Path
p=Path(sys.argv[1])
sql=p.read_text()
for table,fields in [('contents','minimum_tier|sample_format'),('courses','minimum_tier'),('creator_requests','modality|waitlist_id'),('waitlist','pitch')]:
    a=sql.index('CREATE TABLE public.'+table+' (')
    b=sql.index('\n);',a)
    rows=[row for row in sql[a:b].splitlines() if not re.search(r'\b('+fields+r')\b',row)]
    rows[-1]=rows[-1].rstrip(',')
    sql=sql[:a]+'\n'.join(rows)+sql[b:]
p.write_text(sql)
PY
cat > "$work/setup.sql" <<'SQL'
create role anon; create role authenticated; create role service_role bypassrls;
create role authenticator; create role dashboard_user; create role supabase_admin;
create role supabase_auth_admin; create role supabase_storage_admin; create role supabase_functions_admin;
create role supabase_realtime_admin; create role supabase_read_only_user; create role supabase_superuser;
create schema extensions;
create extension pgcrypto with schema extensions;
create extension "uuid-ossp" with schema extensions;
SQL
cat > "$work/fixtures.sql" <<'SQL'
insert into public.platform_settings(key,value) values('economic_v1','{"pool_percentage":40,"minimum_withdrawal_amount":10}');
insert into auth.users(id,email,raw_user_meta_data) values('11111111-1111-4111-8111-111111111111','legacy@example.invalid','{"display_name":"Legacy"}');
select set_config('request.jwt.claim.role','service_role',false);
insert into public.courses(creator_id,title,visibility,status) values('11111111-1111-4111-8111-111111111111','Legado','free','approved');
select public.sync_subscription_state_v1('11111111-1111-4111-8111-111111111111','active','pro',now()+interval '1 month','qa-existing',null);
SQL
cat > "$work/verify.sql" <<'SQL'
do $$
begin
 if not public.classfy_can_watch((select id from public.courses where title='Legado'),'22222222-2222-4222-8222-222222222222')
   then raise exception 'legacy_free_access_changed'; end if;
 if (select plan from public.profiles where id='11111111-1111-4111-8111-111111111111')<>'pro'
   or (select plan_expires_at from public.profiles where id='11111111-1111-4111-8111-111111111111')<=now()
   then raise exception 'legacy_access_changed'; end if;
 if (select (value->>'pool_percentage')::int from public.platform_settings where key='economic_v1')<>25
   then raise exception 'fund_not_activated'; end if;
 if not has_function_privilege('service_role','public.classfy_reverse_invoice(text,text,text,text,integer)','execute')
   or has_function_privilege('authenticated','public.classfy_reverse_invoice(text,text,text,text,integer)','execute')
   then raise exception 'invalid_reversal_grant'; end if;
end $$;
SQL
cat "$work/legacy.sql" "$work/fixtures.sql" > "$work/baseline.sql"
cp docs/cutover/{expansao,ativacao}.sql "$work/"
cp scripts/cutover/preflight.sql "$work/"
cp supabase/tests/classfy_{invoice_reconciliation,official_economy,funds_and_access,points_reserve,devices,founder_badge}.sql "$work/"
cat supabase/migrations/20261228*.sql > "$work/full.sql"
tar -C "$work" -cf - setup.sql baseline.sql full.sql expansao.sql ativacao.sql verify.sql preflight.sql \
  classfy_invoice_reconciliation.sql classfy_official_economy.sql classfy_funds_and_access.sql classfy_points_reserve.sql classfy_devices.sql classfy_founder_badge.sql | \
  docker run --rm --pull=never --network none --user postgres --entrypoint sh \
  --tmpfs /tmp:rw,mode=1777,size=768m -i "$image" -ec '
  export PGHOST=/tmp PGDATA=/tmp/activation PGUSER=postgres PGDATABASE=postgres
  cd /tmp
  tar -xf -
  initdb -D "$PGDATA" --auth=trust --no-locale -E UTF8 >/dev/null
  pg_ctl -D "$PGDATA" -o "-c listen_addresses= -k /tmp" -l /tmp/pg.log start >/dev/null
  trap "pg_ctl -D /tmp/activation -m fast stop >/dev/null" EXIT
  run(){ psql -X -qAt -v ON_ERROR_STOP=1 -d "$1" -f "$2" >/dev/null; }
  run postgres setup.sql
  run postgres baseline.sql
  createdb -T postgres full
  createdb -T postgres split
  createdb -T postgres blocked
  run full full.sql
  run split expansao.sql
  run split ativacao.sql
  run blocked expansao.sql
  psql -X -qAt -d blocked -v ON_ERROR_STOP=1 <<\SQL
  insert into public.courses(creator_id,title,visibility,status) values ($$11111111-1111-4111-8111-111111111111$$,$$QA$$,$$free$$,$$pending$$);
SQL
  if run blocked ativacao.sql 2>/tmp/blocked.log; then exit 1; fi
  grep -q legacy_free_catalog_requires_review /tmp/blocked.log
  for db in full split; do
    run "$db" verify.sql
    for test in classfy_*.sql; do run "$db" "$test"; done
    psql -X -qAt -v ON_ERROR_STOP=1 -d "$db" -f preflight.sql > "$db.checks"
    awk -F"|" "NF!=2 || \$2!=0 {bad=1} END {exit (bad || NR==0)}" "$db.checks"
    pg_dump -s --no-owner -d "$db" | grep -Ev "^\\\\(un)?restrict|^--" > "$db.schema"
  done
  cmp full.checks split.checks
  cmp full.schema split.schema
  printf "PASS · full and split schema, grants, legacy access, checks, transactional tests and blocked Free catalogue\n"
' 2>"$work/review.log" || {
  printf 'Falha local. Diagnóstico em %s\n' "$work/review.log" >&2
  exit 1
}
