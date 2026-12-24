#!/usr/bin/env bash
# Throwaway-Postgres privacy proof. Never touches the real database. Needs a local postgres 14+ (initdb) and psql.
# Usage: tests/privacy/run.sh            (base schema + today's live rules)
#        tests/privacy/run.sh pending    (also applies Ben's two waiting SQL files, if found)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$here/../.."
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$BIN" ] || ! command -v psql >/dev/null; then echo "SKIP: no local postgres"; exit 0; fi
dir="$(mktemp -d)"; port=54398
if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$dir"; as() { su postgres -c "$*"; }; else as() { bash -c "$*"; }; fi
trap 'as "$BIN/pg_ctl -D $dir/data stop -m immediate >/dev/null 2>&1" || true; rm -rf "$dir"' EXIT
as "$BIN/initdb -D $dir/data -A trust >/dev/null"
as "$BIN/pg_ctl -D $dir/data -o '-p $port -k $dir' -l $dir/log -w start >/dev/null"
P=(psql -h "$dir" -p $port -U postgres -v ON_ERROR_STOP=1 -q -X)
"${P[@]}" -c "create database t" ; P+=(-d t)
M="$repo/supabase/migrations"
for f in "$here/00_base.sql" "$M/20261128190000_delete_items_private_sessions.sql" "$M/20261128050000_comments.sql" "$M/20261128190000_block_mute.sql" \
         "$M/20261129020000_friend_linked_apps.sql" "$M/20261129030000_captions.sql" \
         "$M/20261129040000_tapcap_numbers.sql" "$here/25_live_overrides.sql" "$here/20_policies.sql"; do
  [ -f "$f" ] || { echo "missing $f"; exit 1; }
  "${P[@]}" -f "$f" 2>&1 | grep -v "^NOTICE\|^psql:.*NOTICE" || true
done
[ -n "${MUTATE_SQL:-}" ] && "${P[@]}" -c "$MUTATE_SQL"  # self-test hook: break a rule on purpose and the checks must fail
"${P[@]}" -f "$here/30_scenarios.sql" 2>&1 | { grep -v "^NOTICE" || true; }
if [ "${1:-}" = pending ]; then
  src="${PENDING_DIR:-/mnt/project-files/pending-sql}"
  if [ -f "$src/run_this_once.sql" ] && [ -f "$src/run_second.sql" ]; then
    fns="$dir/pending_fns.sql"
    { sed -n '/^create or replace function public.tapcap_items/,/^grant execute on function public.tapcap_items/p' "$src/run_this_once.sql"
      sed -n '/^create or replace function private.can_view_item_as/,/^revoke all on function private.can_view_item_as/p' "$src/run_second.sql"
      sed -n '/^create or replace function private.notify_comment/,/^end \$\$;/p' "$src/run_second.sql"; } > "$fns"
    "${P[@]}" -v pending_fns="$fns" -f "$here/40_pending.sql" 2>&1 | { grep -v "^NOTICE" || true; }
  else echo "SKIP pending checks: $src has no run_this_once.sql / run_second.sql"; fi
fi
"${P[@]}" -f "$here/50_verdict.sql" 2>&1 | { grep -v "^NOTICE" || true; }
exit "${PIPESTATUS[0]}"
