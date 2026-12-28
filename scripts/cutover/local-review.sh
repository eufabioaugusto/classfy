#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
export DOCKER_HOST="unix://$HOME/.colima/classfy/docker.sock"
unset DOCKER_CONTEXT PGHOST PGPORT PGUSER PGDATABASE PGSERVICE PGPASSWORD
container=supabase_db_classfy-staging
work=staging/local
grep -qx 'project_id = "classfy-staging"' "$work/supabase/config.toml"
[[ -S "$HOME/.colima/classfy/docker.sock" ]]
[[ "$(docker inspect -f '{{.State.Status}}' "$container")" == running ]]
shasum -a 256 -c docs/cutover/migrations.sha256
for file in supabase/migrations/20261228*.sql; do
  cmp "$file" "$work/supabase/migrations/${file##*/}"
  version="${file##*/}"
  version="${version%%_*}"
  [[ "$(docker exec "$container" psql -X -U postgres -d postgres -Atc "select count(*) from supabase_migrations.schema_migrations where version='$version'")" == 1 ]]
done
for path in http://127.0.0.1:3218/planos http://127.0.0.1:3219/ http://127.0.0.1:3218/__classfy/mock.mp4; do
  curl --noproxy '*' --max-time 5 -fsS -o /dev/null "$path"
  printf 'OK %s\n' "$path"
done
docker exec -i "$container" psql -X -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 \
  < scripts/cutover/preflight.sql | tee "$work/cutover-checks.txt"
awk -F'|' 'NF!=2 || $2!=0 {bad=1} END {exit (bad || NR==0)}' "$work/cutover-checks.txt"
printf 'PASS local · revisão de produção bloqueada até aprovação e validações externas\n'
