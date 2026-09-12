#!/bin/bash
export CLIENT="agri-sensor"
export SERVER="agri-gateway"
export SCENARIO0="simple-p2p --bandwidth=50Mbps --delay=2ms --queue=100"
export SCENARIO1="simple-p2p --bandwidth=10Mbps --delay=50ms --queue=100"
export CLIENT_PARAMS="--max-range=300"

docker compose -p quic27 down 2>/dev/null || true
docker compose -p quic27 up -d sim sim-1 server client

echo ""
echo "Starting 2-minute test with 300m max range..."
echo "Watch for:"
echo "  - Distance increasing (moving away)"
echo "  - Handover to 4G when WiFi weak"
echo "  - Distance decreasing (returning)"
echo "  - Handover back to WiFi when close"
echo ""

sleep 120

echo ""
echo "=== Client logs showing oscillation ==="
docker logs client 2>&1 | grep -E "Distance|HANDOVER|===|wifi|4g" | tail -40

echo ""
echo "=== Server statistics ==="
docker logs server 2>&1 | grep -E "Via WiFi|Via 4G|Total" | tail -5

docker compose -p quic27 down 2>/dev/null || true
