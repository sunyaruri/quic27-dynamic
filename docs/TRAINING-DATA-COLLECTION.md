# Training Data Collection Plan for LSTM MP-QUIC

## Overview

This document outlines the comprehensive plan for collecting training data to train the LSTM prediction model for the MP-QUIC proxy system.

**Goal:** Collect diverse, realistic network metrics under various conditions to train RTT, loss rate, and bandwidth prediction models.

---

## Data Format Specification

### JSON Schema for Collected Metrics

```json
{
  "session_id": "string",
  "timestamp_start": 1672531200,
  "scenario": {
    "name": "simple-p2p",
    "isp0": "delay=50ms,bandwidth=10Mbps,queue=10",
    "isp1": "drop-rate=0.01"
  },
  "streams": [
    {
      "stream_id": 1,
      "path_id": 0,
      "metrics": [
        {
          "timestamp": 1672531201,
          "rtt": 52.3,
          "rtt_var": 2.1,
          "min_rtt": 48.5,
          "bytes_in_flight": 15000,
          "loss_rate": 0.002,
          "bandwidth": 9500000,
          "cwnd": 25000
        }
      ]
    }
  ]
}
```

### CSV Format for Training (Preferred for ML)

```csv
session_id,timestamp,path_id,rtt,rtt_var,min_rtt,bytes_in_flight,loss_rate,bandwidth,cwnd,scenario_label
session_001,1672531201,0,52.3,2.1,48.5,15000,0.002,9500000,25000,delay_50ms_loss_001
session_001,1672531202,0,53.1,2.3,48.5,18000,0.002,9600000,28000,delay_50ms_loss_001
...
```

---

## Scenario Matrix for Training Data

### 1. Delay Variation Scenarios

| Scenario ID | ISP0 Delay | ISP1 Delay | Duration | Purpose |
|-------------|------------|------------|----------|---------|
| D001 | 20ms | 20ms | 5 min | Low latency baseline |
| D002 | 50ms | 50ms | 5 min | Medium latency |
| D003 | 100ms | 100ms | 5 min | High latency |
| D004 | 20ms | 100ms | 5 min | Asymmetric latency |
| D005 | 100ms | 20ms | 5 min | Reverse asymmetric |
| D006 | 200ms | 50ms | 5 min | Extreme asymmetric |
| D007 | 150ms | 150ms | 5 min | Very high latency |
| D008 | 30ms | 80ms | 5 min | Mixed latency |

**Total samples: ~24,000 data points (8 scenarios × 2 paths × 150 samples/min × 5 min)**

### 2. Packet Loss Scenarios

| Scenario ID | ISP0 Loss | ISP1 Loss | Duration | Purpose |
|-------------|-----------|-----------|----------|---------|
| L001 | 0.1% | 0.1% | 5 min | Low loss baseline |
| L002 | 0.5% | 0.5% | 5 min | Moderate loss |
| L003 | 1% | 1% | 5 min | High loss |
| L004 | 2% | 2% | 5 min | Very high loss |
| L005 | 0.1% | 2% | 5 min | Asymmetric loss |
| L006 | 2% | 0.1% | 5 min | Reverse asymmetric |
| L007 | 5% | 0.1% | 5 min | Extreme asymmetric |
| L008 | 0.01% | 0.01% | 5 min | Near-ideal |

**Total samples: ~24,000 data points**

### 3. Bandwidth Variation Scenarios

| Scenario ID | ISP0 BW | ISP1 BW | Duration | Purpose |
|-------------|---------|---------|----------|---------|
| B001 | 1 Mbps | 1 Mbps | 5 min | Low bandwidth |
| B002 | 5 Mbps | 5 Mbps | 5 min | Medium-low bandwidth |
| B003 | 10 Mbps | 10 Mbps | 5 min | Medium bandwidth |
| B004 | 50 Mbps | 50 Mbps | 5 min | High bandwidth |
| B005 | 100 Mbps | 100 Mbps | 5 min | Very high bandwidth |
| B006 | 1 Mbps | 100 Mbps | 5 min | Extreme asymmetric |
| B007 | 10 Mbps | 1 Mbps | 5 min | Reverse asymmetric |
| B008 | 5 Mbps | 50 Mbps | 5 min | Mixed bandwidth |

**Total samples: ~24,000 data points**

### 4. Combined Realistic Scenarios

| Scenario ID | ISP0 | ISP1 | Duration | Purpose |
|-------------|------|------|----------|---------|
| C001 | 50ms,10Mbps,0.1% | 100ms,5Mbps,0.5% | 5 min | Typical 4G vs WiFi |
| C002 | 30ms,50Mbps,0.01% | 80ms,10Mbps,1% | 5 min | Fiber vs unstable 4G |
| C003 | 100ms,5Mbps,2% | 50ms,5Mbps,0.5% | 5 min | Poor 4G both paths |
| C004 | 20ms,100Mbps,0.01% | 150ms,1Mbps,5% | 5 min | Excellent vs terrible |
| C005 | 80ms,10Mbps,1% | 80ms,10Mbps,1% | 5 min | Degraded symmetric |
| C006 | 40ms,25Mbps,0.1% | 60ms,25Mbps,0.2% | 5 min | Good symmetric |
| C007 | 200ms,2Mbps,3% | 50ms,50Mbps,0.01% | 5 min | Satellite vs fiber |
| C008 | 50ms,10Mbps,0.5% | 50ms,10Mbps,2% | 5 min | Sudden degradation |

**Total samples: ~24,000 data points**

### 5. Dynamic Change Scenarios (Time-Varying)

| Scenario ID | Pattern | Duration | Purpose |
|-------------|---------|----------|---------|
| DY001 | Delay ramp 20ms→200ms | 10 min | Gradual degradation |
| DY002 | Loss spike 0.1%→5%→0.1% | 10 min | Temporary congestion |
| DY003 | BW fluctuation 1↔100 Mbps | 10 min | Bandwidth oscillation |
| DY004 | Random walk all params | 15 min | Unpredictable conditions |
| DY005 | Step changes every 2min | 10 min | Sudden network changes |

**Total samples: ~45,000 data points**

---

## Total Data Collection Summary

| Scenario Type | Count | Duration Each | Total Duration | Est. Data Points |
|---------------|-------|---------------|----------------|------------------|
| Delay Variation | 8 | 5 min | 40 min | ~24,000 |
| Packet Loss | 8 | 5 min | 40 min | ~24,000 |
| Bandwidth Variation | 8 | 5 min | 40 min | ~24,000 |
| Combined Realistic | 8 | 5 min | 40 min | ~24,000 |
| Dynamic Changes | 5 | 10-15 min | 55 min | ~45,000 |

**Total Collection Time:** ~3.5 hours
**Total Data Points:** ~141,000
**After preprocessing (sliding window):** ~120,000 sequences

---

## Implementation: Metrics Collector

### Step 1: Modify Client for Metrics Collection

Create `/home/ross/hafid/quic27/my-quic-client/proxy/collector.go`:

```go
package proxy

import (
	"context"
	"encoding/csv"
	"fmt"
	"os"
	"sync"
	"time"

	"github.com/quic-go/quic-go"
)

// Metrics represents a single measurement point
type Metrics struct {
	Timestamp      int64
	PathID         int
	RTT            float64
	RTTVar         float64
	MinRTT         float64
	BytesInFlight  uint64
	LossRate       float64
	Bandwidth      float64
	CWND           uint64
	PacketsSent    uint64
	PacketsReceived uint64
	PacketsLost    uint64
}

// MetricsCollector handles high-frequency metrics collection
type MetricsCollector struct {
	mu           sync.RWMutex
	conn         quic.Connection
	pathID       int
	csvWriter    *csv.Writer
	csvFile      *os.File
	sessionID    string
	scenarioLabel string
	interval     time.Duration
	stopCh       chan struct{}
}

// NewMetricsCollector creates a new metrics collector
func NewMetricsCollector(conn quic.Connection, pathID int, sessionID, scenarioLabel string) (*MetricsCollector, error) {
	// Create output directory
	if err := os.MkdirAll("/data", 0755); err != nil {
		return nil, fmt.Errorf("failed to create data directory: %w", err)
	}

	// Create CSV file
	timestamp := time.Now().Format("20060102_150405")
	filename := fmt.Sprintf("/data/metrics_%s_%s.csv", sessionID, timestamp)
	file, err := os.Create(filename)
	if err != nil {
		return nil, fmt.Errorf("failed to create CSV file: %w", err)
	}

	writer := csv.NewWriter(file)

	// Write header
	header := []string{
		"session_id", "timestamp", "path_id",
		"rtt", "rtt_var", "min_rtt",
		"bytes_in_flight", "loss_rate",
		"bandwidth", "cwnd",
		"packets_sent", "packets_received", "packets_lost",
		"scenario_label",
	}
	if err := writer.Write(header); err != nil {
		return nil, fmt.Errorf("failed to write header: %w", err)
	}
	writer.Flush()

	return &MetricsCollector{
		conn:          conn,
		pathID:        pathID,
		csvWriter:     writer,
		csvFile:       file,
		sessionID:     sessionID,
		scenarioLabel: scenarioLabel,
		interval:      time.Second,
		stopCh:        make(chan struct{}),
	}, nil
}

// Start begins the metrics collection loop
func (mc *MetricsCollector) Start(ctx context.Context) {
	ticker := time.NewTicker(mc.interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			if err := mc.collectAndWrite(); err != nil {
				fmt.Printf("Error collecting metrics: %v\n", err)
			}
		case <-mc.stopCh:
			mc.close()
			return
		case <-ctx.Done():
			mc.close()
			return
		}
	}
}

// collectAndWrite gathers metrics and writes to CSV
func (mc *MetricsCollector) collectAndWrite() error {
	mc.mu.Lock()
	defer mc.mu.Unlock()

	// Get connection statistics from quic-go
	stats := mc.conn.ConnectionStats()

	metrics := Metrics{
		Timestamp:      time.Now().Unix(),
		PathID:         mc.pathID,
		RTT:            float64(stats.LatestRTT.Milliseconds()),
		RTTVar:         float64(stats.RTTVar.Milliseconds()),
		MinRTT:         float64(stats.MinRTT.Milliseconds()),
		BytesInFlight:  mc.conn.BytesInFlight(),
		PacketsSent:    stats.PacketsSent,
		PacketsReceived: stats.PacketsReceived,
		PacketsLost:    stats.PacketsLost,
	}

	// Calculate derived metrics
	if metrics.PacketsSent > 0 {
		metrics.LossRate = float64(metrics.PacketsLost) / float64(metrics.PacketsSent)
	}

	// Estimate bandwidth (bytes per second over last interval)
	// This is a simplified calculation - real implementation would track bytes over time
	metrics.Bandwidth = float64(stats.BytesSent) * 8 // bits per second estimate

	// Get CWND (congestion window) from connection
	// Note: This depends on quic-go version and congestion control used
	// You may need to access this through the congestion controller interface
	metrics.CWND = 0 // Placeholder - implement based on quic-go version

	// Write to CSV
	record := []string{
		mc.sessionID,
		fmt.Sprintf("%d", metrics.Timestamp),
		fmt.Sprintf("%d", metrics.PathID),
		fmt.Sprintf("%.3f", metrics.RTT),
		fmt.Sprintf("%.3f", metrics.RTTVar),
		fmt.Sprintf("%.3f", metrics.MinRTT),
		fmt.Sprintf("%d", metrics.BytesInFlight),
		fmt.Sprintf("%.6f", metrics.LossRate),
		fmt.Sprintf("%.0f", metrics.Bandwidth),
		fmt.Sprintf("%d", metrics.CWND),
		fmt.Sprintf("%d", metrics.PacketsSent),
		fmt.Sprintf("%d", metrics.PacketsReceived),
		fmt.Sprintf("%d", metrics.PacketsLost),
		mc.scenarioLabel,
	}

	if err := mc.csvWriter.Write(record); err != nil {
		return fmt.Errorf("failed to write record: %w", err)
	}
	mc.csvWriter.Flush()

	return nil
}

// Stop gracefully stops the collector
func (mc *MetricsCollector) Stop() {
	close(mc.stopCh)
}

// close flushes and closes the CSV file
func (mc *MetricsCollector) close() {
	mc.csvWriter.Flush()
	mc.csvFile.Close()
}

// GetSessionID returns the current session ID
func (mc *MetricsCollector) GetSessionID() string {
	return mc.sessionID
}
```

### Step 2: Integrate Collector into Client

Modify `/home/ross/hafid/quic27/my-quic-client/main.go`:

```go
// Add import
import "your-module/proxy"

// In runStreamTest function
func runStreamTest(conn *quic.Conn, streamID int, ispName string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	stream, err := conn.OpenStreamSync(ctx)
	if err != nil {
		return fmt.Errorf("failed to open stream: %w", err)
	}
	defer stream.Close()

	// NEW: Initialize metrics collector
	pathID := 0
	if ispName == "ISP1" {
		pathID = 1
	}

	sessionID := fmt.Sprintf("session_%s", time.Now().Format("20060102_150405"))
	scenarioLabel := os.Getenv("SCENARIO_LABEL")
	if scenarioLabel == "" {
		scenarioLabel = "default"
	}

	collector, err := proxy.NewMetricsCollector(conn, pathID, sessionID, scenarioLabel)
	if err != nil {
		log.Printf("  [%s] Failed to create collector: %v", ispName, err)
	} else {
		// Start collection in background
		go collector.Start(context.Background())
		defer collector.Stop()
	}

	// Rest of existing stream test code...
	message := fmt.Sprintf("[%s] Stream %d", ispName, streamID)
	if _, err := stream.Write([]byte(message)); err != nil {
		return fmt.Errorf("failed to write: %w", err)
	}

	buf := make([]byte, 1024)
	n, err := io.ReadFull(stream, buf[:len(message)+18])
	if err != nil && err != io.ErrUnexpectedEOF {
		return fmt.Errorf("failed to read: %w", err)
	}

	log.Printf("  [%s] Stream %d: Sent %d bytes, received %d bytes",
		ispName, streamID, len(message), n)

	return nil
}
```

---

## Automated Data Collection Script

### Script: `/home/ross/hafid/quic27/scripts/collect_training_data.sh`

```bash
#!/bin/bash

# Training Data Collection Script for LSTM MP-QUIC
# This script runs all scenarios and collects metrics

set -e

DATA_DIR="/data"
SESSION_PREFIX=$(date +%Y%m%d_%H%M%S)
mkdir -p "$DATA_DIR"

echo "=========================================="
echo "LSTM Training Data Collection"
echo "Session: $SESSION_PREFIX"
echo "=========================================="

# Function to run a single scenario
run_scenario() {
    local SCENARIO_NAME=$1
    local SCENARIO0=$2
    local SCENARIO1=$3
    local DURATION=$4

    echo ""
    echo "--------------------------------------"
    echo "Running: $SCENARIO_NAME"
    echo "ISP0: $SCENARIO0"
    echo "ISP1: $SCENARIO1"
    echo "Duration: $DURATION"
    echo "--------------------------------------"

    # Set environment variables for client
    export SCENARIO_LABEL="$SCENARIO_NAME"
    export SESSION_ID="${SESSION_PREFIX}_${SCENARIO_NAME}"

    # Run with timeout
    timeout "$DURATION" \
        SCENARIO0="$SCENARIO0" \
        SCENARIO1="$SCENARIO1" \
        CLIENT=my-quic-client \
        ./run.sh || true

    # Give containers time to cleanup
    sleep 5

    echo "✓ Completed: $SCENARIO_NAME"
}

# ========================================
# DELAY VARIATION SCENARIOS
# ========================================
echo ""
echo "========== DELAY VARIATION =========="

run_scenario "D001_delay_20ms" \
    "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D002_delay_50ms" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D003_delay_100ms" \
    "simple-p2p --delay=100ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=100ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D004_asym_20_100" \
    "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=100ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D005_asym_100_20" \
    "simple-p2p --delay=100ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=20ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D006_delay_extreme" \
    "simple-p2p --delay=200ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D007_delay_150ms" \
    "simple-p2p --delay=150ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=150ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "D008_mixed_delay" \
    "simple-p2p --delay=30ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=80ms --bandwidth=10Mbps --queue=10" \
    "5m"

# ========================================
# PACKET LOSS SCENARIOS
# ========================================
echo ""
echo "========== PACKET LOSS =========="

run_scenario "L001_loss_0.1%" \
    "drop-rate --rate=0.001" \
    "drop-rate --rate=0.001" \
    "5m"

run_scenario "L002_loss_0.5%" \
    "drop-rate --rate=0.005" \
    "drop-rate --rate=0.005" \
    "5m"

run_scenario "L003_loss_1%" \
    "drop-rate --rate=0.01" \
    "drop-rate --rate=0.01" \
    "5m"

run_scenario "L004_loss_2%" \
    "drop-rate --rate=0.02" \
    "drop-rate --rate=0.02" \
    "5m"

run_scenario "L005_asym_loss" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "drop-rate --rate=0.02" \
    "5m"

run_scenario "L006_reverse_loss" \
    "drop-rate --rate=0.02" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "L007_extreme_loss" \
    "drop-rate --rate=0.05" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "L008_near_ideal" \
    "drop-rate --rate=0.0001" \
    "drop-rate --rate=0.0001" \
    "5m"

# ========================================
# BANDWIDTH VARIATION SCENARIOS
# ========================================
echo ""
echo "========== BANDWIDTH VARIATION =========="

run_scenario "B001_bw_1Mbps" \
    "simple-p2p --delay=50ms --bandwidth=1Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=1Mbps --queue=10" \
    "5m"

run_scenario "B002_bw_5Mbps" \
    "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10" \
    "5m"

run_scenario "B003_bw_10Mbps" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "B004_bw_50Mbps" \
    "simple-p2p --delay=50ms --bandwidth=50Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=50Mbps --queue=10" \
    "5m"

run_scenario "B005_bw_100Mbps" \
    "simple-p2p --delay=50ms --bandwidth=100Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=100Mbps --queue=10" \
    "5m"

run_scenario "B006_asym_bw" \
    "simple-p2p --delay=50ms --bandwidth=1Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=100Mbps --queue=10" \
    "5m"

run_scenario "B007_reverse_bw" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=1Mbps --queue=10" \
    "5m"

run_scenario "B008_mixed_bw" \
    "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=50Mbps --queue=10" \
    "5m"

# ========================================
# COMBINED REALISTIC SCENARIOS
# ========================================
echo ""
echo "========== COMBINED REALISTIC =========="

run_scenario "C001_4g_wifi" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=100ms --bandwidth=5Mbps --queue=10" \
    "5m"

run_scenario "C002_fiber_4g" \
    "simple-p2p --delay=30ms --bandwidth=50Mbps --queue=10" \
    "simple-p2p --delay=80ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "C003_poor_both" \
    "simple-p2p --delay=100ms --bandwidth=5Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10" \
    "5m"

run_scenario "C004_excel_terrible" \
    "simple-p2p --delay=20ms --bandwidth=100Mbps --queue=10" \
    "simple-p2p --delay=150ms --bandwidth=1Mbps --queue=10" \
    "5m"

run_scenario "C005_degraded" \
    "simple-p2p --delay=80ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=80ms --bandwidth=10Mbps --queue=10" \
    "5m"

run_scenario "C006_good_sym" \
    "simple-p2p --delay=40ms --bandwidth=25Mbps --queue=10" \
    "simple-p2p --delay=60ms --bandwidth=25Mbps --queue=10" \
    "5m"

run_scenario "C007_sat_fiber" \
    "simple-p2p --delay=200ms --bandwidth=2Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=50Mbps --queue=10" \
    "5m"

run_scenario "C008_sudden_deg" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "simple-p2p --delay=50ms --bandwidth=10Mbps --queue=10" \
    "5m"

# ========================================
# SUMMARY
# ========================================
echo ""
echo "=========================================="
echo "Data Collection Complete!"
echo "Session: $SESSION_PREFIX"
echo "=========================================="
echo ""
echo "Data files location: $DATA_DIR"
echo "To view collected files:"
echo "  ls -lh $DATA_DIR/metrics_*.csv"
echo ""
echo "To merge all CSV files:"
echo "  cat $DATA_DIR/metrics_*.csv > $DATA_DIR/training_data_$SESSION_PREFIX.csv"
echo ""
```

---

## Data Preprocessing

### Preprocessing Script: `/home/ross/hafid/quic27/scripts/preprocess_data.py`

```python
#!/usr/bin/env python3
"""
Preprocess collected metrics data for LSTM training.
Generates sequences and handles normalization.
"""

import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, MinMaxScaler
import pickle
import os
from pathlib import Path

def load_and_merge_data(data_dir):
    """Load all CSV files and merge them."""
    all_files = list(Path(data_dir).glob("metrics_*.csv"))

    if not all_files:
        raise FileNotFoundError(f"No metrics files found in {data_dir}")

    dfs = []
    for file in all_files:
        df = pd.read_csv(file)
        dfs.append(df)

    merged = pd.concat(dfs, ignore_index=True)
    print(f"Loaded {len(all_files)} files, total rows: {len(merged)}")
    return merged

def clean_data(df):
    """Remove invalid data and handle missing values."""
    # Remove rows with missing critical values
    df = df.dropna(subset=['rtt', 'path_id'])

    # Remove invalid RTT values
    df = df[(df['rtt'] > 0) & (df['rtt'] < 10000)]  # 0 < RTT < 10s

    # Remove extreme loss rates (likely errors)
    df = df[df['loss_rate'] <= 1.0]

    # Fill missing values with forward fill
    df = df.fillna(method='ffill')

    # Fill remaining NaN with 0
    df = df.fillna(0)

    print(f"After cleaning: {len(df)} rows")
    return df

def create_sequences(df, seq_length=20, prediction_horizon=10):
    """
    Create sequences for LSTM training.

    Args:
        df: Input dataframe
        seq_length: Number of timesteps for input (default: 20)
        prediction_horizon: Number of timesteps to predict (default: 10)

    Returns:
        X, y: Input and target arrays
    """
    # Group by path_id to create per-path sequences
    result_x = []
    result_y = []
    result_path_ids = []

    for path_id in df['path_id'].unique():
        path_data = df[df['path_id'] == path_id].sort_values('timestamp')

        # Select features
        features = ['rtt', 'rtt_var', 'min_rtt', 'loss_rate', 'bandwidth']
        data = path_data[features].values

        # Create sliding window sequences
        for i in range(len(data) - seq_length - prediction_horizon + 1):
            # Input sequence
            X = data[i:i + seq_length]

            # Target: predict RTT at prediction_horizon steps ahead
            y = data[i + seq_length:i + seq_length + prediction_horizon, 0]  # RTT column

            result_x.append(X)
            result_y.append(y)
            result_path_ids.append(path_id)

    X = np.array(result_x)
    y = np.array(result_y)

    print(f"Created {len(X)} sequences")
    print(f"X shape: {X.shape}, y shape: {y.shape}")

    return X, y, np.array(result_path_ids)

def normalize_data(X_train, X_val, X_test):
    """Normalize features using StandardScaler."""
    # Reshape for scaling: (samples, timesteps, features) -> (samples * timesteps, features)
    train_reshaped = X_train.reshape(-1, X_train.shape[-1])
    val_reshaped = X_val.reshape(-1, X_val.shape[-1])
    test_reshaped = X_test.reshape(-1, X_test.shape[-1])

    # Fit scaler on training data only
    scaler = StandardScaler()
    train_scaled = scaler.fit_transform(train_reshaped)
    val_scaled = scaler.transform(val_reshaped)
    test_scaled = scaler.transform(test_reshaped)

    # Reshape back
    X_train_norm = train_scaled.reshape(X_train.shape)
    X_val_norm = val_scaled.reshape(X_val.shape)
    X_test_norm = test_scaled.reshape(X_test.shape)

    return X_train_norm, X_val_norm, X_test_norm, scaler

def split_data(X, y, train_ratio=0.7, val_ratio=0.15):
    """Split data into train, validation, and test sets."""
    n = len(X)

    # Split indices (not random to preserve temporal order)
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))

    X_train, y_train = X[:train_end], y[:train_end]
    X_val, y_val = X[train_end:val_end], y[train_end:val_end]
    X_test, y_test = X[val_end:], y[val_end:]

    print(f"Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    return X_train, X_val, X_test, y_train, y_val, y_test

def save_processed_data(X_train, X_val, X_test, y_train, y_val, y_test,
                       scaler, output_dir):
    """Save processed data and scaler."""
    os.makedirs(output_dir, exist_ok=True)

    # Save numpy arrays
    np.save(os.path.join(output_dir, 'X_train.npy'), X_train)
    np.save(os.path.join(output_dir, 'X_val.npy'), X_val)
    np.save(os.path.join(output_dir, 'X_test.npy'), X_test)
    np.save(os.path.join(output_dir, 'y_train.npy'), y_train)
    np.save(os.path.join(output_dir, 'y_val.npy'), y_val)
    np.save(os.path.join(output_dir, 'y_test.npy'), y_test)

    # Save scaler
    with open(os.path.join(output_dir, 'scaler.pkl'), 'wb') as f:
        pickle.dump(scaler, f)

    print(f"Saved processed data to {output_dir}")

def main():
    data_dir = "/data"
    output_dir = "/data/processed"

    print("=" * 50)
    print("Data Preprocessing for LSTM Training")
    print("=" * 50)

    # Load data
    df = load_and_merge_data(data_dir)

    # Clean data
    df = clean_data(df)

    # Create sequences
    X, y, path_ids = create_sequences(df, seq_length=20, prediction_horizon=10)

    # Split data
    X_train, X_val, X_test, y_train, y_val, y_test = split_data(X, y)

    # Normalize
    X_train_norm, X_val_norm, X_test_norm, scaler = normalize_data(
        X_train, X_val, X_test
    )

    # Save processed data
    save_processed_data(
        X_train_norm, X_val_norm, X_test_norm,
        y_train, y_val, y_test,
        scaler, output_dir
    )

    print("\n" + "=" * 50)
    print("Preprocessing Complete!")
    print("=" * 50)

if __name__ == "__main__":
    main()
```

---

## Quick Start Data Collection

### 1. Initial Quick Test (10 minutes)
```bash
# Run a few quick scenarios to verify data collection
./scripts/collect_training_data.sh | grep -E "(Running|Completed|Error)"
```

### 2. Full Data Collection (4 hours)
```bash
# Run complete scenario matrix
nohup ./scripts/collect_training_data.sh > data_collection.log 2>&1 &

# Monitor progress
tail -f data_collection.log
```

### 3. Verify Collected Data
```bash
# Check data files
ls -lh /data/metrics_*.csv

# View sample data
head -n 5 /data/metrics_*.csv | tail -n 3

# Count total rows
cat /data/metrics_*.csv | wc -l
```

### 4. Preprocess for Training
```bash
python3 /home/ross/hafid/quic27/scripts/preprocess_data.py
```

---

## Data Quality Checklist

Before training, verify:

- [ ] Minimum 100,000 data points collected
- [ ] All 37 scenarios completed successfully
- [ ] No missing files or corrupted CSVs
- [ ] RTT values within reasonable range (10ms - 1000ms)
- [ ] Loss rates between 0 and 1
- [ ] Bandwidth values realistic (check for spikes/errors)
- [ ] Both paths (0 and 1) have balanced data
- [ ] Temporal ordering preserved in sequences

---

## Troubleshooting

### Issue: No data files created
**Solution:** Check Docker container volume mounts for `/data`

### Issue: Missing metrics values
**Solution:** Verify quic-go version supports `ConnectionStats()`

### Issue: Out of memory during collection
**Solution:** Process data in batches, increase container memory limit

### Issue: CSV has inconsistent columns
**Solution:** Ensure all collectors use same header structure
