#!/usr/bin/env bash
# Build the C LSTM predictor + standalone test. Downloads the ONNX Runtime C library.
# Run on a host with gcc/clang + cmake (e.g. your Docker build host). Linux x86_64.
set -e
cd "$(dirname "$0")"

ORT_VER="${ORT_VER:-1.20.1}"
ORT_DIR="onnxruntime"
PKG="onnxruntime-linux-x64-${ORT_VER}"

if [ ! -d "$ORT_DIR" ]; then
  echo "[1/3] downloading ONNX Runtime ${ORT_VER} (C lib)..."
  curl -L -o ort.tgz "https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VER}/${PKG}.tgz"
  tar xzf ort.tgz && mv "$PKG" "$ORT_DIR" && rm ort.tgz
fi

echo "[2/3] cmake build..."
cmake -S . -B build -DORT_ROOT="$PWD/$ORT_DIR" >/dev/null
cmake --build build -j

echo "[3/3] test (expects model.onnx)..."
MODEL="${MODEL:-../../../output/model.onnx}"   # path to your trained model
export LD_LIBRARY_PATH="$PWD/$ORT_DIR/lib:$LD_LIBRARY_PATH"
echo "running: ./build/test_predictor $MODEL 0.75 -85"
./build/test_predictor "$MODEL" 0.75 -85
