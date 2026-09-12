#!/bin/bash
export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

docker compose -p quic27 up -d sim sim-1
echo "Waiting 15s..."
sleep 15

echo ""
echo "=== sim interfaces ==="
docker compose -p quic27 exec -T sim ip addr show | grep "inet "

echo ""
echo "=== sim-1 interfaces ==="
docker compose -p quic27 exec -T sim-1 ip addr show | grep "inet "

echo ""
echo "=== Test: sim ping client WiFi ==="
docker compose -p quic27 exec -T sim ping -c 2 193.167.0.100 2>&1 | head -5

echo ""
echo "=== Test: sim-1 ping client 4G ==="
docker compose -p quic27 exec -T sim-1 ping -c 2 193.167.4.100 2>&1 | head -5

docker compose -p quic27 down 2>/dev/null || true
