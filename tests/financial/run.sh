#!/usr/bin/env bash
set -euo pipefail

# Refuse remote Docker contexts before creating any resources.
endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
if [[ "$endpoint" != unix://* || "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" != unix://* ]]; then
  echo "Financial fixtures require a local Docker socket." >&2
  exit 1
fi
root=$PWD
work=$(mktemp -d "${TMPDIR:-/tmp}/ledgra-financial.XXXXXXXX")
project="ledgra-financial-$(node -p 'crypto.randomUUID().slice(0, 18)')"
cd "$work"
mkdir supabase
cp -R "$root/supabase/migrations" supabase/
cp "$root/tests/financial/grants.sql" supabase/migrations/20261230000001_fixture_grants.sql
cat > supabase/config.toml <<CONFIG
project_id = "$project"
[api]
port = 55321
[db]
port = 55322
shadow_port = 55320
major_version = 17
[db.seed]
enabled = false
[auth.email]
enable_confirmations = false
CONFIG

stop_project() {
  supabase stop --project-id "$project" --no-backup >&2
}

trap 'exit 130' INT
trap 'exit 143' TERM
cleanup() {
  stop_project || exit 1
  cd "$root"
  rm -rf "$work"
}
trap cleanup EXIT
echo "Disposable project: $project"
for cycle in 1 2; do
  echo "Financial fixture cycle $cycle"
  supabase start -x studio,edge-runtime,logflare,vector,realtime,imgproxy,storage-api,mailpit,postgres-meta >/dev/null
  node "$root/tests/financial/creation-gate.mjs" | docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1
  # Explicit release is separate from the closed migration.
  docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1 --single-transaction \
    -c "set local ledgra.verified_departures = '[]'" -f - < "$root/supabase/operations/release-household-creation.sql"
  supabase status -o json | TZ=UTC node "$root/tests/financial/fixtures.mjs" "$project" > "result-$cycle"
  cat "result-$cycle"
  if [ "$cycle" = 1 ]; then stop_project; fi
done
cmp result-1 result-2
echo "Both clean runs matched."
