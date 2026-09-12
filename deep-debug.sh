#!/bin/bash
#
# Deep Network Debug - Analyzes routing and connectivity issues
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo "=============================================="
echo "Deep Network Analysis"
echo "=============================================="

export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

# Cleanup
echo "[1/4] Cleanup..."
docker compose -p quic27 down 2>/dev/null || true
mkdir -p logs/{client,server,sim,sim-1}

# Start simulators
echo ""
echo "[2/4] Starting simulators..."
docker compose -p quic27 up -d sim sim-1
echo "  Waiting 10s for simulators..."
sleep 10

# Check simulators
echo ""
echo "Simulator Status:"
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep quic27 || true

# Start server
echo ""
echo "[3/4] Starting server..."
docker compose -p quic27 up -d server
echo "  Waiting 5s..."
sleep 5

# Start client
echo ""
echo "[4/4] Starting client..."
docker compose -p quic27 up -d client
echo "  Waiting 5s..."
sleep 5

# ============================================
# DEEP ANALYSIS
# ============================================

echo ""
echo "=============================================="
echo "NETWORK ANALYSIS"
echo "=============================================="

# 1. Interface Analysis on Client
echo ""
echo "[CLIENT] Interface Configuration:"
docker compose -p quic27 exec -T client ip addr show 2>/dev/null | grep -E "^[0-9]|inet " || true

# 2. Routing Rules
echo ""
echo "[CLIENT] Routing Rules (ip rule):"
docker compose -p quic27 exec -T client ip rule show 2>/dev/null || true

# 3. Routing Tables
echo ""
echo "[CLIENT] Routing Table 100 (WiFi):"
docker compose -p quic27 exec -T client ip route show table 100 2>/dev/null || echo "  (empty)"

echo ""
echo "[CLIENT] Routing Table 101 (4G):"
docker compose -p quic27 exec -T client ip route show table 101 2>/dev/null || echo "  (empty)"

echo ""
echo "[CLIENT] Main Routing Table:"
docker compose -p quic27 exec -T client ip route show 2>/dev/null | head -10 || true

# 4. Check interface assignments
echo ""
echo "[CLIENT] Interface to IP mapping:"
for iface in eth0 eth1 eth2; do
    ip=$(docker compose -p quic27 exec -T client ip addr show $iface 2>/dev/null | grep "inet " | awk '{print $2}' || true)
    echo "  $iface: $ip"
done

# 5. Server Interface Analysis
echo ""
echo "[SERVER] Interface Configuration:"
docker compose -p quic27 exec -T server ip addr show 2>/dev/null | grep -E "^[0-9]|inet " || true

# 6. Server Routing
echo ""
echo "[SERVER] Routing Rules:"
docker compose -p quic27 exec -T server ip rule show 2>/dev/null || true

echo ""
echo "[SERVER] Routing Tables:"
docker compose -p quic27 exec -T server ip route show table 100 2>/dev/null || echo "  table 100: (empty)"
docker compose -p quic27 exec -T server ip route show table 101 2>/dev/null || echo "  table 101: (empty)"

# ============================================
# CONNECTIVITY TESTS
# ============================================

echo ""
echo "=============================================="
echo "CONNECTIVITY TESTS"
echo "=============================================="

# Test 1: Client -> WiFi Gateway (sim)
echo ""
echo "[TEST 1] Client -> sim (193.167.0.2):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.0.2 2>&1 && echo -e "${GREEN}PASS${NC}" || echo -e "${RED}FAIL${NC}"

# Test 2: Client -> 4G Gateway (sim-1)
echo ""
echo "[TEST 2] Client -> sim-1 (193.167.4.2):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.4.2 2>&1 && echo -e "${GREEN}PASS${NC}" || echo -e "${RED}FAIL${NC}"

# Test 3: Client -> Server via WiFi IP
echo ""
echo "[TEST 3] Client -> Server WiFi IP (193.167.100.100):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.100.100 2>&1 && echo -e "${GREEN}PASS${NC}" || echo -e "${RED}FAIL${NC}"

# Test 4: Client -> Server via 4G IP
echo ""
echo "[TEST 4] Client -> Server 4G IP (193.167.6.100):"
docker compose -p quic27 exec -T client ping -c 2 -W 2 193.167.6.100 2>&1 && echo -e "${GREEN}PASS${NC}" || echo -e "${RED}FAIL${NC}"

# Test 5: Route from specific source IP
echo ""
echo "[TEST 5] Route check from 193.167.0.100 to 193.167.100.100:"
docker compose -p quic27 exec -T client ip route get 193.167.100.100 from 193.167.0.100 2>&1 || true

echo ""
echo "[TEST 6] Route check from 193.167.4.100 to 193.167.6.100:"
docker compose -p quic27 exec -T client ip route get 193.167.6.100 from 193.167.4.100 2>&1 || true

# ============================================
# PACKET CAPTURE ANALYSIS
# ============================================

echo ""
echo "=============================================="
echo "IPTABLES / PACKET FILTERING"
echo "=============================================="

echo ""
echo "[CLIENT] iptables -L -v -n:"
docker compose -p quic27 exec -T client iptables -L -v -n 2>/dev/null | head -20 || true

echo ""
echo "[SERVER] iptables -L -v -n:"
docker compose -p quic27 exec -T server iptables -L -v -n 2>/dev/null | head -20 || true

# ============================================
# NS-3 SIMULATOR STATUS
# ============================================

echo ""
echo "=============================================="
echo "NS-3 SIMULATOR STATUS"
echo "=============================================="

echo ""
echo "[sim] Processes:"
docker compose -p quic27 exec -T sim ps aux 2>/dev/null | head -5 || echo "No processes"

echo ""
echo "[sim-1] Processes:"
docker compose -p quic27 exec -T sim-1 ps aux 2>/dev/null | head -5 || echo "No processes"

echo ""
echo "[sim] Network interfaces:"
docker compose -p quic27 exec -T sim ip addr show 2>/dev/null | grep -E "^[0-9]|inet " || true

echo ""
echo "[sim-1] Network interfaces:"
docker compose -p quic27 exec -T sim-1 ip addr show 2>/dev/null | grep -E "^[0-9]|inet " || true

# Cleanup
echo ""
echo "=============================================="
echo "Cleaning up..."
docker compose -p quic27 down 2>/dev/null || true

echo ""
echo "Analysis complete!"
