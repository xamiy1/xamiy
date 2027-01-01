#!/usr/bin/env bash
# XAMİY schema gate (audit obs 49): apply the canonical setup chain to a fresh
# PostgreSQL 16, re-apply it (idempotency), then run behavioral assertions.
#
#   bash tests/schema-gate.sh --docker   # CI: ephemeral postgres:16 container
#   bash tests/schema-gate.sh            # local: psql against $PGHOST/$PGPORT
#                                        # (PGUSER, PGDATABASE honored as-is)
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "${1:-}" = "--docker" ]; then
  exec docker run --rm --user postgres -e HOME=/tmp \
    -v "$PWD:/repo" -w /repo postgres:16 \
    bash tests/schema-gate-inner.sh
fi

FILES=(
  supabase/schema.sql
  supabase/support_tickets.sql
  supabase/profiles_autocreate.sql
  supabase/admin_console.sql

  supabase/storage_receipts.sql
)

run_psql() { psql -v ON_ERROR_STOP=1 "$@"; }

echo "== stubs (bare-Postgres Supabase environment) =="
run_psql -f tests/schema-gate-stubs.sql >/dev/null

for pass in 1 2; do
  echo "== apply pass $pass (chain order: schema -> support_tickets -> profiles_autocreate -> admin_console -> storage_receipts) =="
  for f in "${FILES[@]}"; do
    echo "-- $f"
    run_psql -f "$f" >/dev/null
  done
done

echo "== behavioral assertions =="
run_psql -f tests/schema-assertions.sql

echo "SCHEMA GATE PASSED"
