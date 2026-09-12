#!/bin/bash

echo "=========================================="
echo "Multi-ISP Routing Setup (Client)"
echo "=========================================="

# Disable checksum offload on all interfaces
for iface in eth0 eth1 eth2; do
    ethtool -K $iface tx off 2>/dev/null || true
done

# Wait for interfaces to be ready
sleep 2

echo ""
echo "=== Detecting interfaces and IPs ==="

# Dynamically detect which interface has which IP
# This handles cases where Docker assigns interfaces in different orders
IP_0_100=$(ip addr show 2>/dev/null | grep "inet 193.167.0.100" | awk '{print $2}' | cut -d'/' -f1)
IP_4_100=$(ip addr show 2>/dev/null | grep "inet 193.167.4.100" | awk '{print $2}' | cut -d'/' -f1)
IP_12_100=$(ip addr show 2>/dev/null | grep "inet 193.167.12.100" | awk '{print $2}' | cut -d'/' -f1)

# Find which interface has each IP
IFACE_ETH0_100=""
IFACE_ETH1_100=""
IFACE_ETH2_100=""

for iface in eth0 eth1 eth2; do
    ip_on_iface=$(ip addr show $iface 2>/dev/null | grep "inet 193" | awk '{print $2}' | cut -d'/' -f1)
    case "$ip_on_iface" in
        193.167.0.100)
            IFACE_ETH0_100=$iface
            echo "$iface: 193.167.0.100 (leftnet0/ISP0)"
            ;;
        193.167.4.100)
            IFACE_ETH1_100=$iface
            echo "$iface: 193.167.4.100 (leftnet1/ISP1)"
            ;;
        193.167.12.100)
            IFACE_ETH2_100=$iface
            echo "$iface: 193.167.12.100 (rightnet2/ISP2)"
            ;;
    esac
done

# Flush existing rules and routes
echo ""
echo "Cleaning up old rules..."
ip rule flush 2>/dev/null || true
# Restore default rules
ip rule add lookup local priority 0
ip rule add from all lookup main priority 32766
ip rule add from all lookup default priority 32767

# Flush custom routing tables
ip route flush table 100 2>/dev/null || true
ip route flush table 101 2>/dev/null || true
ip route flush table 102 2>/dev/null || true

# Flush main table routes for our networks (they'll be added back)
ip route del 193.167.100.0/24 2>/dev/null || true
ip route del 193.167.6.0/24 2>/dev/null || true
ip route del 193.167.100.100 2>/dev/null || true
ip route del 193.167.6.100 2>/dev/null || true
ip route del 193.167.8.0/24 2>/dev/null || true
ip route del 193.167.12.0/24 2>/dev/null || true
ip route del 193.167.8.100 2>/dev/null || true
ip route del 193.167.12.100 2>/dev/null || true

# Setup ISP0 (193.167.0.100) routing
if [ -n "$IP_0_100" ] && [ -n "$IFACE_ETH0_100" ]; then
    GATEWAY0="193.167.0.2"
    DST0="193.167.100.0/24"
    DST_HOST0="193.167.100.100"

    echo ""
    echo "=== ISP0 (leftnet0) Setup ==="
    echo "  Interface: $IFACE_ETH0_100"
    echo "  Local IP:  $IP_0_100"
    echo "  Gateway:  $GATEWAY0"
    echo "  Dest Net: $DST0"

    # Add loopback to custom table
    ip route add lo table 100 2>/dev/null || true
    # Add local network to custom table
    ip route add 193.167.0.0/24 dev $IFACE_ETH0_100 table 100 2>/dev/null || true

    # Add route to destination via gateway in table 100
    ip route add $DST0 via $GATEWAY0 dev $IFACE_ETH0_100 table 100
    ip route add default via $GATEWAY0 dev $IFACE_ETH0_100 table 100

    # Add rule: packets from this IP use table 100 (higher priority)
    ip rule add from $IP_0_100 lookup 100 priority 100

    # Verify
    echo "  Route check:"
    ip route get $DST_HOST0 from $IP_0_100 2>&1 | head -1
fi

# Setup ISP1 (193.167.4.100) routing
if [ -n "$IP_4_100" ] && [ -n "$IFACE_ETH1_100" ]; then
    GATEWAY1="193.167.4.2"
    DST1="193.167.6.0/24"
    DST_HOST1="193.167.6.100"

    echo ""
    echo "=== ISP1 (leftnet1) Setup ==="
    echo "  Interface: $IFACE_ETH1_100"
    echo "  Local IP:  $IP_4_100"
    echo "  Gateway:  $GATEWAY1"
    echo "  Dest Net: $DST1"

    # Add loopback to custom table
    ip route add lo table 101 2>/dev/null || true
    # Add local network to custom table
    ip route add 193.167.4.0/24 dev $IFACE_ETH1_100 table 101 2>/dev/null || true

    # Add route to destination via gateway in table 101
    ip route add $DST1 via $GATEWAY1 dev $IFACE_ETH1_100 table 101
    ip route add default via $GATEWAY1 dev $IFACE_ETH1_100 table 101

    # Add rule: packets from this IP use table 101 (higher priority)
    ip rule add from $IP_4_100 lookup 101 priority 101

    # Verify
    echo "  Route check:"
    ip route get $DST_HOST1 from $IP_4_100 2>&1 | head -1
fi

# Setup ISP2 (193.167.12.100) routing - for client0
if [ -n "$IP_12_100" ] && [ -n "$IFACE_ETH2_100" ]; then
    GATEWAY2="193.167.12.2"
    DST2="193.167.8.0/24"
    DST_HOST2="193.167.8.100"

    echo ""
    echo "=== ISP2 (rightnet2) Setup ==="
    echo "  Interface: $IFACE_ETH2_100"
    echo "  Local IP:  $IP_12_100"
    echo "  Gateway:  $GATEWAY2"
    echo "  Dest Net: $DST2"

    # Add loopback to custom table
    ip route add lo table 102 2>/dev/null || true
    # Add local network to custom table
    ip route add 193.167.12.0/24 dev $IFACE_ETH2_100 table 102 2>/dev/null || true

    # Add route to destination via gateway in table 102
    ip route add $DST2 via $GATEWAY2 dev $IFACE_ETH2_100 table 102
    ip route add default via $GATEWAY2 dev $IFACE_ETH2_100 table 102

    # Add rule: packets from this IP use table 102 (higher priority)
    ip rule add from $IP_12_100 lookup 102 priority 102

    # Verify
    echo "  Route check:"
    ip route get $DST_HOST2 from $IP_12_100 2>&1 | head -1
fi

echo ""
echo "=== Final routing rules ==="
ip rule list

echo ""
echo "=== Custom routing tables ==="
echo "Table 100 (ISP0/leftnet0):"
ip route show table 100 2>/dev/null || echo "  (empty)"
echo ""
echo "Table 101 (ISP1/leftnet1):"
ip route show table 101 2>/dev/null || echo "  (empty)"
echo ""
echo "Table 102 (ISP2/rightnet2):"
ip route show table 102 2>/dev/null || echo "  (empty)"

echo ""
echo "=== Main routing table ==="
ip route show | grep -E "193.167|default"

echo ""
echo "=== Testing connectivity ==="
[ -n "$IP_0_100" ] && echo "Testing ISP0 (should go via $IFACE_ETH0_100):" && ping -c 1 -W 2 193.167.0.2 2>&1 | head -2
[ -n "$IP_4_100" ] && echo "Testing ISP1 (should go via $IFACE_ETH1_100):" && ping -c 1 -W 2 193.167.4.2 2>&1 | head -2
[ -n "$IP_12_100" ] && echo "Testing ISP2 (should go via $IFACE_ETH2_100):" && ping -c 1 -W 2 193.167.12.2 2>&1 | head -2

echo ""
echo "=========================================="
echo "Setup complete"
echo "=========================================="

mkdir -p /logs/qlog
