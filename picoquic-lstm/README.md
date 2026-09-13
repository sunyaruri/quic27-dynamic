# picoquic-lstm — edge LSTM predictor in C (ONNX Runtime C API)

Runs `model.onnx` from **C**, with **no Python at runtime**. It derives the 10 training features
from raw RSSI/distance (1:1 port of `ClientState` in `predictor/predict_server.py`) and predicts an
imminent WiFi→4G handover.

## Files
| File | Purpose |
|---|---|
| `lstm_predictor.h/.c` | feature derivation + rolling window + ONNX inference, linked into `agri_sensor` |
| `train.py` | trains the provisional model from `vm4-csv*/lstm_enhanced.csv`, exports `model/model.onnx` |
| `test_predictor.c` | standalone check on a degrading-RSSI scenario |
| `CMakeLists.txt`, `build.sh` | standalone build of `test_predictor` (downloads ONNX Runtime) |

## Model contract
- input `window`: float32 `[N, 10, 10]`, raw features in `compute_features()` order;
  standardization is inside the graph
- output `probability`: float32 `[N]`
- `agri_sensor.c` hard-codes threshold 0.75 and RSSI threshold −85 dBm

## Train
```bash
pip install torch onnx onnxruntime numpy
python picoquic-lstm/train.py
```
The current model is provisional: trained on `vm4-csv1..4`, validated on `vm4-csv5`. The label
`handover_imminent` is a deterministic function of the current row, so high validation scores do
not prove predictive skill.

## Verify (Linux x86_64)
```bash
cd picoquic-lstm
MODEL=../model/model.onnx ./build.sh
```
`build.sh` downloads ONNX Runtime, builds, and runs `test_predictor`. A Python replay of the same
scenario with the provisional model gives `imminent=1` at RSSI −76/−80/−84 and `0` at −88/−92.
