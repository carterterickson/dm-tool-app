#!/usr/bin/env bash
# Runs every migration on a throwaway local Postgres, then the SQL security tests.
# Needs Postgres 14+ binaries (preinstalled on GitHub runners and most sandboxes).
# Usage: scripts/db-test.sh   (exits non-zero if any check fails)
set -euo pipefail
cd "$(dirname "$0")/.."
BIN="$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
DIR="$(mktemp -d)"; PORT="${DB_TEST_PORT:-54339}"
RUN=(); [ "$(id -u)" = 0 ] && { chown postgres "$DIR"; RUN=(runuser -u postgres --); }
"${RUN[@]}" "$BIN/initdb" -D "$DIR/data" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -l "$DIR/pg.log" -w -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" start >/dev/null
trap '"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null; rm -rf "$DIR"' EXIT
P=(psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -At)
"${P[@]}" -f supabase/local/bootstrap.sql
for f in supabase/migrations/*.sql; do "${P[@]}" -f "$f" >/dev/null || { echo "migration failed: $f"; exit 1; }; done
echo "migrations: ok"
fail=0
for t in supabase/tests/*.sql; do
  # The compendium test needs the SRD seed (network); skip it locally.
  [[ "$t" == *compendium.sql ]] && continue
  out="$("${P[@]}" -F ' | ' -f "$t")"
  bad="$(grep -c '| f$' <<<"$out" || true)"; total="$(grep -cE '\| (t|f)$' <<<"$out" || true)"
  echo "$t: $((total - bad))/$total passed"
  [ "$bad" = 0 ] && [ "$total" -gt 0 ] || { grep '| f$' <<<"$out"; fail=1; }
done
exit $fail
