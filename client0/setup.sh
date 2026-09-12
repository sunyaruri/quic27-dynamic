#!/bin/bash

echo "=========================================="
echo "Single-ISP Routing Setup (client0)"
echo "=========================================="

# Disable checksum offload
ethtool -K eth0 tx off 2>/dev/null || true

# Wait for interface to be ready
sleep 2

echo ""
echo "=== Detecting interface and IP ==="

# Detect IP on eth0
IP_ETH0=$(ip addr show eth0 2>/dev/null | grep "inet 193" | awk '{print $2}' | cut -d'/' -f1)

echo "eth0: $IP_ETH0"

# Flush existing rules and routes
echo ""
echo "Cleaning up old rules..."
ip rule flush 2>/dev/null || true
# Restore default rules
ip rule add lookup local priority 0
ip rule add from all lookup main priority 32766
ip rule add from all lookup default priority 32767

# Flush custom routing table
ip route flush table 100 2>/dev/null || true

# Setup ISP (eth0) routing
if [ -n "$IP_ETH0" ]; then
    GATEWAY="${IP_ETH0%.*}.2"

    # Calculate destination network from local IP
    # If we're on 193.167.8.x, destination is 193.167.12.x
    # If we're on 193.167.0.x, destination is 193.167.100.x, etc.
    OCTET3=$(echo $IP_ETH0 | cut -d'.' -f3)

    # Map leftnet to rightnet based on third octet
    # 0 -> 100, 4 -> 6, 8 -> 12
    case $OCTET3 in
        0)  DST_OCTET3=100 ;;
        4)  DST_OCTET3=6 ;;
        8)  DST_OCTET3=12 ;;
        *)  DST_OCTET3=100 ;;  # default
    esac

    DST="193.167.$DST_OCTET3.0/24"
    DST_HOST="193.167.$DST_OCTET3.100"
    LOCAL_NET="193.167.$OCTET3.0/24"

    echo ""
    echo "=== ISP (eth0) Setup ==="
    echo "  Local IP: $IP_ETH0"
    echo "  Gateway:  $GATEWAY"
    echo "  Local Net: $LOCAL_NET"
    echo "  Dest Net: $DST"

    # Add loopback to custom table
    ip route add lo table 100 2>/dev/null || true
    # Add local network to custom table
    ip route add $LOCAL_NET dev eth0 table 100 2>/dev/null || true

    # Add route to destination via gateway in table 100
    ip route add $DST via $GATEWAY dev eth0 table 100
    ip route add default via $GATEWAY dev eth0 table 100

    # Add rule: packets from this IP use table 100
    ip rule add from $IP_ETH0 lookup 100 priority 100

    # Verify
    echo "  Route check:"
    ip route get $DST_HOST from $IP_ETH0 2>&1 | head -1
fi

echo ""
echo "=== Final routing rules ==="
ip rule list

echo ""
echo "=== Custom routing table ==="
echo "Table 100 (ISP/eth0):"
ip route show table 100 2>/dev/null || echo "  (empty)"

echo ""
echo "=== Main routing table ==="
ip route show | grep -E "193.167|default"

echo ""
echo "=== Testing connectivity ==="
echo "Testing ISP (should go via eth0):"
GATEWAY="${IP_ETH0%.*}.2"
ping -c 1 -W 2 $GATEWAY 2>&1 | head -2

echo ""
echo "=========================================="
echo "Setup complete"
echo "=========================================="

mkdir -p /logs/qlog
