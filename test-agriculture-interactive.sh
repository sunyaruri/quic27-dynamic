#!/bin/bash
#
# Interactive Agricultural QUIC Handover Test Script
# Based on test-agriculture.sh with interactive time configuration
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Default values (longer times for handover)
DEFAULT_SIM_TIME=300            # 5 minutes default
DEFAULT_SPEED=5                 # Tractor speed in m/s
DEFAULT_WIFI_BW="50Mbps"
DEFAULT_CELLULAR_BW="10Mbps"
SKIP_BUILD=${SKIP_BUILD:-false}

# Directories
SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS_DIR="$SIM_DIR/logs"

# Function to prompt for input with default
prompt() {
    local var_name=$1
    local prompt_text=$2
    local default_value=$3
    
    echo -en "${YELLOW}$prompt_text${NC} [$default_value]: "
    read input
    if [ -z "$input" ]; then
        eval "$var_name=$default_value"
    else
        eval "$var_name=$input"
    fi
}

clear
echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Agricultural QUIC Handover Test${NC}"
echo -e "${CYAN}  Interactive Configuration${NC}"
echo -e "${CYAN}==============================================${NC}"
echo ""
echo "This script configures the simulation time to ensure"
echo "handover events can occur. Longer simulation times"
echo "give the tractor time to move out of WiFi range."
echo ""

# Prompt for simulation time
echo -e "${BLUE}--- Simulation Time ---${NC}"
echo "Recommended: 300s (5 min) or more for handover"
echo "Minimum for handover: ~120s (2 min) at 5m/s"
echo ""
prompt SIM_TIME "Enter simulation time (seconds)" "$DEFAULT_SIM_TIME"

# Validate simulation time
if [ "$SIM_TIME" -lt 120 ]; then
    echo ""
    echo -e "${RED}WARNING: Simulation time is very short!${NC}"
    echo -e "${RED}Handover may not occur.${NC}"
    echo ""
fi

# Prompt for tractor speed
echo ""
echo -e "${BLUE}--- Tractor Speed ---${NC}"
prompt SPEED "Enter tractor speed (m/s)" "$DEFAULT_SPEED"

# Calculate handover time (approx 80-100s to leave WiFi range at 5m/s)
HANDOVER_TIME=$((400 / SPEED))
if [ "$SIM_TIME" -lt "$((HANDOVER_TIME + 30))" ]; then
    echo ""
    echo -e "${YELLOW}Note: Simulation time may be too short for handover.${NC}"
    echo -e "${YELLOW}At ${SPEED}m/s, handover occurs around ${HANDOVER_TIME}s.${NC}"
    echo ""
fi

# Prompt for bandwidth
echo ""
echo -e "${BLUE}--- Network Bandwidth ---${NC}"
prompt WIFI_BW "WiFi bandwidth" "$DEFAULT_WIFI_BW"
prompt CELLULAR_BW "4G bandwidth" "$DEFAULT_CELLULAR_BW"

# Summary
echo ""
echo -e "${CYAN}==============================================${NC}"
echo -e "${CYAN}  Configuration Summary${NC}"
echo -e "${CYAN}==============================================${NC}"
printf "  Simulation time:  %ds (%dm %ds)\n" $SIM_TIME $((SIM_TIME / 60)) $((SIM_TIME % 60))
printf "  Tractor speed:    %d m/s\n" $SPEED
printf "  WiFi:             %s\n" "$WIFI_BW"
printf "  4G:               %s\n" "$CELLULAR_BW"
printf "  Skip build:       %s\n" "$SKIP_BUILD"
echo ""
echo -en "${YELLOW}Start simulation? (Y/n): ${NC}"
read start_confirm
if [[ "$start_confirm" =~ ^[Nn]$ ]]; then
    echo "Aborted."
    exit 0
fi

echo ""
echo -e "${GREEN}Starting simulation...${NC}"

# Create log directories (same as test-agriculture.sh)
echo "[1/5] Creating log directories..."
mkdir -p "$LOGS_DIR"/{client,server,sim,sim-1,agri-sensor,agri-gateway}

# Set client/server before building
export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export CLIENT_LOGS="/logs/agri-sensor"
export SERVER_LOGS="/logs/agri-gateway"

# Build Docker images
echo "[2/5] Building Docker images..."
if [ "$SKIP_BUILD" != "true" ]; then
    echo "  Building sim (WiFi)..."
    docker compose build sim 2>&1 | tail -3
    
    echo "  Building sim-1 (4G)..."
    docker compose build sim-1 2>&1 | tail -3
    
    echo "  Building agri-sensor..."
    docker compose build client 2>&1 | tail -3
    
    echo "  Building agri-gateway..."
    docker compose build server 2>&1 | tail -3
else
    echo "  Skipping build (SKIP_BUILD=true)"
fi

# Configure scenarios (same as test-agriculture.sh)
echo ""
echo "[3/5] Configuring scenarios..."

# Use simple-p2p for both ISPs
SCENARIO0="simple-p2p --bandwidth=$WIFI_BW --delay=2ms --queue=100"
SCENARIO1="simple-p2p --bandwidth=$CELLULAR_BW --delay=50ms --queue=100"

export SCENARIO0
export SCENARIO1

echo "  SCENARIO0 (WiFi on sim):   $SCENARIO0"
echo "  SCENARIO1 (4G on sim-1):   $SCENARIO1"

# Cleanup
echo ""
echo "[4/5] Cleaning up old containers..."
docker compose -p quic27 down --remove-orphans 2>/dev/null || true

# Run the simulation
echo ""
echo "[5/5] Running simulation (approx $((SIM_TIME / 60)) min)..."
echo "      Press Ctrl+C to stop early"
echo ""

# Run with timeout
cd "$SIM_DIR"
timeout $((SIM_TIME + 30)) docker compose -p quic27 up &
COMPOSE_PID=$!

# Wait for simulation time then stop
sleep $SIM_TIME && docker compose -p quic27 stop 2>/dev/null || true
wait $COMPOSE_PID 2>/dev/null || true

# Results Summary (same as test-agriculture.sh)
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
echo "  SKIP_BUILD=true ./test-agriculture-interactive.sh  # Skip build check"
echo "  docker logs server    # View gateway logs"
echo "  docker logs client    # View sensor logs"
echo "  docker logs sim-1     # View 4G simulator logs"
echo ""
