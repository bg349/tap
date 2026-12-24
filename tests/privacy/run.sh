#!/usr/bin/env bash
# Throwaway-Postgres privacy proof. Never touches the real database. Needs a local postgres (initdb) and psql.
#   tests/privacy/run.sh            today's live rules (before Ben's two SQL files)
#   tests/privacy/run.sh pending    also runs run_this_once.sql then run_second.sql, each TWICE, and checks they end in ALL DONE
# PENDING_DIR overrides where the two files are (default /mnt/project-files/pending-sql).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$here/../.."
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$BIN" ] || ! command -v psql >/dev/null; then echo "SKIP: no local postgres"; exit 0; fi
dir="$(mktemp -d)"; port=54398
if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$dir"; as() { su postgres -c "$*"; }; else as() { bash -c "$*"; }; fi
trap 'as "$BIN/pg_ctl -D $dir/data stop -m immediate >/dev/null 2>&1" || true' EXIT
as "$BIN/initdb -D $dir/data -A trust >/dev/null"
as "$BIN/pg_ctl -D $dir/data -o '-p $port -k $dir' -l $dir/log -w start >/dev/null"
P=(psql -h "$dir" -p $port -U postgres -q -X)
"${P[@]}" -c "create database t"; P+=(-d t)
q() { { "${P[@]}" -v ON_ERROR_STOP=1 "$@" 2>&1 || echo "PSQL-FAILED"; } | { grep -v "NOTICE\|WARNING:  wal_level\|^HINT:  Set wal_level" || true; }; }
M="$repo/supabase/migrations"
# Stand-ins for Supabase extras that do not matter to privacy.
"${P[@]}" -c "create schema cron; create function cron.schedule(a text,b text,c text) returns bigint language sql as 'select 1'; create function cron.unschedule(a text) returns boolean language sql as 'select true'; create schema net; create function net.http_post(url text, body jsonb default null, headers jsonb default null, params jsonb default null, timeout_milliseconds int default null) returns bigint language sql as 'select 1'" >/dev/null
"${P[@]}" -v ON_ERROR_STOP=1 -f "$here/00_base.sql" >/dev/null 2>&1
# The live database = the repo's migrations minus the ones whose work is still waiting in Ben's two files.
for f in "$M"/*.sql; do
  case "$f" in *tapcap_history*|*leaderboard_optout*|*_hevy*|*spotify_link*|*20261224*) continue;; esac
  "${P[@]}" -f "$f" >/dev/null 2>&1 || true
done
"${P[@]}" -v ON_ERROR_STOP=1 -f "$here/25_live_overrides.sql" >/dev/null 2>&1
"${P[@]}" -v ON_ERROR_STOP=1 -f "$here/20_policies.sql" >/dev/null 2>&1
if [ -n "${MUTATE_SQL:-}" ]; then "${P[@]}" -c "$MUTATE_SQL"; fi   # self-test hook: break a rule on purpose and the checks must fail
q -c "select set_config('t.phase', 'today', false)" -f "$here/30_scenarios.sql"
if [ "${1:-}" = pending ]; then
  src="${PENDING_DIR:-/mnt/project-files/pending-sql}"
  if [ -f "$src/run_this_once.sql" ] && [ -f "$src/run_second.sql" ]; then
    for f in run_this_once run_second run_this_once run_second; do
      out="$("${P[@]}" -v ON_ERROR_STOP=1 -f "$src/$f.sql" 2>&1 | grep -v NOTICE || true)"
      echo "$out" | grep -q "ALL DONE" && echo "ok: $f.sql ended in ALL DONE" || { echo "FAIL: $f.sql did not end in ALL DONE"; echo "$out" | tail -5; exit 4; }
    done
    q -c "select set_config('t.phase', 'after the two SQL files', false)" -f "$here/30_scenarios.sql"
    q -c "select set_config('t.phase', 'after the two SQL files', false)" -f "$here/40_pending.sql"
    q -c "select set_config('t.phase', 'after the two SQL files', false)" -f "$here/45_block_after.sql"
  else echo "SKIP pending checks: $src has no run_this_once.sql / run_second.sql"; fi
fi
q -f "$here/50_verdict.sql"
