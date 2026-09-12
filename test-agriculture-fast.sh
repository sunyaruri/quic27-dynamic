#!/bin/bash
#
# Fast Agricultural QUIC Test - Uses agriculture-handover scenario
# This scenario has both WiFi and 4G links in ONE simulator with proper routing
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

SIM_TIME=${SIM_TIME:-60}
SPEED=${SPEED:-5}
SKIP_BUILD=${SKIP_BUILD:-false}

SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Agricultural QUIC Handover Test (Fast)${NC}"
echo -e "${CYAN}==============================================${NC}"
echo ""
echo "Using: agriculture-handover scenario (dual-link single simulator)"
echo "Simulation time: ${SIM_TIME}s"
echo ""

# Export required variables
export CLIENT="agri-sensor"
export SERVER="agri-gateway"

# Use agriculture-handover scenario in sim - it has BOTH WiFi and 4G links
export SCENARIO0="agriculture-handover \
  --bandwidth=50Mbps \
  --delay=2ms \
  --cellular-bw=10Mbps \
  --cellular-delay=50ms \
  --signal-based=true \
  --rssi-threshold=-85 \
  --speed=$SPEED \
  --sim-time=$SIM_TIME \
  --path-loss=3.5 \
  --output=/logs/lstm_training_data.csv"

# Dummy scenario for sim-1 (not used but required)
export SCENARIO1="simple-p2p --bandwidth=1Mbps --delay=100ms --queue=10"

# Cleanup
echo "[1/5] Cleanup..."
docker compose -p quic27 down --remove-orphans 2>/dev/null || true
mkdir -p "$SIM_DIR/logs"/{client,server,sim,sim-1,agri-sensor,agri-gateway}

# Build images if needed
if [ "$SKIP_BUILD" != "true" ]; then
    echo ""
    echo "[2/5] Building images (if needed)..."
    docker compose build sim client server 2>&1 | tail -5
else
    echo "[2/5] Skipping build"
fi

# Start sim (with agriculture-handover)
echo ""
echo "[3/5] Starting agriculture-handover simulator..."
docker compose -p quic27 up -d sim
echo "  Waiting 15s for simulator to initialize..."
sleep 15

# Check if sim is running
if ! docker ps | grep -q "quic27-sim"; then
    echo -e "${RED}ERROR: Simulator failed to start!${NC}"
    docker logs quic27-sim 2>&1 | tail -20
    exit 1
fi
echo -e "  ${GREEN}Simulator running${NC}"

# Start server
echo ""
echo "[4/5] Starting agri-gateway..."
docker compose -p quic27 up -d server
echo "  Waiting 5s..."
sleep 5

# Start client
echo ""
echo "[5/5] Starting agri-sensor..."
docker compose -p quic27 up -d client
echo "  Client started"

# Run simulation
echo ""
echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Running Simulation (${SIM_TIME}s)${NC}"
echo -e "${CYAN}==============================================${NC}"
echo ""

# Show live logs from client
timeout $((SIM_TIME + 10)) docker logs -f quic27-client 2>&1 | grep -E "Distance|WiFi|4G|HANDOVER|Connected|Soil" | head -30 &
LOG_PID=$!

# Wait for simulation time
sleep $SIM_TIME

# Stop containers
echo ""
echo "Stopping simulation..."
docker compose -p quic27 stop 2>/dev/null || true
kill $LOG_PID 2>/dev/null || true
wait $LOG_PID 2>/dev/null || true

# Results
echo ""
echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Results Summary${NC}"
echo -e "${CYAN}==============================================${NC}"

echo ""
echo "Gateway Statistics:"
docker logs quic27-server 2>/dev/null | grep -E "Total messages|Via WiFi|Via 4G|Failover" | tail -5 || echo "  (no statistics yet)"

echo ""
echo "Connection Type Distribution:"
WIFI_COUNT=$(docker logs quic27-server 2>/dev/null | grep -c '\[wifi\]' || echo 0)
FOG_COUNT=$(docker logs quic27-server 2>/dev/null | grep -c '\[4g\]' || echo 0)
echo "  WiFi messages: $WIFI_COUNT"
echo "  4G messages: $FOG_COUNT"

echo ""
echo "Handover Events:"
docker logs quic27-client 2>/dev/null | grep -i "handover" | tail -3 || echo "  (no handover events)"

echo ""
echo "Simulator Handover Events:"
docker logs quic27-sim 2>/dev/null | grep -i "handover" | tail -3 || echo "  (no simulator handover)"

# Training data
echo ""
echo "Training Data:"
if [ -f "$SIM_DIR/logs/sim/lstm_training_data.csv" ]; then
    LINES=$(wc -l < "$SIM_DIR/logs/sim/lstm_training_data.csv")
    echo "  LSTM training data: $LINES lines"
else
    echo "  (no training data file)"
fi

# Cleanup
docker compose -p quic27 down --remove-orphans 2>/dev/null || true

echo ""
echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Test Complete${NC}"
echo -e "${CYAN}==============================================${NC}"
echo ""
echo "View detailed logs:"
echo "  docker logs quic27-server    # Gateway logs"
echo "  docker logs quic27-client    # Sensor logs"
echo "  docker logs quic27-sim       # Simulator logs"
echo ""
echo "Run again with different parameters:"
echo "  SIM_TIME=120 SPEED=10 ./test-agriculture-fast.sh"
echo ""
