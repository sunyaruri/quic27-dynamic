#!/bin/bash
# Shared helpers for the diag/ tests. Sourced by every test; not meant to be run directly.
set -u
DIAG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIAG_DIR/.." && pwd)"
OUT="$DIAG_DIR/out"
PY="${PY:-$(command -v python3 || command -v python)}"
mkdir -p "$OUT"
cd "$ROOT"

C_BAD='\033[1;31m'; C_OK='\033[1;32m'; C_HEAD='\033[1;36m'; C_DIM='\033[0;90m'; C_NC='\033[0m'

header() { echo -e "\n${C_HEAD}=== $* ===${C_NC}"; }
note()   { echo -e "${C_DIM}$*${C_NC}"; }

# verdict <status> <text>: status 0 = the reported problem is confirmed.
verdict() {
    if [ "$1" -eq 0 ]; then echo -e "${C_BAD}HASIL: MASALAH TERBUKTI${C_NC} — $2"
    else echo -e "${C_OK}HASIL: TIDAK TERBUKTI${C_NC} — $2"; fi
}

# run_case NAME [VAR=value ...]
# One testbed run with the run-comparison.sh defaults (seed 42, outage 98:135, CELL_WARMUP=4,
# MAX_SPEED=4, 180 s), overridden by the VAR=value arguments. Logs are kept in $OUT/NAME and
# reused by later tests; FRESH=1 forces a new run. Stops the dev simulation.
run_case() {
    local name=$1; shift
    local dir="$OUT/$name"
    if [ -s "$dir/client.log" ] && [ "${FRESH:-0}" != 1 ]; then
        note "[$name] pakai hasil tersimpan di $dir (FRESH=1 untuk menjalankan ulang)"
        return 0
    fi
    mkdir -p "$dir"
    note "[$name] menjalankan simulasi ±4 menit: $* (simulasi dev ikut dimatikan)"
    env SKIP_BUILD=true SEED=42 ENABLE_4G=true MAX_SPEED=4 SIM_TIME=180 WIFI_OUTAGES=98:135 \
        CELL_WARMUP=4 BULK= MAX_RUNS=4 "$@" ./test-agriculture-dualpath.sh > "$dir/runner.log" 2>&1
    cp -f logs/client/picoquic-client.log "$dir/client.log" 2>/dev/null
    cp -f logs/server/picoquic-server.log "$dir/server.log" 2>/dev/null
    echo "$*" > "$dir/env.txt"
}

# Log helpers; docker logs from a tty end lines with \r, so strip it first.
clean()       { tr -d '\r' < "$1"; }
sent_count()  { local m; m=$(clean "$1/client.log" | grep -oE 'DATA seq=[0-9]+' | grep -oE '[0-9]+$' | sort -n | tail -1); echo $(( ${m:--1} + 1 )); }
recv_seqs()   { clean "$1/server.log" | grep -oE '"seq":[0-9]+' | grep -oE '[0-9]+$' | sort -un; }
recv_count()  { recv_seqs "$1" | wc -l; }
recv_max()    { local m; m=$(recv_seqs "$1" | tail -1); echo "${m:--}"; }
closed_line() { clean "$1/server.log" | grep -o 'connection closed.*' | head -1; }
g4_bytes()    { clean "$1/client.log" | grep -oE '4g\(1\)=[0-9]+' | grep -oE '[0-9]+$'; }

# Dev simulation used by the web panel (same as Perintah.md): no outage, predictive, 8 hours.
dev_stack_up() {
    SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100" \
    SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100" \
    ENABLE_4G=true STEER_MODE=predictive SIM_TIME=28800 \
        bash -c 'docker compose -p quic27 up -d sim sim-1 && sleep 15 && docker compose -p quic27 up -d server client' >/dev/null 2>&1
}
