#!/bin/bash
# Entry point for the picoquic agri endpoints (mirrors the Go run_endpoint.sh pattern).
# ROLE=server -> agri_gateway ; ROLE=client -> agri_sensor (with LSTM).
set -e

PORT="${PORT:-4242}"
MODEL="${MODEL:-/model/model.onnx}"
export LD_LIBRARY_PATH=/usr/local/lib:$LD_LIBRARY_PATH

# install ns-3 dual-path routing so traffic flows through the sims
[ -x /setup.sh ] && /setup.sh || true

# If the testbed sets up dual-path routing, the second (4G) local/peer IPs can be passed in.
SERVER_WIFI_IP="${SERVER_WIFI_IP:-193.167.100.100}"
SERVER_4G_IP="${SERVER_4G_IP:-193.167.6.100}"
LOCAL_4G_IP="${LOCAL_4G_IP:-193.167.4.100}"
SIM_TIME="${SIM_TIME:-300}"

if [ "$ROLE" == "server" ]; then
    echo "[run] agri_gateway on :$PORT"
    exec agri_gateway "$PORT" /certs/cert.pem /certs/key.pem
elif [ "$ROLE" == "client" ]; then
    # 4G multipath probe is opt-in: needs dual-path policy routing in the container.
    # Default = single-path WiFi (LSTM prediction still runs). Set ENABLE_4G=true to probe 4G.
    if [ "$ENABLE_4G" == "true" ]; then
        echo "[run] agri_sensor -> $SERVER_WIFI_IP:$PORT (4g via $LOCAL_4G_IP->$SERVER_4G_IP) model=$MODEL"
        exec agri_sensor "$SERVER_WIFI_IP" "$PORT" "$MODEL" "$LOCAL_4G_IP" "$SERVER_4G_IP" "$SIM_TIME"
    else
        echo "[run] agri_sensor -> $SERVER_WIFI_IP:$PORT (single-path WiFi, LSTM on) model=$MODEL"
        exec agri_sensor "$SERVER_WIFI_IP" "$PORT" "$MODEL" "" "" "$SIM_TIME"
    fi
else
    echo "ROLE must be 'client' or 'server'"; exit 1
fi
