#!/bin/bash

# Set up the routing needed for the simulation
/setup.sh

# The following variables are available for use:
# - ROLE contains the role of this execution context, client or server
# - SERVER_PARAMS contains user-supplied command line parameters
# - CLIENT_PARAMS contains user-supplied command line parameters

if [ "$ROLE" == "client" ]; then
    # Wait for the simulators to start up
    /wait-for-it.sh sim:57832 -s -t 30
    /wait-for-it.sh sim-1:57833 -s -t 30
    # sim2 is now a simple router, no need to wait for port

    echo "=========================================="
    echo "QUIC Network Simulator - Client (quic-go)"
    echo "=========================================="
    echo ""
    echo "Network Configuration:"
    hostname -I
    route -n
    echo ""

    # Create logs directory
    mkdir -p /logs

    # Start QUIC server in background (for client0 connections)
    echo "Starting QUIC server (for client0) in background..."
    /usr/local/bin/quic-server &
    SERVER_PID=$!
    echo "Server PID: $SERVER_PID"

    # Wait a bit for server to start
    sleep 2

    # Wait a bit for the main server to be ready
    echo "Waiting for QUIC server to be ready..."
    sleep 5

    echo ""
    echo "=========================================="
    echo "Starting QUIC client tests..."
    echo "Target: server4:4242"
    echo "Protocol: QUIC (RFC 9000)"
    echo "Library: github.com/quic-go/quic-go"
    echo "=========================================="
    echo ""

    # Run the QUIC client (connects to main server)
    /usr/local/bin/quic-client

    echo ""
    echo "=========================================="
    echo "Client tests completed. Check logs at /logs/client.log"
    echo "Server still running (PID: $SERVER_PID)"
    echo "Check logs at /logs/server.log"
    echo "=========================================="

    # Keep container running for potential manual testing
    /bin/bash

elif [ "$ROLE" == "server" ]; then
    echo "This container is configured as client only"
    exit 1
fi
