#!/bin/bash
# run-comparison.sh — paired reactive-vs-predictive(-vs-off) experiment for the paper.
#
# For each SEED x MODE it runs the dual-path testbed with an identical (seeded) tractor
# trajectory and a WiFi outage aligned to that trajectory's out-of-range window, then
# collects the gateway/client logs into results/seed<SEED>_<MODE>/ and aggregates them.
#
# Usage:
#   SEEDS="42 7 13" ./run-comparison.sh
# Env:
#   SEEDS         space-separated mobility seeds (default "42")
#   MODES         steer modes to compare        (default "predictive reactive off")
#   WIFI_OUTAGES  outage window(s), s after first WiFi packet (default "98:135" = seq33..45 @ seed42)
#   SIM_TIME      seconds per run               (default 180)
set -u
SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; cd "$SIM_DIR"

SEEDS="${SEEDS:-42}"
MODES="${MODES:-predictive threshold reactive off}"
# Note: `-` (not `:-`) so an explicit empty value is respected, e.g. Mode A (smart multipath)
# throughput comparison runs with NO WiFi outage / NO 4G warmup:
#   WIFI_OUTAGES= CELL_WARMUP= MODES="multipath reactive" ./run-comparison.sh
export WIFI_OUTAGES="${WIFI_OUTAGES-98:135}"
export CELL_WARMUP="${CELL_WARMUP-4}"       # cellular activation cost (s) modeled on the 4G sim
export MAX_SPEED="${MAX_SPEED:-4}"         # realistic tractor speed (m/s) -> gives prediction lead
export BULK="${BULK-}"                       # BULK=1 -> saturating transfer => aggregate THROUGHPUT
export SIM_TIME="${SIM_TIME:-180}"
RESULTS="$SIM_DIR/results"; mkdir -p "$RESULTS"

echo "=== comparison ==="
echo "  seeds   : $SEEDS"
echo "  modes   : $MODES"
echo "  outage  : ${WIFI_OUTAGES:-none}    4G warmup: ${CELL_WARMUP:-none}s    bulk: ${BULK:-off}"
echo "  sim_time: ${SIM_TIME}s"
echo ""
# Throughput (Mode A) comparison example — multipath aggregation vs single-path WiFi:
#   BULK=1 WIFI_OUTAGES= CELL_WARMUP= MODES="multipath off" SEEDS="42 7 13" ./run-comparison.sh
# ('off' never activates 4G -> single-path WiFi baseline; 'multipath' aggregates WiFi+4G.)

for seed in $SEEDS; do
  for mode in $MODES; do
    tag="seed${seed}_${mode}"
    echo "------ $tag ------"
    SKIP_BUILD=true SEED="$seed" STEER_MODE="$mode" ENABLE_4G=true BULK="$BULK" \
      WIFI_OUTAGES="$WIFI_OUTAGES" CELL_WARMUP="$CELL_WARMUP" MAX_SPEED="$MAX_SPEED" \
      SIM_TIME="$SIM_TIME" MAX_RUNS="${MAX_RUNS:-4}" \
      ./test-agriculture-dualpath.sh > "$RESULTS/$tag.runlog" 2>&1
    mkdir -p "$RESULTS/$tag"
    cp -f logs/server/picoquic-server.log "$RESULTS/$tag/server.log" 2>/dev/null || true
    cp -f logs/client/picoquic-client.log "$RESULTS/$tag/client.log" 2>/dev/null || true
    # quick line so progress is visible
    grep -E "records lost|path split" "$RESULTS/$tag.runlog" | sed 's/^/   /' || true
  done
done

echo ""
echo "=== Aggregating ==="
python3 "$SIM_DIR/analyze_runs.py" "$RESULTS"
