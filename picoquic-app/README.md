# picoquic-app — MP-QUIC agri endpoints (replaces the Go agri-sensor / agri-gateway)

C (picoquic) implementations of the sensor client and gateway server, with the **LSTM predictor
embedded in C** (no Python at runtime). Standard IETF multipath QUIC (WiFi + 4G).

| File | Role |
|---|---|
| `agri_gateway.c` | server / sensor-data sink; multipath enabled; **no ML** |
| `agri_sensor.c`  | client; mobility+RSSI model (port of the Go `main.go`), LSTM每3s tick, multipath probe, pushes JSON records |
| `CMakeLists.txt`, `build_local.sh` | build (fetch picotls+picoquic+ONNX Runtime, compile) |
| `Dockerfile`, `run_endpoint.sh` | containerized endpoints (ROLE=client/server) |

## Status — built, linked, and tested end-to-end ✅
Verified on this machine (gcc 13.3, picoquic HEAD, picotls HEAD, ONNX Runtime 1.20.1):
- both binaries compile + link against picoquic + picotls + onnxruntime + openssl;
- loopback run: the **sensor connects, runs the mobility/RSSI model + LSTM each 3 s, and pushes JSON
  records; the gateway receives them** over the QUIC connection, e.g.:
  ```
  [sensor] dist=146 rssi=-57 conn=wifi (warming up)
  [gateway] stream 0 +79 bytes: {"distance":146.0,"rssi":-57.0,"connection_type":"wifi","imminent":0}
  ```
- the LSTM fires `imminent=1` when RSSI approaches −85 (proven in `picoquic-lstm` test: −76/−80 → imminent).

## Build (host with gcc + cmake)
```bash
cd picoquic-app
./build_local.sh          # clones+builds picotls & picoquic, fetches ONNX Runtime, builds apps
```
Binaries: `build/agri_gateway`, `build/agri_sensor`.

## Quick loopback test
```bash
export LD_LIBRARY_PATH=../picoquic-lstm/onnxruntime/lib
./build/agri_gateway 4433 .deps/picoquic/certs/cert.pem .deps/picoquic/certs/key.pem &
./build/agri_sensor 127.0.0.1 4433 ../../../output/model.onnx "" "" 60
```

## In the testbed (replaces the Go endpoints)
The endpoints follow the same `ROLE=client/server` + `run_endpoint.sh` pattern as the Go ones.
Point docker-compose's `client`/`server` build at this dir and mount `output/model.onnx` at `/model`:
```yaml
  server:
    build: ./picoquic-app
    environment: [ROLE=server, PORT=4242]
  client:
    build: ./picoquic-app
    environment:
      - ROLE=client
      - PORT=4242
      - SERVER_WIFI_IP=193.167.100.100
      - SERVER_4G_IP=193.167.6.100
      - LOCAL_4G_IP=193.167.4.100
      - MODEL=/model/model.onnx
    volumes: [ ../../output:/model:ro ]
```
(The dual-path routing/interfaces are set up by the existing testbed `setup.sh`; the sensor probes the
4G path via `picoquic_probe_new_path` using `LOCAL_4G_IP`/`SERVER_4G_IP`.)

## Notes
- Client uses `picoquic_set_null_verifier` to accept the gateway's self-signed test cert.
- Periodic 3 s push is driven by the packet-loop `time_check` (`do_time_check=1`).
- The packet-level **proactive scheduler override** (prefer 4G when imminent) is the patch in
  `../picoquic-lstm/scheduler_hook.c` into picoquic's `sender.c`; this app already computes and logs
  the proactive decision each tick.
