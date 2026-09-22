#!/bin/bash
# ns-3 dual-path routing for the picoquic endpoints (ported from the Go agri setup.sh).
# Detects role by which IPs are present and installs routes so traffic flows through the
# ns-3 sims. Sets both main-table routes (single-path WiFi works) and source-policy tables
# 100/101 (multipath works when ENABLE_4G probes the 4G path).
set +e

for iface in eth0 eth1 eth2; do ethtool -K $iface tx off 2>/dev/null; done
sleep 1

has_ip() { ip -4 addr show 2>/dev/null | grep -q "inet $1/"; }

CLIENT_WIFI_IP="${CLIENT_WIFI_IP:-193.167.0.100}"
CLIENT_CELL_IP="${CLIENT_CELL_IP:-193.167.4.100}"
WIFI_CLIENT_SUBNET="${WIFI_CLIENT_SUBNET:-193.167.0.0/24}"
CELL_CLIENT_SUBNET="${CELL_CLIENT_SUBNET:-193.167.4.0/24}"
WIFI_FIRST_SIM_IP="${WIFI_FIRST_SIM_IP:-193.167.0.2}"
CELL_FIRST_SIM_IP="${CELL_FIRST_SIM_IP:-193.167.4.2}"

# ---- CLIENT side (leftnet0 .0.100 = WiFi via sim @.0.2 ; leftnet1 .4.100 = 4G via sim-1 @.4.2) ----
if has_ip "$CLIENT_WIFI_IP"; then
    echo "[setup] client WiFi: 193.167.100.0/24 via $WIFI_FIRST_SIM_IP"
    ip route replace 193.167.100.0/24 via "$WIFI_FIRST_SIM_IP"
    ip route flush table 100 2>/dev/null
    ip route add "$WIFI_CLIENT_SUBNET" dev "$(ip -4 -o addr show | awk -v ip="$CLIENT_WIFI_IP" 'index($4, ip "/") == 1 {print $2}')" table 100 2>/dev/null
    ip route add default via "$WIFI_FIRST_SIM_IP" table 100 2>/dev/null
    ip rule add from "$CLIENT_WIFI_IP" lookup 100 priority 100 2>/dev/null
fi
if has_ip "$CLIENT_CELL_IP"; then
    echo "[setup] client 4G: 193.167.6.0/24 via $CELL_FIRST_SIM_IP"
    ip route replace 193.167.6.0/24 via "$CELL_FIRST_SIM_IP"
    ip route flush table 101 2>/dev/null
    ip route add "$CELL_CLIENT_SUBNET" dev "$(ip -4 -o addr show | awk -v ip="$CLIENT_CELL_IP" 'index($4, ip "/") == 1 {print $2}')" table 101 2>/dev/null
    ip route add default via "$CELL_FIRST_SIM_IP" table 101 2>/dev/null
    ip rule add from "$CLIENT_CELL_IP" lookup 101 priority 101 2>/dev/null
fi

# ---- SERVER side (rightnet0 .100.100 = WiFi via sim @.100.2 ; rightnet1 .6.100 = 4G via sim-1 @.6.2) ----
if has_ip 193.167.100.100; then
    echo "[setup] server WiFi return: $WIFI_CLIENT_SUBNET via 193.167.100.2"
    ip route replace "$WIFI_CLIENT_SUBNET" via 193.167.100.2
fi
if has_ip 193.167.6.100; then
    echo "[setup] server 4G return: $CELL_CLIENT_SUBNET via 193.167.6.2"
    ip route replace "$CELL_CLIENT_SUBNET" via 193.167.6.2
fi

echo "[setup] routes:"; ip -4 route show | sed 's/^/    /'
set -e
