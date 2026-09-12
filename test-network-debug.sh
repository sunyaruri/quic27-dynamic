#!/bin/bash
#
# Network Debug Script - Tests if both paths (sim and sim-1) are working
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=============================================="
echo "Network Path Debug Test"
echo "=============================================="

# Set client/server
export CLIENT="agri-sensor"
export SERVER="agri-gateway"

# Use simple-p2p for both to test basic connectivity
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

# Cleanup
echo "[1/3] Cleaning up..."
docker compose -p quic27 down 2>/dev/null || true

# Create logs
echo "[2/3] Creating log directories..."
mkdir -p logs/{client,server,sim,sim-1}

echo ""
echo "[3/3] Starting containers for network test..."

# Start simulators
docker compose -p quic27 up -d sim sim-1
echo "  Simulators started, waiting 5s for initialization..."
sleep 5

# Start server (gateway)
docker compose -p quic27 up -d server
echo "  Server started, waiting 3s..."
sleep 3

# Start client
docker compose -p quic27 up -d client
echo "  Client started, waiting 3s..."
sleep 3

echo ""
echo "=============================================="
echo "Testing Network Paths"
echo "=============================================="

# Test 1: Check interfaces on client
echo ""
echo "[Client] Network interfaces:"
docker compose -p quic27 exec -T client ip addr show | grep "inet 193" || true

# Test 2: Check interfaces on server
echo ""
echo "[Server] Network interfaces:"
docker compose -p quic27 exec -T server ip addr show | grep "inet 193" || true

# Test 3: Check routing on client
echo ""
echo "[Client] Routing table:"
docker compose -p quic27 exec -T client ip route show | grep -E "193\.167|default" || true

# Test 4: Check routing rules on client
echo ""
echo "[Client] Routing rules:"
docker compose -p quic27 exec -T client ip rule show || true

echo ""
echo "=============================================="
echo "Ping Tests"
echo "=============================================="

# Test WiFi path (via sim)
echo ""
echo "[Test 1] Client -> Server via WiFi (193.167.100.100):"
docker compose -p quic27 exec -T client ping -c 3 -W 2 193.167.100.100 2>&1 || echo -e "${RED}FAILED${NC}"

# Test 4G path (via sim-1)
echo ""
echo "[Test 2] Client -> Server via 4G (193.167.6.100):"
docker compose -p quic27 exec -T client ping -c 3 -W 2 193.167.6.100 2>&1 || echo -e "${RED}FAILED${NC}"

# Test gateway reachability
echo ""
echo "[Test 3] Client -> sim gateway (193.167.0.2):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.0.2 2>&1 || echo -e "${RED}FAILED${NC}"

echo ""
echo "[Test 4] Client -> sim-1 gateway (193.167.4.2):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.4.2 2>&1 || echo -e "${RED}FAILED${NC}"

echo ""
echo "=============================================="
echo "Checking Simulator Status"
echo "=============================================="

echo ""
echo "[sim] Processes:"
docker compose -p quic27 exec -T sim ps aux 2>/dev/null | head -5 || echo "No processes"

echo ""
echo "[sim-1] Processes:"
docker compose -p quic27 exec -T sim-1 ps aux 2>/dev/null | head -5 || echo "No processes"

# Cleanup
echo ""
echo "=============================================="
echo "Cleaning up..."
docker compose -p quic27 down 2>/dev/null || true

echo ""
echo "Debug complete!"
echo ""
echo "If pings failed, check:"
echo "  1. Are simulators running? (docker logs quic27-sim-1)"
echo "  2. Are routes configured correctly?"
echo "  3. Are iptables rules blocking traffic?"
echo ""
