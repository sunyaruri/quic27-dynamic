#!/bin/bash

echo "Setting up routes..."
# By default, docker containers don't compute UDP / TCP checksums.
# When packets run through ns3 however, the receiving endpoint requires valid checksums.
# This command makes sure that the endpoints set the checksum on outgoing packets.
ethtool -K eth0 tx off

# Get all IPv4 addresses and set up routes for each interface
IP_COUNT=0
for IP in $(hostname -I); do
    # Only process IPv4 addresses (193.x.x.x)
    if [[ $IP =~ ^193\. ]]; then
        IP_COUNT=$((IP_COUNT + 1))
        GATEWAY="${IP%.*}.2"
        NETWORK="${IP%.*}.0"
        echo "Interface $IP_COUNT: $IP, gateway: $GATEWAY"

        if [ $IP_COUNT -eq 1 ]; then
            # First interface - add specific route
            route add -net $NETWORK netmask 255.255.255.0 gw $GATEWAY
            # Delete the default Docker route for this network
            route del -net $NETWORK netmask 255.255.255.0 2>/dev/null || true
        elif [ $IP_COUNT -eq 2 ]; then
            # Second interface - add specific route
            route add -net $NETWORK netmask 255.255.255.0 gw $GATEWAY
            # Delete the default Docker route for this network
            route del -net $NETWORK netmask 255.255.255.0 2>/dev/null || true
        fi
    fi
done

# Get all IPv6 addresses and set up routes for each interface
IP6_COUNT=0
for IP in $(hostname -I); do
    # Only process IPv6 addresses (fd00:...)
    if [[ $IP =~ ^fd00: ]]; then
        IP6_COUNT=$((IP6_COUNT + 1))
        GATEWAY="${IP%:*}:2"
        echo "Interface IPv6 $IP6_COUNT: $IP, gateway: $GATEWAY"

        # Add specific route for this subnet
        SUBNET="${IP%:*}:"
        ip -d route add $SUBNET/64 via $GATEWAY 2>/dev/null || true
        # Delete the default Docker route for this subnet
        ip -d route del $SUBNET/64 2>/dev/null || true
    fi
done

# create the /logs and the /logs/qlog directory
mkdir -p /logs/qlog
