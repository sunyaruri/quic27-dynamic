#!/bin/bash

# Run script for QUIC Network Simulator

set -e

echo "=================================="
echo "QUIC Network Simulator - Multi ISP"
echo "=================================="
echo ""

# Set default values
CLIENT=${CLIENT:-my-quic-client}
SERVER=${SERVER:-my-quic-server}
SCENARIO0=${SCENARIO0:-"simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"}
SCENARIO1=${SCENARIO1:-"simple-p2p --delay=1ms --bandwidth=50Mbps --queue=2"}
SCENARIO2=${SCENARIO2:-"simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"}

# Check if docker is running
if ! docker info > /dev/null 2>&1; then
    echo "Error: Docker is not running. Please start Docker and try again."
    exit 1
fi

# Clean up old networks to avoid conflicts
echo "Cleaning up old Docker networks..."
service docker restart
docker compose down --remove-orphans 2>/dev/null || true
docker network prune -f 2>/dev/null || true

# Check if images exist
echo "Checking Docker images..."
if ! docker images | grep -q "quic-network-simulator:local"; then
    echo "Warning: Simulator image not found. Building..."
    CLIENT=$CLIENT SERVER=$SERVER docker compose build sim
fi

if ! docker images | grep -q "quic-network-simulator-sim1:local"; then
    echo "Warning: Simulator-1 image not found. Building..."
    CLIENT=$CLIENT SERVER=$SERVER docker compose build sim-1
fi

if ! docker images | grep -q "$CLIENT"; then
    echo "Warning: Client image not found. Building..."
    CLIENT=$CLIENT SERVER=$SERVER docker compose build client
fi

if ! docker images | grep -q "client0:local"; then
    echo "Warning: Client0 image not found. Building..."
    CLIENT=$CLIENT SERVER=$SERVER docker compose build client0
fi

if ! docker images | grep -q "$SERVER"; then
    echo "Warning: Server image not found. Building..."
    CLIENT=$CLIENT SERVER=$SERVER docker compose build server
fi

echo ""
echo "Configuration:"
echo "  Client: $CLIENT"
echo "  Server: $SERVER"
echo "  ISP0 Scenario: $SCENARIO0"
echo "  ISP1 Scenario: $SCENARIO1"
echo "  ISP2 Scenario: $SCENARIO2"
echo ""

# Create logs directory
mkdir -p logs/{client,server,sim,sim-1,sim2,client0}

echo "Starting simulation..."
echo "Press Ctrl+C to stop"
echo ""

# Run docker compose
CLIENT=$CLIENT \
SERVER=$SERVER \
CLIENT_PARAMS="${CLIENT_PARAMS:-}" \
SERVER_PARAMS="${SERVER_PARAMS:-}" \
SCENARIO0="$SCENARIO0" \
SCENARIO1="$SCENARIO1" \
SCENARIO2="$SCENARIO2" \
docker compose -p quic27 up

echo ""
echo "Simulation stopped."
echo "Logs are available in the logs/ directory."
