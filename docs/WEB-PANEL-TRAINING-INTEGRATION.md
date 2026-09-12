# Web-Panel Training Data Collection Integration

## Overview

This document describes the integration of 37 training data collection scenarios into the existing web-panel for automated LSTM training data generation.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Web-Panel Training Mode                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐    ┌───────────────┐    ┌─────────────────────┐     │
│  │  Training    │───▶│   Batch API   │───▶│  Scenario Runner    │     │
│  │  Scenarios   │    │   /batch/*    │    │  (Sequential)       │     │
│  │  (37 total)  │    │               │    │                     │     │
│  └──────────────┘    └───────────────┘    └─────────────────────┘     │
│         │                   │                        │                  │
│         ▼                   ▼                        ▼                  │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                    Metrics Collector                            │   │
│  │  • RTT, RTT Var, Min RTT                                        │   │
│  │  • Bytes In Flight, Loss Rate                                   │   │
│  │  • Bandwidth, CWND                                              │   │
│  │  • Save to /data/metrics_*.csv                                   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                 │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                    Output Dashboard                             │   │
│  │  • Batch Progress Bar                                           │   │
│  │  • Current Scenario Display                                     │   │
│  │  • Collected Data Summary                                        │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Training Scenario Categories

### 1. Delay Variation (8 scenarios)
- D001: 20ms delay (both paths)
- D002: 50ms delay (both paths)
- D003: 100ms delay (both paths)
- D004: Asymmetric 20ms/100ms
- D005: Asymmetric 100ms/20ms
- D006: Extreme asymmetric 200ms/50ms
- D007: 150ms delay (both paths)
- D008: Mixed 30ms/80ms

### 2. Packet Loss (8 scenarios)
- L001: 0.1% loss (both paths)
- L002: 0.5% loss (both paths)
- L003: 1% loss (both paths)
- L004: 2% loss (both paths)
- L005: Asymmetric loss 0.1%/2%
- L006: Reverse asymmetric 2%/0.1%
- L007: Extreme asymmetric 5%/0.1%
- L008: Near-ideal 0.01%

### 3. Bandwidth Variation (8 scenarios)
- B001: 1 Mbps (both paths)
- B002: 5 Mbps (both paths)
- B003: 10 Mbps (both paths)
- B004: 50 Mbps (both paths)
- B005: 100 Mbps (both paths)
- B006: Asymmetric 1Mbps/100Mbps
- B007: Reverse asymmetric 10Mbps/1Mbps
- B008: Mixed 5Mbps/50Mbps

### 4. Combined Realistic (8 scenarios)
- C001: 4G vs WiFi (50ms/10Mbps vs 100ms/5Mbps)
- C002: Fiber vs 4G (30ms/50Mbps/0.01% vs 80ms/10Mbps/1%)
- C003: Poor both paths (100ms/5Mbps vs 50ms/5Mbps)
- C004: Excellent vs terrible (20ms/100Mbps vs 150ms/1Mbps)
- C005: Degraded symmetric (80ms/10Mbps both)
- C006: Good symmetric (40ms/25Mbps vs 60ms/25Mbps)
- C007: Satellite vs fiber (200ms/2Mbps vs 50ms/50Mbps)
- C008: Sudden degradation (50ms/10Mbps vs 50ms/10Mbps/2%)

### 5. Dynamic Changes (5 scenarios)
- DY001: Delay ramp 20ms → 200ms
- DY002: Loss spike 0.1% → 5% → 0.1%
- DY003: Bandwidth fluctuation 1 ↔ 100 Mbps
- DY004: Random walk all parameters
- DY005: Step changes every 2 minutes

---

## Backend API Changes

### New Endpoints

#### 1. GET `/api/scenarios` - Enhanced
Returns all available scenarios including training scenarios.

**Response Structure:**
```json
{
  "scenarios": {
    "training": {
      "delay_variation": [
        {
          "id": "D001",
          "name": "D001 - 20ms delay",
          "scenario0": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
          "scenario1": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
          "scenario2": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
          "duration": "5m",
          "category": "delay_variation"
        },
        ...
      ],
      "packet_loss": [...],
      "bandwidth": [...],
      "combined": [...],
      "dynamic": [...]
    },
    "quick": [
      // Existing 5 quick scenarios
    ]
  }
}
```

#### 2. POST `/api/batch/start` - Start Batch Run
Start a batch execution of selected scenarios.

**Request:**
```json
{
  "scenarios": [
    {
      "id": "D001",
      "name": "D001 - 20ms delay",
      "scenario0": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
      "scenario1": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
      "scenario2": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10"
    },
    ...
  ],
  "duration_per_scenario": "5m",
  "collect_metrics": true,
  "output_dir": "/data"
}
```

**Response:**
```json
{
  "success": true,
  "batch_id": "uuid-string",
  "total_scenarios": 37
}
```

#### 3. GET `/api/batch/status/{batch_id}` - Get Batch Status
Get current status of a running batch job.

**Response:**
```json
{
  "id": "uuid-string",
  "status": "running",
  "total": 37,
  "completed": 5,
  "current_scenario": "L001 - 0.1% loss",
  "started_at": "2024-01-18T10:30:00",
  "results": [
    {
      "scenario": "D001 - 20ms delay",
      "status": "completed",
      "metrics_file": "/data/metrics_uuid_D001_20240118_103000.csv"
    },
    ...
  ]
}
```

#### 4. POST `/api/batch/stop/{batch_id}` - Stop Batch Run
Stop a running batch job.

**Response:**
```json
{
  "success": true,
  "message": "Batch job stopped",
  "completed": 5,
  "total": 37
}
```

---

## Frontend Changes

### New UI Components

#### 1. Training Data Collection Section
Located below existing controls, contains:
- Scenario category tabs (Delay, Loss, Bandwidth, Combined, Dynamic)
- Scenario selection checkboxes
- Select All/Deselect All buttons per category
- Selected scenario counter

#### 2. Batch Controls
- Duration selector (5m, 10m, 15m per scenario)
- Metrics collection checkbox
- Start Batch Run button
- Stop Batch Run button (active during run)

#### 3. Progress Modal
- Progress bar (0-100%)
- Current scenario display
- Completed/Total counter
- Stop button
- Estimated time remaining

---

## Data Collection Format

### CSV Output

**File Naming:** `metrics_{batch_id}_{scenario_id}_{timestamp}.csv`

**Columns:**
```csv
session_id,timestamp,path_id,rtt,rtt_var,min_rtt,bytes_in_flight,loss_rate,bandwidth,cwnd,packets_sent,packets_received,packets_lost,scenario_label
batch_123,1705585200,0,52.3,2.1,48.5,15000,0.002,9500000,25000,1000,998,2,D001_delay_20ms
batch_123,1705585201,0,53.1,2.3,48.5,18000,0.002,9600000,28000,2000,1997,3,D001_delay_20ms
...
```

**Metrics Collected:**
| Metric | Description | Source |
|--------|-------------|--------|
| session_id | Batch run identifier | Generated |
| timestamp | Unix timestamp | System |
| path_id | Network path (0=ISP0, 1=ISP1) | Config |
| rtt | Smoothed RTT (ms) | quic-go ConnectionStats |
| rtt_var | RTT variance (ms) | quic-go ConnectionStats |
| min_rtt | Minimum RTT (ms) | quic-go ConnectionStats |
| bytes_in_flight | Unacknowledged bytes | quic-go Connection |
| loss_rate | Packet loss rate | Calculated |
| bandwidth | Estimated bandwidth (bps) | Calculated |
| cwnd | Congestion window | quic-go CC |
| packets_sent | Total packets sent | quic-go ConnectionStats |
| packets_received | Total packets received | quic-go ConnectionStats |
| packets_lost | Total packets lost | quic-go ConnectionStats |
| scenario_label | Scenario identifier | Config |

---

## Usage Workflow

### 1. Manual Scenario Selection
```
1. Open web-panel at http://localhost:8080
2. Login with password
3. Navigate to "Training Data Collection" section
4. Select scenario category tab
5. Check desired scenarios (or use Select All)
6. Set duration per scenario (default: 5 minutes)
7. Ensure "Collect metrics" is checked
8. Click "Start Batch Run"
9. Monitor progress in modal
10. View collected data in /data/
```

### 2. Full Training Collection (All 37 scenarios)
```
Estimated Time: 3.5 hours (37 × 5-10 minutes)
Expected Output: ~141,000 data points

1. Click "Select All" in each category (37 total)
2. Set duration: 5m per scenario
3. Start batch
4. Results in /data/metrics_*.csv
```

### 3. Quick Test (5 scenarios)
```
Estimated Time: 25 minutes

1. Select one scenario from each category:
   - D001 (delay)
   - L001 (loss)
   - B001 (bandwidth)
   - C001 (combined)
   - DY001 (dynamic)
2. Set duration: 5m
3. Start batch
```

---

## Implementation Files

### Backend (`web-panel/app.py`)

**Section 1: Training Scenarios Data Structure**
```python
TRAINING_SCENARIOS = {
    "delay_variation": [
        {"id": "D001", "name": "D001 - 20ms delay",
         "scenario0": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
         "scenario1": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10",
         "scenario2": "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10"},
        # ... 7 more
    ],
    "packet_loss": [
        # 8 scenarios
    ],
    "bandwidth": [
        # 8 scenarios
    ],
    "combined": [
        # 8 scenarios
    ],
    "dynamic": [
        # 5 scenarios (requires special handling)
    ]
}
```

**Section 2: Batch Execution State**
```python
batch_jobs: Dict[str, Dict[str, Any]] = {}
```

**Section 3: Batch Endpoints**
- `/api/batch/start` - Initialize and run batch
- `/api/batch/status/{batch_id}` - Query status
- `/api/batch/stop/{batch_id}` - Stop running batch
- `/api/batch/download/{batch_id}` - Download all metrics (optional)

**Section 4: Background Task**
```python
async def run_batch_scenarios(batch_id: str, request: BatchRunRequest):
    """Sequential execution of scenarios with metrics collection"""
```

### Frontend (`web-panel/static/app.js`)

**Section 1: State Management**
```javascript
const batchState = {
    selectedScenarios: new Set(),
    runningBatch: null,
    pollInterval: null
};
```

**Section 2: Scenario Selection**
```javascript
function renderTrainingScenarios()
function toggleScenarioSelection(scenarioId)
function selectAllInCategory(category)
function deselectAllInCategory(category)
```

**Section 3: Batch Execution**
```javascript
async function startBatchRun()
async function stopBatchRun()
function showBatchProgress()
function renderBatchProgress()
function startBatchPolling()
function checkBatchCompletion()
```

### UI (`web-panel/static/index.html`)

**Section: Training Data Collection**
```html
<section id="training-section" class="panel-section">
    <!-- Category Tabs -->
    <!-- Scenario Lists -->
    <!-- Batch Controls -->
    <!-- Progress Modal -->
</section>
```

### Styles (`web-panel/static/style.css`)

**New CSS Classes:**
- `.training-scenarios`
- `.scenario-category`
- `.scenario-item`
- `.batch-controls`
- `.progress-bar-container`
- `.progress-bar`

---

## Configuration

### Environment Variables (`.env`)
```bash
# Existing
WEB_PANEL_PASSWORD=quic123
WEB_PANEL_PORT=8080

# New
BATCH_DEFAULT_DURATION=5m
BATCH_MAX_CONCURRENT=1
METRICS_OUTPUT_DIR=/data
METRICS_COLLECTION_INTERVAL=1s
```

### Docker Compose Volumes
```yaml
volumes:
  - ./data:/data          # Metrics output
  - ./logs:/logs          # Container logs
```

---

## Verification Checklist

Before implementation:

- [ ] Web-panel is running and accessible
- [ ] Docker service is active
- [ ] `/data` directory exists and is writable
- [ ] Client container has metrics collection capability
- [ ] quic-go ConnectionStats API is accessible

After implementation:

- [ ] Training scenarios appear in UI
- [ ] Batch start API returns batch_id
- [ ] Progress updates every 2 seconds
- [ ] Metrics files are created in /data/
- [ ] Batch stop terminates current scenario
- [ ] Multiple batches can run sequentially
- [ ] CSV format matches specification

---

## Troubleshooting

### Issue: Batch hangs on first scenario
**Solution:** Check client container is starting properly, verify wait-for-it script

### Issue: No metrics files created
**Solution:** Verify metrics collection is enabled in client, check /data permissions

### Issue: Progress bar not updating
**Solution:** Check batch status API is returning data, verify polling interval

### Issue: Scenario fails mid-batch
**Solution:** Check logs for container errors, verify scenario syntax is correct

---

## Future Enhancements

1. **Concurrent Scenario Execution:** Run multiple scenarios in parallel (with isolated containers)
2. **Real-time Metrics Visualization:** Live charts of RTT/loss/bandwidth during collection
3. **Auto-preprocessing:** Automatically normalize and prepare data for training
4. **Schedule Batches:** Cron-like scheduling for overnight data collection
5. **Cloud Storage:** Upload metrics to S3/GCS automatically
6. **Dataset Versioning:** Track training data versions and metadata

---

## References

- Training Data Collection Plan: `/home/ross/hafid/quic27/docs/TRAINING-DATA-COLLECTION.md`
- LSTM Proxy Enhancement: `/home/ross/hafid/quic27/docs/LSTM-PROXY-ENHANCEMENT.md`
- Web-Panel Code: `/home/ross/hafid/quic27/web-panel/`
