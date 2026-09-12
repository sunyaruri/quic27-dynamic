#!/bin/bash

echo "=========================================="
echo "Multi-ISP Routing Setup (Server)"
echo "=========================================="

# Disable checksum offload
ethtool -K eth0 tx off 2>/dev/null || true
ethtool -K eth1 tx off 2>/dev/null || true

# Flush existing rules and routes to avoid conflicts
echo "Cleaning up old rules..."
ip rule flush 2>/dev/null || true
ip rule add lookup local priority 0
ip rule add from all lookup main priority 32766
ip rule add from all lookup default priority 32767

# Flush custom routing tables
ip route flush table 100 2>/dev/null || true
ip route flush table 101 2>/dev/null || true

echo ""
echo "=== Detecting interfaces and IPs ==="

# Detect IPs on each interface
IP_ETH0=$(ip addr show eth0 2>/dev/null | grep "inet 193" | awk '{print $2}' | cut -d'/' -f1)
IP_ETH1=$(ip addr show eth1 2>/dev/null | grep "inet 193" | awk '{print $2}' | cut -d'/' -f1)

echo "eth0: $IP_ETH0"
echo "eth1: $IP_ETH1"

# Setup ISP0 (eth0) routing
if [ -n "$IP_ETH0" ]; then
    GATEWAY0="${IP_ETH0%.*}.2"
    DST0="193.167.0.0/24"

    echo ""
    echo "=== ISP0 (eth0) Setup ==="
    echo "  Local IP: $IP_ETH0"
    echo "  Gateway:  $GATEWAY0"

    # Add route to custom table 100
    ip route add $DST0 via $GATEWAY0 dev eth0 table 100
    ip route add default via $GATEWAY0 dev eth0 table 100

    # Add rule: packets from this IP use table 100
    ip rule add from $IP_ETH0 lookup 100 priority 100
fi

# Setup ISP1 (eth1) routing
if [ -n "$IP_ETH1" ]; then
    GATEWAY1="${IP_ETH1%.*}.2"
    DST1="193.167.4.0/24"

    echo ""
    echo "=== ISP1 (eth1) Setup ==="
    echo "  Local IP: $IP_ETH1"
    echo "  Gateway:  $GATEWAY1"

    # Add route to custom table 101
    ip route add $DST1 via $GATEWAY1 dev eth1 table 101
    ip route add default via $GATEWAY1 dev eth1 table 101

    # Add rule: packets from this IP use table 101
    ip rule add from $IP_ETH1 lookup 101 priority 101
fi

echo ""
echo "=== Final routing rules ==="
ip rule list

echo ""
echo "=========================================="
echo "Setup complete (Server)"
echo "=========================================="

mkdir -p /logs/qlog
