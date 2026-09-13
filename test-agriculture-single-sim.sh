#!/bin/bash
#
# Agricultural test using SINGLE simulator with dual links
# Uses agriculture-handover scenario which has both WiFi and 4G links
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=============================================="
echo "Single Simulator Agricultural Test"
echo "=============================================="

export CLIENT="agri-sensor"
export SERVER="agri-gateway"

# Use agriculture-handover in ONE simulator - it has both WiFi and 4G links internally
export SCENARIO0="agriculture-handover \
  --bandwidth=50Mbps \
  --delay=2ms \
  --cellular-bw=10Mbps \
  --cellular-delay=50ms \
  --signal-based=true \
  --rssi-threshold=-85 \
  --speed=5 \
  --sim-time=120 \
  --path-loss=3.5"

# Dummy scenario for sim-1 (not used)
export SCENARIO1="simple-p2p --bandwidth=1Mbps --delay=100ms --queue=10"

# Cleanup
echo "[1/4] Cleanup..."
docker compose -p quic27 down 2>/dev/null || true
mkdir -p logs/{client,server,sim}

# Build if needed
if [ "$SKIP_BUILD" != "true" ]; then
    echo ""
    echo "[2/4] Building images..."
    docker compose build sim client server 2>&1 | tail -5
else
    echo "[2/4] Skipping build"
fi

# Start only sim (which has both links)
echo ""
echo "[3/4] Starting agriculture-handover simulator..."
docker compose -p quic27 up -d sim
echo "  Waiting 15s for ns-3 to initialize..."
sleep 15

# Check routing table
echo ""
echo "[sim] ns-3 routing table:"
docker compose -p quic27 exec -T sim cat /ns3/dynamic-global-routing.routes 2>/dev/null | head -30 || echo "(not available yet)"

# Start server and client
echo ""
echo "[4/4] Starting server and client..."
docker compose -p quic27 up -d server
echo "  Server started, waiting 3s..."
sleep 3

docker compose -p quic27 up -d client
echo "  Client started"

# Wait for simulation
echo ""
echo "=============================================="
echo "Running 120s simulation..."
echo "=============================================="
sleep 120

# Show results
echo ""
echo "=============================================="
echo "Results"
echo "=============================================="

echo ""
echo "Server logs (last 20 lines):"
docker logs quic27-server 2>&1 | tail -20

echo ""
echo "Client logs (handover events):"
docker logs quic27-client 2>&1 | grep -E "HANDOVER|wifi|4g|Connected" | tail -10 || echo "(no events)"

echo ""
echo "Simulator handover events:"
docker logs quic27-sim 2>&1 | grep -i "handover" | tail -5 || echo "(no events)"

# Cleanup
docker compose -p quic27 down 2>/dev/null || true

echo ""
echo "Test complete!"
