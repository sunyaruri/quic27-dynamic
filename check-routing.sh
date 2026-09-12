#!/bin/bash
export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"

docker compose -p quic27 down 2>/dev/null || true
docker compose -p quic27 up -d sim sim-1
echo "Waiting 20s for simulators..."
sleep 20

echo ""
echo "=== sim (WiFi) routing table ==="
docker compose -p quic27 exec -T sim cat /ns3/dynamic-global-routing.routes 2>/dev/null | grep -E "193\.167\.(0|100|50)" | head -10

echo ""
echo "=== sim-1 (4G) routing table ==="
docker compose -p quic27 exec -T sim-1 cat /ns3/dynamic-global-routing.routes 2>/dev/null | grep -E "193\.167\.(4|6|5)" | head -10

docker compose -p quic27 down 2>/dev/null || true
