#!/usr/bin/env bash
# Clúster Postgres local per a desenvolupament i tests, a .pgdev/ (port 54331).
# Cal tenir initdb i pg_ctl (paquet postgresql). No toca cap altra base de dades.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=54331
DIR=.pgdev
BIN=""
for cand in "/c/Program Files/PostgreSQL"/*/bin /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin /usr/local/pgsql/bin; do
  if [ -x "$cand/pg_ctl" ] || [ -x "$cand/pg_ctl.exe" ]; then BIN="$cand"; fi
done
PGCTL="${BIN:+$BIN/}pg_ctl"; INITDB="${BIN:+$BIN/}initdb"; PSQL="${BIN:+$BIN/}psql"

crea_bd() {
  "$PSQL" -h 127.0.0.1 -p $PORT -U bitacola -d postgres -tc "SELECT 1 FROM pg_database WHERE datname='$1'" | grep -q 1 \
    || "$PSQL" -h 127.0.0.1 -p $PORT -U bitacola -d postgres -c "CREATE DATABASE $1" >/dev/null
}

case "${1:-}" in
  engega)
    if [ ! -d "$DIR/data" ]; then
      mkdir -p "$DIR"
      "$INITDB" -D "$DIR/data" -U bitacola --auth=trust -E UTF8 --locale=C >/dev/null
    fi
    if ! "$PGCTL" -D "$DIR/data" status >/dev/null 2>&1; then
      # Sense heretar la sortida: a Windows el servidor es quedaria amb la canonada oberta.
      "$PGCTL" -D "$DIR/data" -o "-p $PORT -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null 2>&1 </dev/null
    fi
    crea_bd bitacola_dev
    crea_bd bitacola_test
    echo "Postgres local a postgresql://bitacola@127.0.0.1:$PORT/bitacola_dev (i bitacola_test)"
    ;;
  atura)
    "$PGCTL" -D "$DIR/data" -w stop >/dev/null && echo "aturat"
    ;;
  *) echo "ús: scripts/pgdev.sh engega|atura"; exit 1;;
esac
