#!/bin/bash
# ns-3 dual-path routing for the picoquic endpoints (ported from the Go agri setup.sh).
# Detects role by which IPs are present and installs routes so traffic flows through the
# ns-3 sims. Sets both main-table routes (single-path WiFi works) and source-policy tables
# 100/101 (multipath works when ENABLE_4G probes the 4G path).
set +e

for iface in eth0 eth1 eth2; do ethtool -K $iface tx off 2>/dev/null; done
sleep 1

has_ip() { ip -4 addr show 2>/dev/null | grep -q "inet $1"; }

# ---- CLIENT side (leftnet0 .0.100 = WiFi via sim @.0.2 ; leftnet1 .4.100 = 4G via sim-1 @.4.2) ----
if has_ip 193.167.0.100; then
    echo "[setup] client WiFi: 193.167.100.0/24 via 193.167.0.2"
    ip route replace 193.167.100.0/24 via 193.167.0.2
    ip route flush table 100 2>/dev/null
    ip route add 193.167.0.0/24 dev "$(ip -4 -o addr show | awk '/193.167.0.100/{print $2}')" table 100 2>/dev/null
    ip route add default via 193.167.0.2 table 100 2>/dev/null
    ip rule add from 193.167.0.100 lookup 100 priority 100 2>/dev/null
fi
if has_ip 193.167.4.100; then
    echo "[setup] client 4G: 193.167.6.0/24 via 193.167.4.2"
    ip route replace 193.167.6.0/24 via 193.167.4.2
    ip route flush table 101 2>/dev/null
    ip route add 193.167.4.0/24 dev "$(ip -4 -o addr show | awk '/193.167.4.100/{print $2}')" table 101 2>/dev/null
    ip route add default via 193.167.4.2 table 101 2>/dev/null
    ip rule add from 193.167.4.100 lookup 101 priority 101 2>/dev/null
fi

# ---- SERVER side (rightnet0 .100.100 = WiFi via sim @.100.2 ; rightnet1 .6.100 = 4G via sim-1 @.6.2) ----
if has_ip 193.167.100.100; then
    echo "[setup] server WiFi return: 193.167.0.0/24 via 193.167.100.2"
    ip route replace 193.167.0.0/24 via 193.167.100.2
fi
if has_ip 193.167.6.100; then
    echo "[setup] server 4G return: 193.167.4.0/24 via 193.167.6.2"
    ip route replace 193.167.4.0/24 via 193.167.6.2
fi

echo "[setup] routes:"; ip route show | grep 193.167 | sed 's/^/    /'
set -e
