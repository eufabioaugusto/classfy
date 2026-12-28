#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
export DOCKER_HOST="unix://$HOME/.colima/classfy/docker.sock"
workdir=staging/local
mkdir -p "$workdir"
if [[ ! -f "$workdir/mock.mp4" ]]; then
  ffmpeg -loglevel error -f lavfi -i testsrc2=size=320x180:rate=12 -t 4 -an -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$workdir/mock.mp4"
fi
if [[ ! -f "$workdir/supabase/config.toml" ]]; then
  supabase init --workdir "$workdir"
  python3 - <<'PY'
from pathlib import Path
config = Path("staging/local/supabase/config.toml")
text = config.read_text().replace('project_id = "local"', 'project_id = "classfy-staging"')
text = text.replace("5432", "5532").replace("127.0.0.1:3000", "127.0.0.1:3218")
for section in ["db.seed", "analytics", "edge_runtime"]:
    text = text.replace(f"[{section}]\nenabled = true", f"[{section}]\nenabled = false")
config.write_text(text)
PY
fi
grep -qx 'project_id = "classfy-staging"' "$workdir/supabase/config.toml"
mkdir -p "$workdir/supabase/migrations"
for migration in supabase/migrations/*.sql; do
  # Ignore imported data, duplicate schemas and prospecting (missing base table).
  case "${migration##*/}" in
    20260407200000_import_data.sql|20260407200001_import_views.sql|\
    20260424000001_*|20260424000002_*|20260425000001_*|20261004120000_manual_prospecting_workspace.sql) continue ;;
  esac
  if [[ ! -f "$workdir/supabase/migrations/${migration##*/}" ]]; then
    cp "$migration" "$workdir/supabase/migrations/"
  fi
done
if ! supabase status --workdir "$workdir" >/dev/null 2>&1; then
  supabase start --workdir "$workdir" -x edge-runtime,logflare,vector,supavisor,studio,postgres-meta,imgproxy > "$workdir/start.log" 2>&1
fi
supabase migration up --local --workdir "$workdir" > "$workdir/migration.log" 2>&1
supabase status --workdir "$workdir" -o json | python3 -c '
import json, sys
from pathlib import Path
status = json.load(sys.stdin)
url = status["API_URL"]
if url != "http://127.0.0.1:55321":
    raise SystemExit("Endpoint local inesperado")
key = status.get("PUBLISHABLE_KEY") or status["ANON_KEY"]
Path("staging/.env.local").write_text(f"VITE_SUPABASE_PROJECT_ID=classfy-staging\nVITE_SUPABASE_URL={url}\nVITE_SUPABASE_PUBLISHABLE_KEY={key}\n")
'
