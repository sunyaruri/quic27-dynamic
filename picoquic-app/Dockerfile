# Builds the picoquic MP-QUIC agri endpoints (agri_gateway + agri_sensor with LSTM).
# Two-stage: build picotls+picoquic+apps, then a slim runtime image.
# ROLE (client|server) is read at runtime by run_endpoint.sh (mirrors the Go endpoints).
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake git ca-certificates libssl-dev pkg-config curl && rm -rf /var/lib/apt/lists/*
WORKDIR /src
# deps
RUN git clone --depth 1 https://github.com/h2o/picotls.git && \
    cd picotls && git submodule update --init --recursive && cmake . && make -j"$(nproc)"
# picoquic: pin to the vendored commit and apply the custom LSTM-weighted multipath scheduler patch
COPY picoquic-app/picoquic-patch /src/picoquic-patch
RUN git clone https://github.com/private-octopus/picoquic.git && \
    cd picoquic && git checkout c6ae40c73d0e5dd54c02e90839ab75c4303ae733 && \
    cp /src/picoquic-patch/picoquic_internal.h /src/picoquic-patch/picoquic.h /src/picoquic-patch/paths.c picoquic/ && \
    cmake . && make -j"$(nproc)"
ARG ORT_VER=1.20.1
RUN curl -L -o ort.tgz "https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VER}/onnxruntime-linux-x64-${ORT_VER}.tgz" && \
    tar xzf ort.tgz && mv "onnxruntime-linux-x64-${ORT_VER}" /opt/onnxruntime && rm ort.tgz
# app sources. BUILD CONTEXT MUST BE the quic27-dynamic root (so picoquic-lstm is available):
#   docker build -f picoquic-app/Dockerfile .
COPY picoquic-app /src/app
COPY picoquic-lstm /src/picoquic-lstm
RUN rm -rf /src/app/build /src/app/.deps /src/picoquic-lstm/build /src/picoquic-lstm/onnxruntime && \
    cmake -S /src/app -B /src/app/build \
      -DPICOQUIC_ROOT=/src/picoquic -DPICOTLS_ROOT=/src/picotls -DORT_ROOT=/opt/onnxruntime && \
    cmake --build /src/app/build -j"$(nproc)"

FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 iproute2 iputils-ping ethtool ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/app/build/agri_gateway /usr/local/bin/agri_gateway
COPY --from=build /src/app/build/agri_sensor  /usr/local/bin/agri_sensor
COPY --from=build /opt/onnxruntime/lib/libonnxruntime.so* /usr/local/lib/
COPY --from=build /src/picoquic/certs/cert.pem /certs/cert.pem
COPY --from=build /src/picoquic/certs/key.pem  /certs/key.pem
COPY picoquic-app/run_endpoint.sh /run_endpoint.sh
COPY picoquic-app/setup.sh /setup.sh
RUN ldconfig && chmod +x /run_endpoint.sh /setup.sh
ENV MODEL=/model/model.onnx
ENTRYPOINT ["/run_endpoint.sh"]
