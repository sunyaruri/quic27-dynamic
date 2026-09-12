#!/bin/bash

# Set up the routing needed for the simulation
/setup.sh

# The following variables are available for use:
# - ROLE contains the role of this execution context, client or server
# - SERVER_PARAMS contains user-supplied command line parameters
# - CLIENT_PARAMS contains user-supplied command line parameters

if [ "$ROLE" == "server" ]; then
    echo "=========================================="
    echo "QUIC Network Simulator - Server (quic-go)"
    echo "=========================================="
    echo ""
    echo "Network Configuration:"
    hostname -I
    route -n
    echo ""

    echo "Starting QUIC server on 0.0.0.0:4242..."
    echo "Server will accept QUIC connections from clients"
    echo ""

    # Create logs directory
    mkdir -p /logs

    echo "=========================================="
    echo "QUIC server is running!"
    echo "Protocol: QUIC (RFC 9000)"
    echo "Library: github.com/quic-go/quic-go"
    echo "Port: 4242"
    echo "=========================================="
    echo ""

    # Start the QUIC server
    /usr/local/bin/quic-server

elif [ "$ROLE" == "client" ]; then
    echo "This container is configured as server only"
    exit 1
fi
