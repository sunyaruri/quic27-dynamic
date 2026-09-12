# LSTM-Enhanced MP-QUIC Proxy Architecture

## Overview

Rebuild of the proxy-based adaptive MP-QUIC infrastructure from the 2021 paper ([DOI:10.3390/electronics10172175](https://www.mdpi.com/2079-9292/10/17/2175)), enhanced with LSTM predictive capabilities.

**Key Transformation:** Reactive (30s RTT measurement) → Predictive (LSTM forecasting 5-10s ahead)

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          LSTM-Enhanced MP-QUIC Proxy                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────┐    ┌─────────────────┐    ┌─────────────────────┐      │
│  │   Data      │───▶│   LSTM          │───▶│   Enhanced Path     │      │
│  │ Collector   │    │ Prediction      │    │   Manager           │      │
│  │ (1s interval)│   │ Service         │    │ (Uses predictions)  │      │
│  └─────────────┘    └─────────────────┘    └─────────────────────┘      │
│         │                   │                        │                   │
│         ▼                   ▼                        ▼                   │
│  ┌─────────────────────────────────────────────────────────────┐        │
│  │              Enhanced Connection Manager                     │        │
│  │  • Priority packets  → Path with best predicted RTT          │        │
│  │  • Non-priority      → Load balanced based on prediction     │        │
│  └─────────────────────────────────────────────────────────────┘        │
│                                 │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────┐        │
│  │                    MP-QUIC Core                              │        │
│  │  Path 0 (ISP0)              Path 1 (ISP1)                    │        │
│  └─────────────────────────────────────────────────────────────┘        │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Comparison: 2021 vs Enhanced

| Component | 2021 Version (Reactive) | Enhanced Version (Predictive) |
|-----------|------------------------|------------------------------|
| **RTT Measurement** | Every 30 seconds | Every 1 second + LSTM forecast 5-10s ahead |
| **Decision Trigger** | After degradation detected | Before degradation occurs |
| **Path Selection** | Current RTT values | Predicted RTT values |
| **Response Time** | Up to 30s delay | Near-instant (prediction-based) |
| **Path Switch Time** | Up to 30s | < 5s (~83% faster) |

---

## File Structure

```
my-quic-client/
├── main.go                 # Entry point (keep existing)
├── proxy/
│   ├── collector.go        # High-freq metrics collector
│   ├── predictor.go        # LSTM prediction service
│   ├── path_manager.go     # Enhanced path manager
│   ├── connection_mgr.go   # Enhanced connection manager
│   └── types.go            # Shared data structures
└── models/
    └── rtt_predictor.pt    # Trained LSTM model
```

---

## Component Specifications

### 1. Data Collector (`proxy/collector.go`)

**Purpose:** High-frequency metrics collection for LSTM training and prediction

**Data Structure:**
```go
type Metrics struct {
    Timestamp   int64
    PathID      int
    RTT         float64     // Smoothed RTT
    RTTVar      float64     // RTT variance
    MinRTT      float64     // Minimum RTT
    BytesInFlight uint64
    LossRate    float64
    Bandwidth   float64     // Estimated bandwidth
    CWND        uint64      // Congestion window
}

type MetricsCollector struct {
    mu        sync.RWMutex
    buffers   map[int]*CircularBuffer  // Per-path metrics history
    interval  time.Duration            // Collection interval (1s)
    quicConn  quic.Connection
}

// Collect metrics every 1s using quic-go's ConnectionStats
func (mc *MetricsCollector) Start(ctx context.Context)
```

**Key Features:**
- Collection interval: 1 second (vs 30s in 2021 paper)
- Per-path circular buffer (20-second history)
- Uses `quic-go ConnectionStats` API

---

### 2. LSTM Prediction Service (`proxy/predictor.go`)

**Purpose:** Forecast RTT, loss rate, and bandwidth 5-10 seconds ahead

**Data Structure:**
```go
type RTTPredictor struct {
    model      *lstm.Model      // Loaded from PyTorch export
    seqLength  int              // 20 timesteps (20s history)
    horizon    int              // 10 timesteps (10s prediction)
    inputCh    chan []Metrics   // Input from collector
    outputCh   chan Prediction  // Output to path manager
}

type Prediction struct {
    PathID        int
    PredictedRTT  []float64  // 10 values (1-10s ahead)
    PredictedLoss []float64
    PredictedBW   []float64
    Confidence    float64    // Model confidence score
}
```

**Model Architecture (PyTorch):**
```python
class RTTPredictor(nn.Module):
    def __init__(self, num_paths: int = 2, seq_length: int = 20, horizon: int = 10):
        super(RTTPredictor, self).__init__()
        self.lstm1 = nn.LSTM(input_size=5, hidden_size=128, num_layers=1,
                             batch_first=True, dropout=0.2)
        self.lstm2 = nn.LSTM(input_size=128, hidden_size=64, num_layers=1,
                             batch_first=True, dropout=0.2)
        self.dense1 = nn.Linear(64, 32)
        self.dense2 = nn.Linear(32, 16)
        self.output = nn.Linear(16, num_paths * horizon)
```

**Input Features:** `[RTT, RTTVar, MinRTT, LossRate, Bandwidth]`

---

### 3. Enhanced Path Manager (`proxy/path_manager.go`)

**Purpose:** Select optimal path based on LSTM predictions (not current RTT)

**Data Structure:**
```go
type PathManager struct {
    predictor      *RTTPredictor
    paths          map[int]*PathInfo
    decisionInterval time.Duration  // Switch decision every 5s
}

type PathInfo struct {
    PathID       int
    CurrentRTT   float64
    PredictedRTT float64  // 5-second ahead prediction
    Score        float64   // Composite score for path selection
    Available    bool
}

// SelectBestPath uses predictions instead of current RTT
func (pm *PathManager) SelectBestPath(priority bool) int {
    if priority {
        // Use 5-second ahead RTT prediction
        return pm.pathWithMinPredictedRTT()
    }
    // Non-priority: load balancing
    return pm.pathWithLowestLoad()
}
```

**Key Difference from 2021:**
- **Old:** Select path with minimum *current* RTT
- **New:** Select path with minimum *predicted* RTT (5s ahead)

---

### 4. Enhanced Connection Manager (`proxy/connection_mgr.go`)

**Purpose:** Route packets based on priority and predicted path quality

**Data Structure:**
```go
type ConnectionManager struct {
    pathManager *PathManager
    streams     map[quic.StreamID]int  // Stream → Path mapping
    priorityMap map[StreamID]bool      // Priority classification
}

func (cm *ConnectionManager) RoutePacket(pkt Packet, pathID int) error {
    if cm.isPriority(pkt) {
        bestPath := cm.pathManager.SelectBestPath(true)
        return cm.sendOnPath(pkt, bestPath)
    }
    // Non-priority: load balance
    return cm.sendOnPath(pkt, pathID)
}
```

**Routing Logic (from 2021 paper):**
- Priority packets → Path with best predicted RTT
- Non-priority packets → Load balanced based on predicted capacity

---

## Integration with Existing Setup

### Step 1: Add Metrics Collection to Current Client

Modify `/home/ross/hafid/quic27/my-quic-client/main.go`:

```go
func runStreamTest(conn *quic.Conn, streamID int, ispName string) error {
    // ... existing code ...

    // NEW: Export metrics for LSTM training
    stats := conn.Context().Value("metrics").(*MetricsCollector)
    metrics := Metrics{
        Timestamp: time.Now().Unix(),
        PathID:    getPathID(ispName),
        RTT:       getRTT(conn),  // From quic-go ConnectionStats
        RTTVar:    getRTTVar(conn),
        MinRTT:    getMinRTT(conn),
        BytesInFlight: conn.GetBytesInFlight(),
        LossRate:  getLossRate(conn),
        Bandwidth: getBandwidth(conn),
        CWND:      getCWND(conn),
    }
    stats.Record(metrics)

    return nil
}
```

### Step 2: Train LSTM Model

Generate training data using simulator scenarios:

```bash
# Generate training data with various network conditions
for loss in 0.001 0.005 0.01 0.02; do
    SCENARIO0="simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    SCENARIO1="drop-rate --rate=$loss" \
    CLIENT=my-quic-client \
    ./run.sh
done

# Train LSTM model
python3 train_lstm.py --data-dir /logs --output models/rtt_predictor.pt
```

### Step 3: Deploy Enhanced Proxy

```go
// main.go
func main() {
    // Initialize components
    collector := NewMetricsCollector(quicConn)
    predictor := NewRTTPredictor("models/rtt_predictor.pt")
    pathMgr := NewPathManager(predictor)
    connMgr := NewConnectionManager(pathMgr)

    // Start pipeline
    collector.Start(ctx)
    predictor.Start(ctx)
    pathMgr.Start(ctx)

    // Run tests
    runAllISPs()
}
```

---

## Expected Performance Improvements

| Metric | 2021 Result | Expected with LSTM | Improvement |
|--------|-------------|-------------------|-------------|
| Response Delay | ~15% better than SP-QUIC | ~30-35% better | +15-20% |
| Transmission Delay | ~20% better than SP-QUIC | ~30-35% better | +10-15% |
| Path Switch Time | Up to 30s | < 5s | ~83% faster |
| Proactive Switching | No | Yes (5-10s ahead) | New capability |

---

## Training Data Generation

### Scenarios for Data Collection

| Scenario Type | Parameters | Purpose |
|---------------|------------|---------|
| **Variable Delay** | `--delay=10ms` to `--delay=200ms` | RTT prediction training |
| **Packet Loss** | `drop-rate --rate=0.001` to `0.05` | Loss prediction training |
| **Bandwidth** | `--bandwidth=1Mbps` to `100Mbps` | BW prediction training |
| **Combined** | Delay + Loss + BW variations | Realistic conditions |

### Data Collection Command

```bash
# Automated data collection script
for delay in 20ms 50ms 100ms 150ms; do
  for loss in 0.001 0.005 0.01 0.02 0.05; do
    for bw in 1Mbps 5Mbps 10Mbps 50Mbps; do
      SCENARIO0="simple-p2p --delay=$delay --bandwidth=$bw --queue=10" \
      SCENARIO1="drop-rate --rate=$loss" \
      CLIENT=my-quic-client \
      ./run.sh
    done
  done
done
```

---

## Reference

- **Original Paper:** "Proxy-Based Adaptive Transmission of MP-QUIC in Internet-of-Things Environment"
- **DOI:** [10.3390/electronics10172175](https://www.mdpi.com/2079-9292/10/17/2175)
- **Year:** 2021
- **Authors:** Hafidh et al.
