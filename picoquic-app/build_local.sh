#!/usr/bin/env bash
# Build agri_gateway + agri_sensor (picoquic MP-QUIC, LSTM-in-C). Linux x86_64, gcc + cmake.
# Clones/builds picotls + picoquic, fetches ONNX Runtime (via the sibling picoquic-lstm), builds the apps.
set -e
cd "$(dirname "$0")"
HERE="$PWD"
DEPS="${DEPS:-$HERE/.deps}"
mkdir -p "$DEPS"

# 1) picotls
if [ ! -f "$DEPS/picotls/libpicotls-core.a" ]; then
  echo "[1/4] picotls..."; rm -rf "$DEPS/picotls"
  git clone --depth 1 https://github.com/h2o/picotls.git "$DEPS/picotls"
  ( cd "$DEPS/picotls" && git submodule update --init --recursive && cmake . >/dev/null && make -j4 >/dev/null )
fi
# 2) picoquic
if [ ! -f "$DEPS/picoquic/libpicoquic-core.a" ]; then
  echo "[2/4] picoquic..."; rm -rf "$DEPS/picoquic"
  git clone --depth 1 https://github.com/private-octopus/picoquic.git "$DEPS/picoquic"
  ( cd "$DEPS/picoquic" && cmake . -DPICOTLS_ROOT="$DEPS/picotls" >/dev/null 2>&1 || cmake . >/dev/null; make -j4 >/dev/null )
fi
# 3) ONNX Runtime (reuse the sibling module's downloader)
if [ ! -d "$HERE/../picoquic-lstm/onnxruntime" ]; then
  echo "[3/4] onnxruntime..."; ( cd "$HERE/../picoquic-lstm" && ORT_VER="${ORT_VER:-1.20.1}" bash -c '
    PKG="onnxruntime-linux-x64-${ORT_VER}"; curl -L -o ort.tgz "https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VER}/${PKG}.tgz"
    tar xzf ort.tgz && mv "$PKG" onnxruntime && rm ort.tgz' )
fi
# 4) the apps
echo "[4/4] apps..."
cmake -S . -B build -DPICOQUIC_ROOT="$DEPS/picoquic" -DPICOTLS_ROOT="$DEPS/picotls" \
      -DORT_ROOT="$HERE/../picoquic-lstm/onnxruntime" >/dev/null
cmake --build build -j
echo "built: build/agri_gateway  build/agri_sensor"
echo "run LD_LIBRARY_PATH=../picoquic-lstm/onnxruntime/lib for the sensor"
