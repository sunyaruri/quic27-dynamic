#!/bin/bash
export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

docker compose -p quic27 down 2>/dev/null || true
docker compose -p quic27 up -d sim sim-1 server client
echo "Waiting 25s..."
sleep 25

echo ""
echo "=== Client routing rules ==="
docker compose -p quic27 exec -T client ip rule show 2>/dev/null

echo ""
echo "=== Client route table 100 (WiFi) ==="
docker compose -p quic27 exec -T client ip route show table 100 2>/dev/null

echo ""
echo "=== Client route table 101 (4G) ==="
docker compose -p quic27 exec -T client ip route show table 101 2>/dev/null

echo ""
echo "=== Test: Client ping Server WiFi ==="
docker compose -p quic27 exec -T client ping -c 2 193.167.100.100 2>&1 || echo "FAIL"

echo ""
echo "=== Test: Client ping Server 4G ==="
docker compose -p quic27 exec -T client ping -c 2 193.167.6.100 2>&1 || echo "FAIL"

docker compose -p quic27 down 2>/dev/null || true
