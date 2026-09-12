# Agriculture Handover GUI Integration

## Overview
The agriculture-handover scenario has been integrated into the QUIC Simulator Web Panel GUI.

## Changes Made

### 1. HTML (index.html)
- **Added** `agriculture-handover` to scenario dropdown
- **Added** LSTM Training Data panel (visible only for agriculture scenario)

### 2. JavaScript (app.js)
- **Added** scenario configuration for `agriculture-handover`:
  - WiFi parameters (delay, bandwidth, queue)
  - 4G parameters (cellular-delay, cellular-bw)
  - Handover settings (signal-based, rssi-threshold, cutoff)
  - Mobility settings (speed, path-loss)
  - Simulation time
- **Added** agriculture-specific default values
- **Added** LSTM panel toggle logic (show/hide based on scenario selection)

### 3. CSS (style.css)
- **Added** `.lstm-panel` styling
- **Added** `.lstm-status` grid layout
- **Added** status item and info box styles

### 4. Python Backend (app.py)
- **Added** `/api/lstm/status` - Get training data collection status
- **Added** `/api/lstm/download/{filename}` - Download training data CSV
- **Added** `/api/lstm/analyze` - Run analysis on training data

## Usage

### Start Web Panel
```bash
cd /home/ross/hafid/research26/quic27/web-panel
python3 app.py
```

### Access GUI
Open browser: `http://localhost:8080`

### Run Agriculture Simulation
1. Login with password (default: `quic123`)
2. Select **"🏆 Agriculture Handover (WiFi→4G)"** from scenario dropdown
3. Configure parameters:
   - WiFi: 50Mbps, 2ms delay
   - 4G: 10Mbps, 50ms delay
   - RSSI threshold: -85 dBm
   - Tractor speed: 5 m/s
4. Click **"Start Simulation"**
5. LSTM panel shows training data status

### View Training Data
After simulation completes:
1. Check LSTM panel for sample count and handover events
2. Click **"Download Training Data"** to get CSV
3. Click **"Analyze Data"** to validate for LSTM training

## Training Data Format
```csv
timestamp,distance,rssi,rssi_trend,packet_loss_rate,throughput,handover
0.1,0.5,-35.2,-0.1,0.0,50.0,0
0.2,1.0,-38.5,-0.3,0.0,48.2,0
...
89.5,447.5,-84.2,-1.2,0.15,12.3,0
89.6,448.0,-85.1,-1.1,0.25,8.7,1
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/lstm/status` | GET | Get collection status, sample count, handover events |
| `/api/lstm/download/{filename}` | GET | Download training data CSV file |
| `/api/lstm/analyze` | POST | Run analysis script on training data |

## File Locations
- Web Panel: `/quic27/web-panel/`
- Training Data: `/quic27/logs/lstm-data/`
- Analysis Script: `/quic27/analysis/analyze_training_data.py`

## Status: ✅ Complete
