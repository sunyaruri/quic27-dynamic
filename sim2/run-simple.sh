#!/bin/bash

echo "=========================================="
echo "Simple Router Mode (sim2)"
echo "=========================================="

# Enable IP forwarding
echo "1" > /proc/sys/net/ipv4/ip_forward
echo "6" > /proc/sys/net/ipv6/conf/all/forwarding

# Show interface IPs
echo ""
echo "Interface Configuration:"
ip addr show eth0 | grep "inet "
ip addr show eth1 | grep "inet "

# Don't use iptables DROP rules - allow forwarding
echo ""
echo "IP Forwarding: ENABLED"
echo "iptables FORWARD policy: ACCEPT"

# Keep container running
echo ""
echo "sim2 router ready."
echo "Press Ctrl+C to stop."

# Run indefinitely
tail -f /dev/null
