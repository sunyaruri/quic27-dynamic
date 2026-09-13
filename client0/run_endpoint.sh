#!/bin/bash

# Set up the routing needed for the simulation
/setup.sh

# The following variables are available for use:
# - ROLE contains the role of this execution context, client or server
# - SERVER_PARAMS contains user-supplied command line parameters
# - CLIENT_PARAMS contains user-supplied command line parameters

if [ "$ROLE" == "client" ]; then
    # Wait for the simulator to start up
    /wait-for-it.sh sim2:57834 -s -t 30

    echo "=========================================="
    echo "QUIC Network Simulator - client0 (quic-go)"
    echo "=========================================="
    echo ""
    echo "Network Configuration:"
    hostname -I
    route -n
    echo ""

    # Wait a bit for the client to be ready
    echo "Waiting for network to stabilize..."
    sleep 5

    # Create logs directory
    mkdir -p /logs

    echo ""
    echo "=========================================="
    echo "Starting QUIC client..."
    echo "Target: client:4343"
    echo "Protocol: QUIC (RFC 9000)"
    echo "=========================================="
    echo ""

    # Run the QUIC client
    /usr/local/bin/quic-client

    echo ""
    echo "=========================================="
    echo "Client tests completed. Check logs at /logs/client.log"
    echo "=========================================="

    # Keep container running for potential manual testing
    /bin/bash

elif [ "$ROLE" == "server" ]; then
    echo "This container is configured as client only"
    exit 1
fi
