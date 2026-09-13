# picoquic-app — MP-QUIC agri endpoints

C (picoquic) implementations of the sensor client and gateway server, with the **LSTM predictor
embedded in C** (no Python at runtime). Standard IETF multipath QUIC (WiFi + 4G).

| File | Role |
|---|---|
| `agri_gateway.c` | server / sensor-data sink; multipath enabled; **no ML** |
| `agri_sensor.c`  | client; mobility + RSSI model, LSTM every 3 s tick, 4G path probe, pushes JSON records |
| `picoquic-patch/` | full-file overrides of `paths.c`, `picoquic.h`, `picoquic_internal.h` (picoquic `c6ae40c`): the LSTM-weighted scheduler |
| `CMakeLists.txt` | builds the apps against picoquic + picotls + ONNX Runtime |
| `Dockerfile`, `run_endpoint.sh`, `setup.sh` | containerized endpoints (`ROLE=client/server`) and dual-path routing |

## Build

Only through Docker; the build context is the repo root because the image also copies
`picoquic-lstm/`:

```bash
docker compose build server client   # image picoquic-agri:local
```

## In the testbed

`docker-compose.yml` already uses this image for `client` and `server` and mounts `./model` at
`/model`. See `CLAUDE.md` for the environment variables and how to run it.

## Notes
- Client uses `picoquic_set_null_verifier` to accept the gateway's self-signed test cert.
- Periodic 3 s push is driven by the packet-loop `time_check` (`do_time_check=1`).
