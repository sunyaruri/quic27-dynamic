# AI-Driven MP-QUIC: Data Generation Strategy

**Problem**: How to train LSTM models for MP-QUIC when starting with zero data?

**Solution**: Multi-phase data collection using simulator, synthetic generation, and online learning.

---

## Table of Contents

1. [Strategy Overview](#strategy-overview)
2. [Strategy 1: Simulator Data Generation](#strategy-1-simulator-data-generation-recommended)
3. [Strategy 2: Synthetic Data Generation](#strategy-2-synthetic-data-generation)
4. [Strategy 3: Transfer Learning](#strategy-3-transfer-learning-from-public-datasets)
5. [Strategy 4: Online Learning](#strategy-4-online-learning)
6. [Data Collection Pipeline](#data-collection-pipeline)
7. [Quick Start Guide](#quick-start-guide)

---

## Strategy Overview

```
Phase 1: Synthetic Data (Week 1)
    ├─ Generate 1000 traces using network models
    ├─ Cover parameter space (delay, bandwidth, loss)
    └─ Train initial LSTM model

Phase 2: Simulator Data (Week 2-4)
    ├─ Run automated scenarios (100+ combinations)
    ├─ Collect real metrics from simulator
    └─ Fine-tune LSTM on real data

Phase 3: Online Learning (Week 5+)
    ├─ Deploy model with data collection
    ├─ Continuously collect real traffic
    └─ Retrain weekly with new data
```

---

## Strategy 1: Simulator Data Generation (Recommended)

Your **multi-ISP simulator is perfect for data generation**. You have full control over network conditions.

### Step 1: Design Data Collection Scenarios

Create diverse network conditions to cover the state space.

**Example scenarios file** (`scenarios/training-scenarios.csv`):

```csv
scenario,delay0,bandwidth0,loss0,delay1,bandwidth1,loss1,duration
low_latency_both,50ms,100Mbps,0.001,50ms,100Mbps,0.001,300s
asymmetric_good_bad,50ms,100Mbps,0.001,200ms,10Mbps,0.05,300s
congested_path0,200ms,10Mbps,0.05,50ms,100Mbps,0.001,300s
congested_path1,50ms,100Mbps,0.001,200ms,10Mbps,0.05,300s
both_congested,200ms,10Mbps,0.05,200ms,10Mbps,0.05,300s
lossy_path0,50ms,100Mbps,0.1,50ms,100Mbps,0.001,300s
variable_bandwidth,100ms,50Mbps,0.01,100ms,50Mbps,0.01,300s
high_latency_both,300ms,10Mbps,0.01,300ms,10Mbps,0.01,300s
```

Generate 50-100 combinations covering:
- **Delay**: 10ms - 500ms
- **Bandwidth**: 1Mbps - 1Gbps
- **Loss Rate**: 0% - 10%
- **Queue Sizes**: 10 - 1000 packets

### Step 2: Build Data Collection Agent

Create a **metrics collector** that logs all relevant data during simulation runs.

**File**: `telemetry/collector.go`

```go
package telemetry

import (
    "encoding/json"
    "os"
    "time"
)

// PathMetrics represents network path measurements at a point in time
type PathMetrics struct {
    Timestamp   time.Time `json:"timestamp"`
    PathID      int       `json:"path_id"`
    RTT         float64   `json:"rtt"`          // milliseconds
    RTTVar      float64   `json:"rtt_var"`      // RTT variance
    Bandwidth   float64   `json:"bandwidth"`    // Mbps
    LossRate    float64   `json:"loss"`         // 0-1
    Throughput  float64   `json:"throughput"`   // Mbps
    SentPackets int64     `json:"sent_packets"`
    LostPackets int64     `json:"lost_packets"`
    BufferSize  int       `json:"buffer_bytes"` // bytes
}

// DataCollector records metrics to a file
type DataCollector struct {
    file       *os.File
    encoder    *json.Encoder
    bufferSize int
}

// NewDataCollector creates a new collector that writes to the specified file
func NewDataCollector(filename string) (*DataCollector, error) {
    f, err := os.Create(filename)
    if err != nil {
        return nil, err
    }
    return &DataCollector{
        file:    f,
        encoder: json.NewEncoder(f),
    }, nil
}

// Record saves a metrics snapshot
func (dc *DataCollector) Record(metrics PathMetrics) error {
    return dc.encoder.Encode(metrics)
}

// Close flushes and closes the output file
func (dc *DataCollector) Close() error {
    return dc.file.Close()
}
```

### Step 3: Integrate with QUIC Connection

Modify your server/client to collect metrics during operation:

```go
// In handleStream or main connection handler
collector, _ := telemetry.NewDataCollector("/logs/metrics.jsonl")
defer collector.Close()

// Collect metrics every second
ticker := time.NewTicker(1 * time.Second)
go func() {
    for range ticker.C {
        metrics := PathMetrics{
            Timestamp:   time.Now(),
            PathID:      0, // or 1 for second path
            RTT:         measureRTT(),
            RTTVar:      measureRTTVariance(),
            Bandwidth:   estimateBandwidth(),
            LossRate:    calculateLossRate(),
            Throughput:  measureThroughput(),
            SentPackets: getSentPackets(),
            LostPackets: getLostPackets(),
            BufferSize:  getBufferSize(),
        }
        collector.Record(metrics)
    }
}()
```

### Step 4: Automated Data Generation Script

**File**: `scripts/generate-training-data.sh`

```bash
#!/bin/bash
# Automated data generation for AI-MP-QUIC training

set -e

SCENARIOS=(
    "simple-p2p --delay=50ms --bandwidth=100Mbps --queue=100"
    "simple-p2p --delay=100ms --bandwidth=50Mbps --queue=50"
    "simple-p2p --delay=200ms --bandwidth=10Mbps --queue=50"
    "simple-p2p --delay=300ms --bandwidth=5Mbps --queue=20"
    "drop-rate --rate=0.001"
    "drop-rate --rate=0.01"
    "drop-rate --rate=0.05"
    "drop-rate --rate=0.1"
    "corrupt-rate --rate=0.01"
    "tcp-cross-traffic --delay=100ms --bandwidth=50Mbps --queue=50"
    "udp-cross-traffic --delay=100ms --bandwidth=50Mbps --queue=50"
)

OUTPUT_DIR="/logs/training-data"
RUN_DURATION=300  # 5 minutes per run
mkdir -p "$OUTPUT_DIR"

RUN_ID=1
TOTAL_RUNS=$((${#SCENARIOS[@]} * ${#SCENARIOS[@]}))

echo "Starting data generation: $TOTAL_RUNS runs"

for scenario0 in "${SCENARIOS[@]}"; do
    for scenario1 in "${SCENARIOS[@]}"; do
        echo "========================================"
        echo "Run $RUN_ID/$TOTAL_RUNS"
        echo "ISP0: [$scenario0]"
        echo "ISP1: [$scenario1]"
        echo "========================================"

        # Run simulator with data collection
        SCENARIO0="$scenario0" \
        SCENARIO1="$scenario1" \
        COLLECTOR_PATH="$OUTPUT_DIR/run_${RUN_ID}.jsonl" \
        docker compose up --force-recreate

        # Let it run and collect data
        sleep $RUN_DURATION

        # Stop containers
        docker compose down

        # Clean up networks between runs
        docker network prune -f

        ((RUN_ID++))
    done
done

echo "Data generation complete!"
echo "Output directory: $OUTPUT_DIR"
ls -lh "$OUTPUT_DIR"
```

### Step 5: Data Format for LSTM

Structure your data as **time series sequences**:

**File**: `training-data/run_001.jsonl`

```json
{"timestamp":"2025-01-17T10:00:00Z","path_id":0,"rtt":50.2,"rtt_var":2.1,"bandwidth":95.3,"loss":0.001,"throughput":90.1}
{"timestamp":"2025-01-17T10:00:01Z","path_id":0,"rtt":51.1,"rtt_var":2.3,"bandwidth":94.8,"loss":0.002,"throughput":89.5}
{"timestamp":"2025-01-17T10:00:02Z","path_id":0,"rtt":52.3,"rtt_var":2.5,"bandwidth":96.1,"loss":0.001,"throughput":91.2}
```

**LSTM Input Format**:
- **Window size**: 30 timesteps (30 seconds of history)
- **Features per timestep**: `[rtt, rtt_var, bandwidth, loss, throughput]` (5 features)
- **Input shape**: `(batch_size, 30, 5)`
- **Output**: Predict next 5 timesteps of RTT/loss

---

## Strategy 2: Synthetic Data Generation

Generate **synthetic network traces** using mathematical models before collecting real data.

### Python Implementation

**File**: `data/generate_synthetic.py`

```python
import numpy as np
import pandas as pd
import argparse
from pathlib import Path

def generate_network_trace(duration_sec=300, seed=None):
    """
    Generate synthetic network metrics using statistical models.

    Models used:
    - RTT: Base + sinusoidal variation + random noise + occasional spikes
    - Bandwidth: Variable with sudden drops (congestion events)
    - Loss: Exponential distribution with occasional bursts
    """
    np.random.seed(seed)

    # Time series with 1-second granularity
    t = np.arange(0, duration_sec)

    # RTT: Base + sinusoidal variation + random noise + occasional spikes
    base_rtt = np.random.choice([50, 100, 200])  # Different path types
    rtt = (base_rtt +
           10 * np.sin(2 * np.pi * t / 60) +     # Periodic variation
           5 * np.random.randn(len(t)) +         # Random noise
           np.random.choice([0, 100], p=[0.95, 0.05]) * np.random.rand(len(t)))  # Spikes

    # Bandwidth: Variable with sudden drops (congestion)
    bw = np.full(len(t), 100.0)
    congestion_events = np.random.choice(len(t), size=10, replace=False)
    for event in congestion_events:
        # Drop to 10-50% for 20 seconds
        bw[event:event+20] *= np.random.uniform(0.1, 0.5)

    # Add gradual variation
    bw += np.cumsum(np.random.randn(len(t))) * 0.5
    bw = np.clip(bw, 1, 1000)  # Clip to valid range

    # Loss: Typically low, occasional bursts
    loss = np.random.exponential(0.001, len(t))
    loss_bursts = np.random.choice(len(t), size=5, replace=False)
    for burst in loss_bursts:
        # Burst loss for 10 seconds
        loss[burst:burst+10] *= np.random.uniform(10, 100)

    loss = np.clip(loss, 0, 0.5)  # Clip to 0-50%

    # Derived metrics
    rtt_var = np.abs(np.diff(rtt, prepend=rtt[0]))
    throughput = bw * (1 - loss)

    return pd.DataFrame({
        'timestamp': pd.date_range(start='2025-01-17', periods=duration_sec, freq='1s'),
        'rtt': rtt,
        'rtt_var': rtt_var,
        'bandwidth': bw,
        'loss': loss,
        'throughput': throughput,
    })

def main():
    parser = argparse.ArgumentParser(description='Generate synthetic network traces')
    parser.add_argument('--count', type=int, default=1000,
                       help='Number of traces to generate')
    parser.add_argument('--duration', type=int, default=300,
                       help='Duration of each trace in seconds')
    parser.add_argument('--output-dir', type=str, 'training-data/synthetic',
                       help='Output directory')
    args = parser.parse_args()

    output_path = Path(args.output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    print(f"Generating {args.count} synthetic traces...")
    print(f"Duration per trace: {args.duration}s")
    print(f"Output directory: {output_path}")

    for i in range(args.count):
        if (i + 1) % 100 == 0:
            print(f"Generated {i + 1}/{args.count} traces...")

        trace = generate_network_trace(duration_sec=args.duration, seed=i)
        trace.to_csv(output_path / f'synthetic_trace_{i:04d}.csv', index=False)

    print(f"Complete! Generated {args.count} traces.")

if __name__ == '__main__':
    main()
```

**Usage**:

```bash
# Install dependencies
pip install numpy pandas

# Generate 1000 synthetic traces (5 minutes each)
python data/generate_synthetic.py --count 1000 --duration 300

# Output: training-data/synthetic/synthetic_trace_0000.csv through 0999.csv
```

### Statistical Models Explained

| Metric | Model | Parameters |
|--------|-------|------------|
| **RTT** | Base + Sine + Gaussian + Spikes | base_rtt ∈ {50, 100, 200}, noise ~ N(0, 5) |
| **Bandwidth** | Base + Congestion drops | Drops to 10-50% for 20s |
| **Loss** | Exponential + Bursts | λ=0.001, bursts ×(10-100) |

---

## Strategy 3: Transfer Learning from Public Datasets

Leverage existing network datasets to bootstrap your model.

### Public Network Trace Datasets

| Dataset | Description | Size | URL |
|---------|-------------|------|-----|
| **CAIDA** | Internet traces, RTT measurements | TB-scale | [caida.org/data](https://www.caida.org/data/) |
| **MAWI** | Pacific-wide traffic traces | Daily since 2001 | [mawi.wide.ad.jp](https://mawi.wide.ad.jp/mawi/) |
| **UNIBS** | 2009 network traces | 100GB+ | Available academically |
| **4G/LTE datasets** | Mobile network measurements | Various | Academic sources |
| **WiFi traces** | Campus wireless networks | Various | University repositories |

### Adapting Public Data

**File**: `data/preprocess_external.py`

```python
import pandas as pd
import numpy as np

def preprocess_caida_trace(input_file, output_file):
    """
    Convert CAIDA trace to our MP-QUIC format.

    CAIDA provides: RTT, packet sizes, timestamps
    We need: rtt, rtt_var, bandwidth, loss, throughput
    """
    # Load CAIDA trace (format depends on specific dataset)
    df = pd.read_csv(input_file, delimiter='\t',
                     names=['timestamp', 'src', 'dst', 'rtt', 'size'])

    # Convert to our format
    df['timestamp'] = pd.to_datetime(df['timestamp'], unit='s')
    df = df.set_index('timestamp')

    # Resample to 1-second intervals
    df_resampled = df.resample('1S').agg({
        'rtt': ['mean', 'std'],
        'size': 'sum'
    }).fillna(0)

    df_resampled.columns = ['rtt', 'rtt_var', 'bytes_sent']

    # Estimate bandwidth (assuming 1Gbps max)
    df_resampled['bandwidth'] = np.minimum(
        df_resampled['bytes_sent'] * 8 / 1e9,  # Convert to Gbps
        1.0
    ) * 1000  # Convert to Mbps

    # Estimate loss (if packet loss data available)
    df_resampled['loss'] = 0.001  # Default if not available

    # Calculate throughput
    df_resampled['throughput'] = df_resampled['bandwidth'] * (1 - df_resampled['loss'])

    # Reset index and save
    df_resampled = df_resampled.reset_index()
    df_resampled.to_csv(output_file, index=False)

    return df_resampled

def generate_second_path(primary_data):
    """
    Generate synthetic second path data from primary path.
    Creates correlated but different path characteristics.
    """
    secondary = primary_data.copy()

    # Add random variation to RTT
    secondary['rtt'] *= np.random.uniform(0.8, 1.2, len(secondary))

    # Independent bandwidth variations
    secondary['bandwidth'] *= np.random.uniform(0.5, 1.5, len(secondary))
    secondary['bandwidth'] = np.clip(secondary['bandwidth'], 1, 1000)

    # Independent loss patterns
    secondary['loss'] *= np.random.uniform(0.5, 2.0, len(secondary))
    secondary['loss'] = np.clip(secondary['loss'], 0, 0.5)

    secondary['throughput'] = secondary['bandwidth'] * (1 - secondary['loss'])

    return secondary
```

**Usage**:

```bash
# Download CAIDA dataset (example)
wget https://data.caida.org/datasets/rtt/ucsd-nt/2024/01/rtt-data.tar.gz

# Process and convert
python data/preprocess_external.py \
    --input rtt-data.tar.gz \
    --output training-data/caida_processed/
```

---

## Strategy 4: Online Learning

Start with a rule-based system, then transition to ML as you collect data.

### Phase-Based Implementation

#### Phase 1: Rule-Based (Cold Start)

```go
// schedulers/rule_based.go
package schedulers

import "time"

type Heuristic struct {
    Name      string
    Condition func([]PathMetric) bool
    PathID    int
}

type RuleBasedScheduler struct {
    rules []Heuristic
}

func NewRuleBasedScheduler() *RuleBasedScheduler {
    return &RuleBasedScheduler{
        rules: []Heuristic{
            {
                Name: "Prefer lower RTT",
                Condition: func(m []PathMetric) bool {
                    return len(m) == 2 && m[0].RTT < m[1].RTT
                },
                PathID: 0,
            },
            {
                Name: "Prefer lower loss",
                Condition: func(m []PathMetric) bool {
                    return len(m) == 2 && m[0].LossRate < m[1].LossRate
                },
                PathID: 0,
            },
            {
                Name: "Balance load",
                Condition: func(m []PathMetric) bool {
                    return len(m) == 2 &&
                           m[0].Throughput > m[1].Throughput * 1.5
                },
                PathID: 1,  // Use underutilized path
            },
        },
    }
}

func (s *RuleBasedScheduler) SelectPath(metrics []PathMetric) int {
    for _, rule := range s.rules {
        if rule.Condition(metrics) {
            return rule.PathID
        }
    }
    return 0  // Default path
}
```

#### Phase 2: Hybrid (Collect & Learn)

```go
// schedulers/hybrid.go
package schedulers

import (
    "math"
)

type HybridScheduler struct {
    ruleBased *RuleBasedScheduler
    model     *LSTMModel
    threshold float64  // Confidence threshold
}

func NewHybridScheduler(model *LSTMModel) *HybridScheduler {
    return &HybridScheduler{
        ruleBased: NewRuleBasedScheduler(),
        model:     model,
        threshold: 0.7,  // Use ML if 70% confident
    }
}

func (s *HybridScheduler) SelectPath(metrics []PathMetric) int {
    // Try ML model first
    prediction, confidence := s.model.PredictWithConfidence(metrics)

    if confidence >= s.threshold {
        // Use ML prediction if confident
        return prediction
    }

    // Fallback to rule-based
    return s.ruleBased.SelectPath(metrics)
}

func (s *HybridScheduler) UpdateModel(metrics []PathMetric, actualReward float64) {
    // Online learning: update model with new experience
    s.model.TrainOnline(metrics, actualReward)
}
```

#### Phase 3: Pure ML

```go
// After collecting sufficient data (e.g., 100K samples)
func (s *HybridScheduler) SelectPath(metrics []PathMetric) int {
    // Use only ML model
    pathID, _ := s.model.PredictWithConfidence(metrics)
    return pathID
}
```

### Confidence Estimation

```go
// In LSTM model
func (m *LSTMModel) PredictWithConfidence(metrics []PathMetric) (pathID int, confidence float64) {
    // Get prediction probabilities
    probs := m.PredictProbabilities(metrics)

    // Confidence = max probability (for classification)
    // or 1 / variance (for regression)
    confidence = max(probs)
    pathID = argmax(probs)

    return
}
```

---

## Data Collection Pipeline

### End-to-End Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                  Data Generation Pipeline                    │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  1. SYNTHETIC DATA GENERATION (Week 1)              │    │
│  │     ├─ Generate 1000 traces using network models     │    │
│  │     ├─ Cover parameter space (delay, bw, loss)      │    │
│  │     ├─ Output: training-data/synthetic/             │    │
│  │     └─ Train initial LSTM model                     │    │
│  └─────────────────────────────────────────────────────┘    │
│                          ↓                                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  2. SIMULATOR DATA COLLECTION (Week 2-4)            │    │
│  │     ├─ Run 100+ scenario combinations              │    │
│  │     ├─ Collect real metrics from simulator         │    │
│  │     ├─ Output: training-data/simulator/             │    │
│  │     └─ Fine-tune LSTM on real data                  │    │
│  └─────────────────────────────────────────────────────┘    │
│                          ↓                                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  3. PUBLIC DATA PREPROCESSING (Optional, Week 3)    │    │
│  │     ├─ Download CAIDA/MAWI traces                   │    │
│  │     ├─ Adapt to our format                          │    │
│  │     ├─ Output: training-data/public/                │    │
│  │     └─ Use as pre-training data                     │    │
│  └─────────────────────────────────────────────────────┘    │
│                          ↓                                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  4. MODEL TRAINING                                   │    │
│  │     ├─ Combine all data sources                     │    │
│  │     ├─ Train/validation/test split                  │    │
│  │     ├─ Train LSTM model                             │    │
│  │     └─ Evaluate performance                         │    │
│  └─────────────────────────────────────────────────────┘    │
│                          ↓                                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  5. ONLINE LEARNING (Week 5+)                       │    │
│  │     ├─ Deploy model with data collection            │    │
│  │     ├─ Continuously collect real traffic            │    │
│  │     ├─ Periodic retraining (weekly/daily)           │    │
│  │     └─ Model versioning                            │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### Data Preprocessing Pipeline

**File**: `data/preprocess.py`

```python
import pandas as pd
import numpy as np
from pathlib import Path
from typing import Tuple

def load_all_data(data_dir: Path) -> pd.DataFrame:
    """Load and combine all data sources"""
    all_data = []

    # Load synthetic data
    for f in (data_dir / 'synthetic').glob('*.csv'):
        all_data.append(pd.read_csv(f))

    # Load simulator data
    for f in (data_dir / 'simulator').glob('*.jsonl'):
        all_data.append(pd.read_json(f, lines=True))

    # Load public data (if available)
    for f in (data_dir / 'public').glob('*.csv'):
        all_data.append(pd.read_csv(f))

    return pd.concat(all_data, ignore_index=True)

def normalize_features(df: pd.DataFrame) -> Tuple[pd.DataFrame, dict]:
    """
    Normalize features to [0, 1] range for LSTM training.
    Returns normalized dataframe and normalization params.
    """
    norms = {}

    # Log-transform skewed features
    df['bandwidth'] = np.log1p(df['bandwidth'])
    df['throughput'] = np.log1p(df['throughput'])

    # Min-max normalization
    for col in ['rtt', 'rtt_var', 'bandwidth', 'loss', 'throughput']:
        min_val = df[col].min()
        max_val = df[col].max()
        df[col] = (df[col] - min_val) / (max_val - min_val)
        norms[col] = {'min': min_val, 'max': max_val}

    return df, norms

def create_sequences(df: pd.DataFrame,
                     window_size: int = 30,
                     prediction_horizon: int = 5) -> Tuple[np.ndarray, np.ndarray]:
    """
    Create LSTM input sequences from time series data.

    Input: window_size timesteps
    Output: prediction_horizon timesteps into future
    """
    sequences = []
    targets = []

    for path_id in df['path_id'].unique():
        path_data = df[df['path_id'] == path_id].sort_values('timestamp')

        # Extract features
        features = path_data[['rtt', 'rtt_var', 'bandwidth', 'loss', 'throughput']].values

        # Create sliding windows
        for i in range(len(features) - window_size - prediction_horizon):
            seq = features[i:i + window_size]
            target = features[i + window_size:i + window_size + prediction_horizon]

            sequences.append(seq)
            targets.append(target)

    return np.array(sequences), np.array(targets)

def split_data(X, y, train_ratio=0.7, val_ratio=0.15):
    """Split data into train/validation/test sets"""
    n = len(X)
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))

    return (X[:train_end], y[:train_end]), \
           (X[train_end:val_end], y[train_end:val_end]), \
           (X[val_end:], y[val_end:])

def main():
    data_dir = Path('training-data')

    print("Loading data...")
    df = load_all_data(data_dir)
    print(f"Loaded {len(df)} samples")

    print("Normalizing features...")
    df_norm, norms = normalize_features(df)

    print("Creating sequences...")
    X, y = create_sequences(df_norm, window_size=30, prediction_horizon=5)
    print(f"Created {len(X)} sequences")
    print(f"Input shape: {X.shape}")
    print(f"Output shape: {y.shape}")

    print("Splitting data...")
    (X_train, y_train), (X_val, y_val), (X_test, y_test) = split_data(X, y)

    print(f"Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    # Save processed data
    np.save('data/processed/X_train.npy', X_train)
    np.save('data/processed/y_train.npy', y_train)
    np.save('data/processed/X_val.npy', X_val)
    np.save('data/processed/y_val.npy', y_val)
    np.save('data/processed/X_test.npy', X_test)
    np.save('data/processed/y_test.npy', y_test)

    print("Preprocessing complete!")

if __name__ == '__main__':
    main()
```

---

## Quick Start Guide

### Target: Generate Enough Data in 24-48 Hours

**Strategy**: Parallel scenario execution

```bash
# Plan:
# - 100 different scenarios
# - 30 minutes per scenario
# - Run 5 scenarios in parallel
# - Total time: 100 scenarios / 5 parallel = 20 hours

# Each scenario generates:
# - 30 min × 60 sec × 2 paths = 3,600 data points
# - 100 scenarios = 360,000 data points
# - Window size 30 = ~12,000 training sequences
# - Sufficient for initial LSTM training!
```

### Step-by-Step Execution

**Week 1: Setup & Synthetic Data**

```bash
# 1. Create directory structure
mkdir -p training-data/{synthetic,simulator,public,processed}
mkdir -p telemetry
mkdir -p scripts

# 2. Generate synthetic data (backup plan)
python3 data/generate_synthetic.py --count 1000 --duration 300
```

**Week 2: Simulator Data Collection**

```bash
# 3. Make data generation script executable
chmod +x scripts/generate-training-data.sh

# 4. Run data generation (will take ~20 hours with parallelization)
# You can modify the script to run multiple scenarios in parallel
./scripts/generate-training-data.sh
```

**Week 3: Preprocessing & Training**

```bash
# 5. Preprocess all data
python3 data/preprocess.py

# 6. Train LSTM model (see separate ML training guide)
python3 models/train_lstm.py --data-dir data/processed --epochs 50
```

### LSTM Training Command (Python/Keras)

```python
# models/train_lstm.py
import numpy as np
from tensorflow import keras
from tensorflow.keras import layers

# Load preprocessed data
X_train = np.load('data/processed/X_train.npy')
y_train = np.load('data/processed/y_train.npy')
X_val = np.load('data/processed/X_val.npy')
y_val = np.load('data/processed/y_val.npy')

# Build LSTM model
model = keras.Sequential([
    layers.LSTM(128, return_sequences=True, input_shape=(30, 5)),
    layers.Dropout(0.2),
    layers.LSTM(64, return_sequences=False),
    layers.Dropout(0.2),
    layers.Dense(32, activation='relu'),
    layers.Dense(5 * 2)  # 5 timesteps × 2 metrics (rtt, loss)
])

model.compile(optimizer='adam', loss='mse', metrics=['mae'])

# Train
history = model.fit(
    X_train, y_train.reshape(-1, 10),
    epochs=50,
    batch_size=32,
    validation_data=(X_val, y_val.reshape(-1, 10)),
    callbacks=[
        keras.callbacks.EarlyStopping(patience=5),
        keras.callbacks.ModelCheckpoint('models/best_lstm.h5', save_best_only=True)
    ]
)

# Save model
model.save('models/lstm_predictor.h5')
```

### Expected Results

| Metric | Target | Notes |
|--------|--------|-------|
| **Data Points** | 360,000+ | 100 scenarios × 3600 points |
| **Training Sequences** | ~12,000 | With 30-step window |
| **Training Time** | 2-4 hours | On modern GPU |
| **Prediction Accuracy** | MAE < 0.05 | Normalized units |

---

## Monitoring Data Quality

### Validation Checks

**File**: `data/validate.py`

```python
import pandas as pd
import numpy as np

def validate_data(df: pd.DataFrame):
    """Check data quality issues"""

    issues = []

    # Check for missing values
    if df.isnull().any().any():
        missing = df.isnull().sum()
        issues.append(f"Missing values: {missing.to_dict()}")

    # Check value ranges
    if (df['rtt'] < 0).any() or (df['rtt'] > 1000).any():
        issues.append("RTT out of range [0, 1000]")

    if (df['loss'] < 0).any() or (df['loss'] > 1).any():
        issues.append("Loss rate out of range [0, 1]")

    if (df['bandwidth'] < 0).any():
        issues.append("Negative bandwidth values")

    # Check for duplicates
    duplicates = df.duplicated().sum()
    if duplicates > 0:
        issues.append(f"{duplicates} duplicate rows")

    # Check temporal consistency
    if 'timestamp' in df.columns:
        time_gaps = df['timestamp'].diff().dt.seconds.max()
        if time_gaps > 10:
            issues.append(f"Large time gaps detected: {time_gaps}s")

    return issues

# Usage
df = pd.read_json('training-data/simulator/run_001.jsonl', lines=True)
issues = validate_data(df)
if issues:
    print("Data quality issues:")
    for issue in issues:
        print(f"  - {issue}")
else:
    print("Data quality OK!")
```

---

## Best Practices

### Do's ✓

1. **Start with synthetic data** - Fast, unlimited, covers edge cases
2. **Use simulator for realism** - Captures real QUIC behavior
3. **Validate data quality** - Catch issues early
4. **Version your datasets** - Track which data trained which model
5. **Document collection parameters** - Scenario configs matter
6. **Monitor during collection** - Check for failures early
7. **Keep raw data** - Don't overwrite, you may need to re-preprocess

### Don'ts ✗

1. **Don't skip synthetic data** - Even if you plan to use real data
2. **Don't ignore data quality** - Garbage in, garbage out
3. **Don't use test data for training** - Data leakage ruins evaluation
4. **Don't forget normalization** - LSTM needs normalized inputs
5. **Don't assume stationarity** - Network conditions change over time
6. **Don't overfit to simulator** - Real networks differ

---

## Next Steps

After collecting data:

1. **Train initial LSTM model** → See `docs/AI-MP-QUIC-MODEL-TRAINING.md`
2. **Implement MP-QUIC scheduler** → See `docs/AI-MP-QUIC-IMPLEMENTATION.md`
3. **Set up online learning** → See `docs/AI-MP-QUIC-ONLINE-LEARNING.md`
4. **Deploy and monitor** → See `docs/AI-MP-QUIC-DEPLOYMENT.md`

---

## References

- **QUIC RFC 9000**: [https://datatracker.ietf.org/doc/html/rfc9000](https://datatracker.ietf.org/doc/html/rfc9000)
- **MP-QUIC Draft**: [https://datatracker.ietf.org/doc/draft-ietf-quic-multipath/](https://datatracker.ietf.org/doc/draft-ietf-quic-multipath/)
- **LSTM for Time Series**: [Understanding LSTM Networks](https://colah.github.io/posts/2015-08-Understanding-LSTMs/)
- **CAIDA Dataset**: [https://www.caida.org/data/](https://www.caida.org/data/)
- **Network Traffic Modeling**: [Paper Collection](https://github.com/qiuhuabiu/Network-Traffic-Modeling)

---

**Document Version**: 1.0
**Last Updated**: 2025-01-17
**Status**: Draft - Ready for Review
