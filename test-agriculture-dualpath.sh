#!/bin/bash
#
# Single-script runner for the dual-path agricultural testbed.
# Now runs the PICOQUIC MP-QUIC endpoints (agri_sensor / agri_gateway with the LSTM-in-C
# predictor). The Go endpoints have been removed; docker-compose.yml builds the picoquic image.
#
# Usage:  ./test-agriculture-dualpath.sh
#         SKIP_BUILD=true SIM_TIME=120 ./test-agriculture-dualpath.sh
#
set -e
CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

SIM_TIME=${SIM_TIME:-300}
WIFI_BW=${WIFI_BW:-50Mbps}
CELLULAR_BW=${CELLULAR_BW:-10Mbps}
RSSI_THRESHOLD=${RSSI_THRESHOLD:--85}
SKIP_BUILD=${SKIP_BUILD:-false}
PROJ="quic27"

SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS_DIR="$SIM_DIR/logs"
cd "$SIM_DIR"

echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Dual-Path Agri Testbed — PICOQUIC + LSTM${NC}"
echo -e "${CYAN}==============================================${NC}"
echo "  Sim time:       ${SIM_TIME}s"
echo "  WiFi / 4G:      $WIFI_BW / $CELLULAR_BW"
echo "  RSSI threshold: ${RSSI_THRESHOLD} dBm"
echo "  Model:          ./model/model.onnx (mounted at /model)"
echo "  Steer mode:     ${STEER_MODE:-predictive}   (predictive | reactive | off)"
echo ""

# ns-3 scenario env consumed by the base compose (sim / sim-1).
# WIFI_OUTAGES (e.g. "99:135") => use the wifi-outage scenario on the WiFi sim, dropping all
# WiFi packets during those windows (seconds after the first WiFi packet) to model the tractor
# leaving WiFi range. Unset => plain simple-p2p (WiFi never fails, timing-only comparison).
# WIFI_DEGRADE (e.g. "110:238:0.9") => gradual loss ramp on the WiFi sim (loss 0->0.9->0 across
# the window), modeling the tractor's signal degrading out of range. Combine with WIFI_OUTAGES.
# WIFI_RANDDEG (e.g. "0.6") => random bursty degradation on WiFi (Gilbert-Elliott good/bad),
# BAD-state loss probability, NOT tied to mobility — models unpredictable interference/fading.
# WIFI_BUSY (e.g. "40:75:3Mbps") => sudden WiFi congestion: throttle WiFi DataRate during the
# window (abs sim-time) so the road is busy -> the scheduler reroutes priority to the empty path.
if [ -n "$WIFI_OUTAGES" ] || [ -n "$WIFI_DEGRADE" ] || [ -n "$WIFI_RANDDEG" ] || [ -n "$WIFI_BUSY" ]; then
    S0="wifi-outage --bandwidth=$WIFI_BW --delay=2ms --queue=100"
    [ -n "$WIFI_OUTAGES" ] && S0="$S0 --rel-outages=$WIFI_OUTAGES" && echo "  WiFi outage:    $WIFI_OUTAGES (rel to first packet)"
    [ -n "$WIFI_DEGRADE" ] && S0="$S0 --degrade=$WIFI_DEGRADE" && echo "  WiFi degrade:   $WIFI_DEGRADE (start:end:maxloss)"
    [ -n "$WIFI_RANDDEG" ] && S0="$S0 --rand-degrade=$WIFI_RANDDEG" && echo "  WiFi rand-deg:  $WIFI_RANDDEG (random bursty loss)"
    [ -n "$WIFI_BUSY" ]    && S0="$S0 --busy=$WIFI_BUSY" && echo "  WiFi busy:      $WIFI_BUSY (congestion throttle, abs sim-time)"
    export SCENARIO0="$S0"
else
    export SCENARIO0="simple-p2p --bandwidth=$WIFI_BW --delay=2ms --queue=100"
fi
# CELL_WARMUP (e.g. "4") models the cellular activation cost (RRC attach/bearer setup, ~1-3s
# real LTE/5G): the 4G sim drops packets for the first CELL_WARMUP seconds after the on-demand
# probe. A mode that probes late (reactive/threshold) eats this stall; predictive probes early.
if [ -n "$CELL_WARMUP" ] || [ -n "$CELL_RANDDEG" ]; then
    S1="wifi-outage --bandwidth=$CELLULAR_BW --delay=50ms --queue=100"
    [ -n "$CELL_WARMUP" ] && S1="$S1 --rel-outages=0:$CELL_WARMUP" && echo "  4G warmup:      ${CELL_WARMUP}s (cellular activation cost)"
    [ -n "$CELL_RANDDEG" ] && S1="$S1 --rand-degrade=$CELL_RANDDEG" && echo "  4G rand-deg:    $CELL_RANDDEG (random bursty loss)"
    export SCENARIO1="$S1"
else
    export SCENARIO1="simple-p2p --bandwidth=$CELLULAR_BW --delay=50ms --queue=100"
fi
export SIM_TIME RSSI_THRESHOLD ENABLE_4G STEER_MODE SEED MAX_SPEED BULK

[ -f model/model.onnx ] || echo -e "${YELLOW}WARNING: model/model.onnx missing — sensor runs without prediction.${NC}"

echo "[1/5] Log dirs..."; mkdir -p "$LOGS_DIR"/{client,server,sim,sim-1}

if [ "$SKIP_BUILD" != "true" ]; then
    echo "[2/5] Building images (picoquic image builds picotls+picoquic+onnxruntime; first run ~minutes)..."
    docker compose build sim sim-1 server client 2>&1 | tail -6
else
    echo "[2/5] Skipping build"
fi

# Dual-path bring-up is racy (sim-1 + 4G routing must settle before the client probes 4G).
# Auto-retry the run until the gateway actually receives records (your "run a few times" workflow).
MAX_RUNS=${MAX_RUNS:-5}
MIN_RECORDS=${MIN_RECORDS:-5}
SIM_WAIT=${SIM_WAIT:-15}       # let sim/sim-1 + routing settle before starting endpoints
HEALTH_WAIT=${HEALTH_WAIT:-20} # fail-fast: if gateway hasn't received by now, it's the race -> retry
PRED=0; RECS=0; HEALTHY=0

for attempt in $(seq 1 "$MAX_RUNS"); do
    echo -e "${CYAN}===== Attempt $attempt/$MAX_RUNS =====${NC}"
    echo "[3/5] Cleanup..."; docker compose -p $PROJ down --remove-orphans 2>/dev/null || true; sleep 2
    echo "[4/5] Starting ns-3 sims (WiFi=sim, 4G=sim-1)... waiting ${SIM_WAIT}s to settle"
    docker compose -p $PROJ up -d sim sim-1; sleep "$SIM_WAIT"
    echo "       Starting picoquic server + client..."
    docker compose -p $PROJ up -d server client; sleep 5

    # ---- fail-fast PRE-FLIGHT: are BOTH paths working before we commit to the full run? ----
    echo "       pre-flight (${HEALTH_WAIT}s): WiFi receiving AND 4G carrying?"
    sleep "$HEALTH_WAIT"
    # WiFi: is the gateway receiving records at all?
    EARLY=$(docker logs server 2>&1 | grep -c "stream 0" || true); EARLY=${EARLY:-0}
    if [ "$EARLY" -lt 1 ]; then
        echo -e "${YELLOW}  -> WiFi: gateway received 0 (dual-path race) — restarting immediately...${NC}"
        continue
    fi
    # 4G: for the multipath modes, the 4G path must already be carrying data (else it's the race
    # and the whole run would be single-path — restart now instead of wasting ${SIM_TIME}s).
    NEED_4G_PRE=false
    case "$STEER_MODE" in multipath|priority|lstmsched) [ "$ENABLE_4G" = "true" ] && NEED_4G_PRE=true;; esac
    if [ "$NEED_4G_PRE" = "true" ]; then
        G4E=$(docker logs client 2>&1 | grep -oE "4g\(1\)=[0-9]+" | tail -1 | sed 's/.*=//'); G4E=${G4E:-0}
        if [ "$G4E" -lt 100000 ]; then
            echo -e "${YELLOW}  -> WiFi OK but 4G not carrying yet (4g=${G4E}B, validation race) — restarting...${NC}"
            continue
        fi
        echo -e "${GREEN}  -> pre-flight OK: WiFi receiving ($EARLY) AND 4G carrying (${G4E}B)${NC}"
    else
        echo -e "${GREEN}  -> pre-flight OK: WiFi receiving ($EARLY)${NC}"
    fi
    HEALTHY=1

    echo -e "${CYAN}[5/5] Running ${SIM_TIME}s — CLIENT predictions + GATEWAY receipts...${NC}"; echo ""
    ( docker logs -f --tail 100 client 2>&1 | grep --line-buffered -E "REROUTE|CARRYING|4G IDLE|path-bytes|<- RESP|LSTM-sched|RE-WEIGHT|PRIORITY|STEER|probed 4G" | sed -u "s/^/$(printf '\033[0;36m')[CLIENT]$(printf '\033[0m')  /" ) &
    LOG_C=$!
    ( docker logs -f --tail 100 server 2>&1 | grep --line-buffered -E "RECV stream|-> RESP|THROUGHPUT|sink" | sed -u "s/^/$(printf '\033[0;32m')[GATEWAY]$(printf '\033[0m') /" ) &
    LOG_S=$!
    START=$(date +%s); END=$((START + SIM_TIME)); LAST=0
    while [ "$(date +%s)" -lt "$END" ]; do
        NOW=$(date +%s); REM=$((END - NOW))
        if [ $((NOW - LAST)) -ge 30 ]; then printf "${YELLOW}  --- %02d:%02d remaining ---${NC}\n" $((REM/60)) $((REM%60)); LAST=$NOW; fi
        sleep 1
    done
    kill $LOG_C $LOG_S 2>/dev/null || true; echo ""

    docker logs client > "$LOGS_DIR/client/picoquic-client.log" 2>&1 || true
    docker logs server > "$LOGS_DIR/server/picoquic-server.log" 2>&1 || true
    PRED=$(grep -c "PREDICT imminent" "$LOGS_DIR/client/picoquic-client.log" 2>/dev/null || true)
    RECS=$(grep -c "stream 0" "$LOGS_DIR/server/picoquic-server.log" 2>/dev/null || true)
    # 4G-aware check: for multipath/priority with ENABLE_4G, the 4G path must actually carry data
    # (the dual-path validation race intermittently leaves 4G dead -> treat as a failed attempt).
    FG4=$(grep -oE "4g\(1\)=[0-9]+" "$LOGS_DIR/client/picoquic-client.log" 2>/dev/null | grep -oE "[0-9]+" | sort -n | tail -1); FG4=${FG4:-0}
    NEED_4G=false
    case "$STEER_MODE" in multipath|priority|lstmsched) [ "$ENABLE_4G" = "true" ] && NEED_4G=true;; esac
    echo "  attempt $attempt: predictions=$PRED  records=$RECS  4G-bytes=$FG4"
    if [ "$RECS" -ge "$MIN_RECORDS" ] && { [ "$NEED_4G" = "false" ] || [ "$FG4" -gt 100000 ]; }; then
        echo -e "${GREEN}  -> connection OK${NC}"; break
    fi
    [ "$NEED_4G" = "true" ] && [ "$FG4" -le 100000 ] && echo -e "${YELLOW}  -> 4G path didn't carry data (race), retrying...${NC}"
    echo -e "${YELLOW}  -> too few records (race?), retrying...${NC}"
done

# ---- handover-continuity metrics from the gateway-received sequence numbers ----
GW="$LOGS_DIR/server/picoquic-server.log"
grep -oE '"seq":[0-9]+' "$GW" 2>/dev/null | grep -oE '[0-9]+' | sort -n > /tmp/seqs.$$
RECV=$(wc -l < /tmp/seqs.$$); MIN=$(head -1 /tmp/seqs.$$ 2>/dev/null); MAX=$(tail -1 /tmp/seqs.$$ 2>/dev/null)
if [ "$RECV" -gt 0 ]; then
    EXP=$((MAX - MIN + 1)); LOST=$((EXP - RECV))
    MAXGAP=$(awk 'NR==1{p=$1;m=0;next}{g=$1-p-1;if(g>m)m=g;p=$1}END{print m+0}' /tmp/seqs.$$)
else EXP=0; LOST=0; MAXGAP=0; fi
P4G=$(grep -c '"path":1' "$GW" 2>/dev/null || true); PWIFI=$(grep -c '"path":0' "$GW" 2>/dev/null || true)
rm -f /tmp/seqs.$$

echo -e "${GREEN}=== Summary (STEER_MODE=${STEER_MODE:-predictive}) ===${NC}"
echo "  Proactive predictions fired : $PRED"
echo "  Records received by gateway  : $RECS"
echo -e "${CYAN}  --- handover continuity ---${NC}"
echo "  records received / expected : $RECV / $EXP"
echo "  records lost (handover gap) : $LOST   (max consecutive gap: $MAXGAP)"
echo "  record path-label (intent)  : WiFi=$PWIFI  4G=$P4G   (sensor's label, not the byte split)"

# --- LSTM weight-shift + per-path byte split (path condition / scheduler decisions) ---
CLOG="$LOGS_DIR/client/picoquic-client.log"
# actual traffic split from the last path-bytes line
WB=$(grep "path-bytes" "$CLOG" 2>/dev/null | tail -1 | grep -oE "wifi\(0\)=[0-9]+" | sed 's/.*=//'); WB=${WB:-0}
GB=$(grep "path-bytes" "$CLOG" 2>/dev/null | tail -1 | grep -oE "4g\(1\)=[0-9]+"  | sed 's/.*=//'); GB=${GB:-0}
TOT=$((WB+GB)); PCT=0; [ "$TOT" -gt 0 ] && PCT=$((100*GB/TOT))
echo -e "${CYAN}  --- ACTUAL traffic split (bytes on each path) ---${NC}"
printf "    WiFi=%d MB   4G=%d MB   (4G share = %d%%)\n" $((WB/1000000)) $((GB/1000000)) "$PCT"
echo -e "${CYAN}  --- LSTM weight shift (P(handover) -> per-path weight) ---${NC}"
grep "LSTM-sched p=" "$CLOG" 2>/dev/null | awk '{print $3, $4, $5, $6}' | uniq -f0 | awk '!seen[$0]++' | sed 's/^/    /' | head -12
echo -e "${CYAN}  --- path split (final bytes per path) ---${NC}"
grep "path-bytes" "$CLOG" 2>/dev/null | tail -1 | sed 's/^\[sensor\] /    /'
echo -e "${CYAN}  --- request/response RTT (path condition) sample ---${NC}"
grep "<- RESP" "$CLOG" 2>/dev/null | sed -n '1p;6p;12p;18p;24p' | sed 's/^\[sensor\] /    /'
REROUTES=$(grep -c "REROUTE priority" "$CLOG" 2>/dev/null || true); REROUTES=${REROUTES:-0}
if [ "$REROUTES" -gt 0 ]; then
    echo -e "${CYAN}  --- REROUTE events (priority moved to the recommended path) ---${NC}"
    grep "REROUTE priority" "$CLOG" 2>/dev/null | sed 's/^\[sensor\] \*\*\* /    /'
fi
echo "  Logs: logs/client/picoquic-client.log , logs/server/picoquic-server.log"

echo "Tearing down..."; docker compose -p $PROJ down --remove-orphans 2>/dev/null || true
echo -e "${GREEN}Done.${NC}"
