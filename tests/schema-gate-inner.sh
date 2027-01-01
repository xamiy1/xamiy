#!/usr/bin/env bash
# Runs INSIDE the ephemeral postgres:16 container (see schema-gate.sh --docker):
# boots a throwaway cluster on a private socket, then runs the gate against it.
set -euo pipefail
cd /repo

export PGUSER=postgres PGHOST=/tmp PGPORT=54333 HOME=/tmp
initdb -D /tmp/pgdata -A trust >/dev/null
pg_ctl -D /tmp/pgdata -l /tmp/pg.log -w \
  -o "-k /tmp -p 54333 -c listen_addresses=''" start >/dev/null
trap 'pg_ctl -D /tmp/pgdata -m immediate stop >/dev/null 2>&1 || true' EXIT

bash tests/schema-gate.sh
