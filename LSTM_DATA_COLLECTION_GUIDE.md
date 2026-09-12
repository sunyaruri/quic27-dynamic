# LSTM Training Data Collection Guide

Complete setup for collecting WiFi signal data to train the predictive handover LSTM model.

---

## File Structure

```
quic27/
├── sim/scenarios/agriculture-handover/
│   ├── agriculture-handover.cc      # Main NS-3 scenario
│   ├── signal-monitor.h/.cc         # Signal monitoring & data logging
│   └── agriculture-error-model.h/.cc # WiFi/4G link control
│
├── agri-sensor/                      # QUIC client (dual-ISP)
│   ├── main.go
│   └── Dockerfile
│
├── agri-gateway/                     # QUIC server
│   ├── main.go
│   └── Dockerfile
│
├── analysis/
│   └── analyze_training_data.py      # Validate & analyze collected data
│
├── test-agriculture.sh               # Single test run
├── collect-lstm-data.sh              # Batch data collection (300+ runs)
└── logs/lstm-data/                   # Output directory for training data
```

---

## Training Data Format

### CSV Columns (100ms sampling rate)

| Column | Description | Unit | Range |
|--------|-------------|------|-------|
| `timestamp` | Simulation time | seconds | 0 - 300 |
| `distance` | Distance from WiFi AP | meters | 0 - 1500 |
| `rssi` | Signal strength | dBm | -95 to -35 |
| `rssi_trend` | Rate of RSSI change | dB/s | -5 to 0 |
| `packet_loss_rate` | Estimated loss | 0-1 | 0 - 0.8 |
| `throughput` | Estimated throughput | Mbps | 0 - 50 |
| `handover` | Handover occurred | 0/1 | 0 or 1 |

### Sample Data
```
timestamp,distance,rssi,rssi_trend,packet_loss_rate,throughput,handover
10.0,50.0,-52.3,-0.2,0.0,48.5,0
10.1,50.5,-52.8,-0.3,0.0,48.2,0
...
89.5,447.5,-84.2,-1.2,0.15,12.3,0
89.6,448.0,-85.1,-1.1,0.25,8.7,1  <-- Handover!
```

---

## Usage

### Option 1: Single Test Run
```bash
cd /home/ross/hafid/research26/quic27

# Signal-based mode (generates LSTM training data)
MODE=signal ./test-agriculture.sh

# With custom parameters
MODE=signal \
  RSSI_THRESHOLD=-82 \
  SPEED=8 \
  PATH_LOSS=3.0 \
  SIM_TIME=300 \
  ./test-agriculture.sh
```

### Option 2: Batch Data Collection (Recommended for LSTM)
```bash
cd /home/ross/hafid/research26/quic27
./collect-lstm-data.sh
```

This runs **300+ simulations** with varying:
- **Speeds**: 3, 5, 8, 10, 15 m/s
- **Path loss**: 2.5, 3.0, 3.5, 4.0 (different environments)
- **RSSI thresholds**: -80, -82, -85, -88, -90 dBm
- **Sim times**: 180, 240, 300 seconds

Output: `logs/lstm-data/lstm_training_merged.csv`

---

## Parameter Matrix

| Parameter | Values | Effect on Training |
|-----------|--------|-------------------|
| `SPEED` | 3-15 m/s | Faster = steeper RSSI decline |
| `PATH_LOSS` | 2.5-4.0 | Higher = faster signal degradation |
| `RSSI_THRESHOLD` | -80 to -90 dBm | Handover trigger point |
| `SIM_TIME` | 180-300s | Total samples per run |

---

## Data Validation

After collection, validate the training data:

```bash
# Analyze single file
python3 analysis/analyze_training_data.py \
  --input logs/lstm-data/training_signal.csv \
  --output analysis/results.json

# Analyze merged dataset
python3 analysis/analyze_training_data.py \
  --input logs/lstm-data/lstm_training_merged.csv \
  --output analysis/merged_stats.json
```

### Validation Output
```
LSTM Training Readiness:
   READY for training
   Window size: 10
   Possible sequences: 2991
   Avg sampling interval: 100.0 ms
```

---

## Output Paths

| File | Path | Description |
|------|------|-------------|
| Training data | `logs/lstm-data/train_*.csv` | Individual runs |
| Merged data | `logs/lstm-data/lstm_training_merged.csv` | Complete dataset |
| Client logs | `logs/agri-sensor/sensor.log` | QUIC client output |
| Server logs | `logs/agri-gateway/gateway.log` | QUIC server output |
| Analysis | `analysis/results.json` | Statistics |

---

## Expected Dataset Size

| Configuration | Samples per Run | Total Runs | Total Samples |
|---------------|-----------------|------------|---------------|
| Single test | ~3,000 | 1 | 3,000 |
| Batch collection | ~3,000 | 300 | ~900,000 |

With **900K samples** and **10-sample LSTM windows**, this yields ~90,000 training sequences.

---

## Next Steps After Data Collection

1. **Validate data quality**: Run analysis script
2. **Train LSTM model**: Use merged CSV to train predictor
3. **Integrate prediction**: Add LSTM to scenario for proactive handover
4. **Evaluate**: Compare predictive vs reactive handover

---

## Quick Start Commands

```bash
# 1. Go to directory
cd /home/ross/hafid/research26/quic27

# 2. Run single test (5 minutes)
MODE=signal ./test-agriculture.sh

# 3. Check output
ls -lh logs/lstm-data/
head logs/lstm-data/training_signal.csv

# 4. Validate data
python3 analysis/analyze_training_data.py \
  --input logs/lstm-data/training_signal.csv

# 5. (Optional) Run full batch collection (~hours)
# ./collect-lstm-data.sh
```

---

## Technical Details

### Signal Model
```
RSSI(d) = RSSI_0 - 10*n*log10(d) + multipath_fading
```
- `RSSI_0`: -35 dBm at 1 meter
- `n`: Path loss exponent (2.5-4.0)
- Multipath: ±2 dB sinusoidal variation

### Handover Detection
Signal-based: Triggered when `RSSI < threshold` (default -85 dBm)
Time-based: Triggered at fixed time (for baseline comparison)

### Sampling
- Frequency: 10 Hz (every 100ms)
- Duration: 180-300 seconds per run
- Features: 6 continuous + 1 binary label

---

**Status**: Ready for data collection ✅
