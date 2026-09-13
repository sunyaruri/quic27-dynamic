#!/bin/bash
#
# Trace packet flow through the network
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=============================================="
echo "Packet Flow Tracer"
echo "=============================================="

export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

# Cleanup
docker compose -p quic27 down 2>/dev/null || true
mkdir -p logs/{client,server,sim,sim-1}

echo ""
echo "[1/5] Starting simulators..."
docker compose -p quic27 up -d sim sim-1
echo "  Waiting 10s for ns-3 to initialize..."
sleep 10

# Check ns-3 routing tables
echo ""
echo "[2/5] Checking ns-3 routing tables..."
echo "[sim] Routing table:"
docker compose -p quic27 exec -T sim cat /ns3/dynamic-global-routing.routes 2>/dev/null || echo "  (file not found)"

echo ""
echo "[sim-1] Routing table:"
docker compose -p quic27 exec -T sim-1 cat /ns3/dynamic-global-routing.routes 2>/dev/null || echo "  (file not found)"

# Start tcpdump on sim interfaces
echo ""
echo "[3/5] Starting packet capture on simulators..."
docker compose -p quic27 exec -d sim tcpdump -i eth0 -nn -l icmp 2>/dev/null || true
docker compose -p quic27 exec -d sim tcpdump -i eth1 -nn -l icmp 2>/dev/null || true
docker compose -p quic27 exec -d sim-1 tcpdump -i eth0 -nn -l icmp 2>/dev/null || true
docker compose -p quic27 exec -d sim-1 tcpdump -i eth1 -nn -l icmp 2>/dev/null || true

echo ""
echo "[4/5] Starting server..."
docker compose -p quic27 up -d server
echo "  Starting tcpdump on server..."
docker compose -p quic27 exec -d server tcpdump -i any -nn -l icmp 2>/dev/null || true
sleep 3

echo ""
echo "[5/5] Starting client..."
docker compose -p quic27 up -d client
echo "  Starting tcpdump on client..."
docker compose -p quic27 exec -d client tcpdump -i any -nn -l icmp 2>/dev/null || true
sleep 3

# Now do controlled ping tests
echo ""
echo "=============================================="
echo "CONTROLLED PING TESTS"
echo "=============================================="

# Test 1: Client -> sim gateway
echo ""
echo "[TEST 1] Client -> sim gateway (193.167.0.2):"
docker compose -p quic27 exec -T client ping -c 3 193.167.0.2 2>&1 | head -10

# Test 2: Client -> sim-1 gateway
echo ""
echo "[TEST 2] Client -> sim-1 gateway (193.167.4.2):"
docker compose -p quic27 exec -T client ping -c 3 193.167.4.2 2>&1 | head -10

# Test 3: Server -> sim right gateway
echo ""
echo "[TEST 3] Server -> sim right gateway (193.167.100.2):"
docker compose -p quic27 exec -T server ping -c 3 193.167.100.2 2>&1 | head -10

# Test 4: Server -> sim-1 right gateway  
echo ""
echo "[TEST 4] Server -> sim-1 right gateway (193.167.6.2):"
docker compose -p quic27 exec -T server ping -c 3 193.167.6.2 2>&1 | head -10

# Test 5: Client -> Server (WiFi path)
echo ""
echo "[TEST 5] Client -> Server via WiFi path (193.167.100.100):"
echo "  Running ping with verbose output..."
docker compose -p quic27 exec -T client ping -c 3 -v 193.167.100.100 2>&1

# Check ARP tables
echo ""
echo "=============================================="
echo "ARP TABLES"
echo "=============================================="

echo ""
echo "[Client] ARP table:"
docker compose -p quic27 exec -T client ip neigh show 2>/dev/null || true

echo ""
echo "[Server] ARP table:"
docker compose -p quic27 exec -T server ip neigh show 2>/dev/null || true

# Check if simulators have ARP
echo ""
echo "[sim] ARP table (host):"
docker compose -p quic27 exec -T sim ip neigh show 2>/dev/null || true

echo ""
echo "[sim-1] ARP table (host):"
docker compose -p quic27 exec -T sim-1 ip neigh show 2>/dev/null || true

# Check bridge forwarding
echo ""
echo "=============================================="
echo "BRIDGE / INTERFACE STATUS"
echo "=============================================="

echo ""
echo "[sim] Interface details:"
docker compose -p quic27 exec -T sim ip -d link show 2>/dev/null | grep -E "^[0-9]|ether|inet " || true

echo ""
echo "[sim-1] Interface details:"
docker compose -p quic27 exec -T sim-1 ip -d link show 2>/dev/null | grep -E "^[0-9]|ether|inet " || true

# Cleanup
echo ""
echo "=============================================="
echo "Cleaning up..."
docker compose -p quic27 down 2>/dev/null || true

echo ""
echo "Trace complete!"
