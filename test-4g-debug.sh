#!/bin/bash
# Debug 4G path specifically

export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

echo "Starting debug test..."
docker compose -p quic27 down 2>/dev/null || true
docker compose -p quic27 up -d sim sim-1
echo "Waiting 15s..."
sleep 15

docker compose -p quic27 up -d server
echo "Waiting 5s..."
sleep 5

echo ""
echo "=== Server interfaces ==="
docker compose -p quic27 exec -T server ip addr show | grep "inet "

echo ""
echo "=== Server listening ports ==="
docker compose -p quic27 exec -T server sh -c "netstat -tlnp 2>/dev/null || ss -tlnp" || echo "netstat not available"

echo ""
echo "=== Test: Server ping 4G gateway ==="
docker compose -p quic27 exec -T server ping -c 2 193.167.6.2

echo ""
echo "=== Test: Server ping 4G client IP ==="
docker compose -p quic27 exec -T server ping -c 2 193.167.4.100

docker compose -p quic27 up -d client
echo ""
echo "Waiting 10s for client..."
sleep 10

echo ""
echo "=== Client interfaces ==="
docker compose -p quic27 exec -T client ip addr show | grep "inet "

echo ""
echo "=== Test: Client ping 4G gateway ==="
docker compose -p quic27 exec -T client ping -c 2 193.167.4.2

echo ""
echo "=== Test: Client ping Server 4G IP ==="
docker compose -p quic27 exec -T client ping -c 2 193.167.6.100

echo ""
echo "=== Client route to 193.167.6.100 ==="
docker compose -p quic27 exec -T client ip route get 193.167.6.100 from 193.167.4.100

docker compose -p quic27 down 2>/dev/null || true
echo "Debug complete"
