#!/bin/bash
#
# Agricultural QUIC Handover Test Script
# Uses sim for WiFi and sim-1 for 4G (separate ISPs)
#

set -e

# Configuration
SIM_TIME=${SIM_TIME:-60}            # Simulation time in seconds (reduced from 300)
SPEED=${SPEED:-5}                   # Tractor speed in m/s
WIFI_BW=${WIFI_BW:-50Mbps}
CELLULAR_BW=${CELLULAR_BW:-10Mbps}
SKIP_BUILD=${SKIP_BUILD:-false}     # Set to true to skip Docker builds

# Directories
SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS_DIR="$SIM_DIR/logs"

echo "=============================================="
echo "Agricultural QUIC Handover Test"
echo "=============================================="
echo "Simulation time: ${SIM_TIME}s"
echo "Tractor speed: ${SPEED} m/s"
echo "WiFi: $WIFI_BW"
echo "4G: $CELLULAR_BW"
echo ""

# Create log directories
echo "[1/4] Creating log directories..."
mkdir -p "$LOGS_DIR"/{client,server,sim,sim-1,agri-sensor,agri-gateway}

# Set client/server before building
export CLIENT="agri-sensor"
export SERVER="agri-gateway"

# Check if images need building
if [ "$SKIP_BUILD" != "true" ]; then
    echo "[2/4] Checking/building Docker images..."
    
    need_build=false
    if ! docker images --format "{{.Repository}}:{{.Tag}}" | grep -q "quic-network-simulator:local"; then
        need_build=true
    fi
    if ! docker images --format "{{.Repository}}:{{.Tag}}" | grep -q "agri-sensor"; then
        need_build=true
    fi
    if ! docker images --format "{{.Repository}}:{{.Tag}}" | grep -q "agri-gateway"; then
        need_build=true
    fi
    
    if [ "$need_build" = "true" ]; then
        echo "  Building images using docker compose..."
        docker compose build 2>&1 | tail -5
    else
        echo "  Images already built (use SKIP_BUILD=true to skip this check)"
    fi
else
    echo "[2/4] Skipping build check (SKIP_BUILD=true)"
fi

echo ""
echo "[3/4] Configuring scenarios..."

# Use simple-p2p for both ISPs
SCENARIO0="simple-p2p --bandwidth=$WIFI_BW --delay=2ms --queue=100"
SCENARIO1="simple-p2p --bandwidth=$CELLULAR_BW --delay=50ms --queue=100"

export SCENARIO0
export SCENARIO1

echo "  SCENARIO0 (WiFi on sim):   $SCENARIO0"
echo "  SCENARIO1 (4G on sim-1):   $SCENARIO1"

# Quick cleanup (without service restart - much faster)
echo ""
echo "  Cleaning up old containers..."
docker compose -p quic27 down --remove-orphans 2>/dev/null || true

# Run the simulation
echo ""
echo "[4/4] Running simulation (approx $((SIM_TIME / 60)) min)..."
echo "      Press Ctrl+C to stop early"
echo ""

# Run with timeout instead of waiting for full simulation
cd "$SIM_DIR"
timeout $((SIM_TIME + 30)) docker compose -p quic27 up &
COMPOSE_PID=$!

# Wait for simulation time
sleep $SIM_TIME && docker compose -p quic27 stop 2>/dev/null || true
wait $COMPOSE_PID 2>/dev/null || true

echo ""
echo "=============================================="
echo "Results Summary"
echo "=============================================="

# Check gateway logs
echo ""
echo "Gateway Statistics:"
if docker logs server 2>/dev/null | grep -q "Total messages"; then
    docker logs server 2>/dev/null | grep -E "Total messages|Via WiFi|Via 4G|Failover" | tail -4
else
    echo "  No gateway data received"
fi

# Check sensor logs
echo ""
echo "Sensor Connection Log (last 5):"
docker logs client 2>/dev/null | grep -E '\[wifi\]|\[4g\]|FAILOVER|Connected' | tail -5 || echo "  (no connection events)"

echo ""
echo "=============================================="
echo "Test Complete"
echo "=============================================="
echo ""
echo "Tips:"
echo "  SKIP_BUILD=true SIM_TIME=30 ./test-agriculture.sh  # Fast 30s test"
echo "  docker logs server    # View gateway logs"
echo "  docker logs client    # View sensor logs"
echo ""
