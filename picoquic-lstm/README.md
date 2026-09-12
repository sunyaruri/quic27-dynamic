# picoquic-lstm — edge LSTM predictor in C (ONNX Runtime C API)

Runs your trained `model.onnx` from **C**, with **no Python at runtime**. It derives the 10 training
features from raw RSSI/distance (1:1 port of the awk extractor / `predict_server.py`, verified 99.6%
feature parity) and predicts WiFi↔4G handover 3–12 s ahead. Drop it into picoquic's multipath
scheduler to make path selection **proactive**.

## Files
| File | Purpose |
|---|---|
| `lstm_predictor.h/.c` | feature derivation + rolling window + ONNX inference (the core, reusable in picoquic) |
| `test_predictor.c` | standalone check it reproduces the Python reference |
| `scheduler_hook.c` | reference patch: where/how to call it in picoquic's send path |
| `CMakeLists.txt`, `build.sh` | build (downloads ONNX Runtime C lib) |

## Build & verify (on a host with gcc/clang + cmake; Linux x86_64)
```bash
cd picoquic-lstm
MODEL=../../../output/model.onnx ./build.sh
```
`build.sh` downloads ONNX Runtime, builds, and runs `test_predictor`.

### Expected output (must match the Python reference, threshold 0.75)
The test feeds a tractor moving away (RSSI −40→−92). After the 10-step window fills, you should see
**imminent=1 fire BEFORE the −85 handover threshold**, then drop once past it:
```
rssi= -76 dist=245 -> prob=0.998 imminent=1
rssi= -80 dist=270 -> prob=0.984 imminent=1
rssi= -84 dist=295 -> prob=0.405 imminent=0
rssi= -88 dist=320 -> prob=0.000 imminent=0
rssi= -92 dist=345 -> prob=0.000 imminent=0
```
If your C numbers match these, the C port is correct (same as `predict_server.py`).

## Integrate into picoquic
1. Add `lstm_predictor.c` to the picoquic **client** target (link `onnxruntime` + `m`).
2. At connection setup: `ctx->lstm = lstm_init("/model/model.onnx", 0.75, -85.0);`  (free at close).
3. In the multipath send path (`picoquic/sender.c`), call `lstm_choose_path(...)` from
   `scheduler_hook.c`: if it returns the 4G path index, send on 4G (proactive override);
   otherwise fall back to the stock minRTT scheduler (the reactive baseline).
4. Feed `lstm_update_and_predict` once per ~3 s tick with the current RSSI/distance
   (testbed signal model, or `nl80211` RSSI on real hardware). Cadence must stay ~3 s (training cadence).

## Experiment (reactive vs predictive)
Compile-time/env switch the override on/off → run the testbed twice (stock minRTT = baseline,
predictive = proposed) and compare handover latency, packets lost during handover, throughput
recovery, and lead-time.

## Notes
- **Standardization is baked into `model.onnx`** → C feeds raw features (no scaling needed).
- The **server** stays a stock picoquic multipath server (no ML, no Python). Prediction is client-side
  (uplink). See `docs/PICOQUIC_PREDICTIVE_SCHEDULER.md`.
- ONNX Runtime version is pinned in `build.sh` (`ORT_VER`); input name `window`, output `probability`
  match the export in `train.py`.
