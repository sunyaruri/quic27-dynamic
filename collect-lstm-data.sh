#!/bin/bash
#
# LSTM Training Data Collection Script
# Runs multiple simulations with varying parameters to generate diverse training data
#

set -e

SIM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="$SIM_DIR/logs/lstm-data"

echo "=============================================="
echo "LSTM Training Data Collection"
echo "=============================================="
echo ""

# Create data directory
mkdir -p "$DATA_DIR"

# Build Docker images once
echo "[1/4] Building Docker images..."
docker build -t quic-network-simulator:local "$SIM_DIR/sim" 2>&1 | tail -3
docker build -t agri-sensor:local "$SIM_DIR/agri-sensor" 2>&1 | tail -3
docker build -t agri-gateway:local "$SIM_DIR/agri-gateway" 2>&1 | tail -3

# Configuration matrix for diverse training data
declare -a SPEEDS=(3 5 8 10 15)           # m/s - different tractor speeds
declare -a PATH_LOSSES=(2.5 3.0 3.5 4.0)  # Path loss exponents
declare -a RSSI_THRESHOLDS=(-80 -82 -85 -88 -90)  # dBm
declare -a SIM_TIMES=(180 240 300)        # seconds

TOTAL_RUNS=$((${#SPEEDS[@]} * ${#PATH_LOSSES[@]} * ${#RSSI_THRESHOLDS[@]} * ${#SIM_TIMES[@]}))
RUN_COUNT=0

echo "[2/4] Starting data collection..."
echo "Total simulation runs: $TOTAL_RUNS"
echo ""

# Main data collection loop
for SPEED in "${SPEEDS[@]}"; do
    for PL in "${PATH_LOSSES[@]}"; do
        for RSSI_THRESH in "${RSSI_THRESHOLDS[@]}"; do
            for SIM_TIME in "${SIM_TIMES[@]}"; do
                RUN_COUNT=$((RUN_COUNT + 1))
                
                # Generate unique filename for this run
                FILENAME="train_s${SPEED}_pl${PL}_r${RSSI_THRESH}_t${SIM_TIME}"
                OUTPUT_FILE="/logs/lstm-data/${FILENAME}.csv"
                
                echo "[$RUN_COUNT/$TOTAL_RUNS] Running: speed=${SPEED}m/s, path_loss=${PL}, rssi_thresh=${RSSI_THRESH}dBm, time=${SIM_TIME}s"
                
                # Configure scenario
                export SCENARIO0="agriculture-handover --signal-based=true --rssi-threshold=$RSSI_THRESH --speed=$SPEED --path-loss=$PL --sim-time=$SIM_TIME --output=$OUTPUT_FILE"
                export SCENARIO1="agriculture-handover --cellular-bw=10Mbps --cellular-delay=50ms"
                export CLIENT="agri-sensor"
                export SERVER="agri-gateway"
                export CLIENT_LOGS="/logs/agri-sensor"
                export SERVER_LOGS="/logs/agri-gateway"
                
                # Run simulation silently
                cd "$SIM_DIR"
                timeout $((SIM_TIME + 60)) ./run.sh > /dev/null 2>&1 || true
                
                # Check if data was generated
                if [ -f "$DATA_DIR/${FILENAME}.csv" ]; then
                    SAMPLES=$(wc -l < "$DATA_DIR/${FILENAME}.csv" 2>/dev/null || echo "0")
                    echo "  ✓ Generated: ${SAMPLES} samples"
                else
                    echo "  ✗ No data file"
                fi
                
                # Brief pause between runs
                sleep 2
            done
        done
    done
done

echo ""
echo "[3/4] Data collection complete!"
echo ""

# Merge all training files
echo "[4/4] Merging training datasets..."
MERGED_FILE="$DATA_DIR/lstm_training_merged.csv"

# Create header
FIRST_FILE=$(ls -1 "$DATA_DIR"/train_*.csv 2>/dev/null | head -1)
if [ -n "$FIRST_FILE" ]; then
    head -1 "$FIRST_FILE" > "$MERGED_FILE"
    
    # Append all data (skip headers)
    for f in "$DATA_DIR"/train_*.csv; do
        tail -n +2 "$f" >> "$MERGED_FILE"
    done
    
    TOTAL_SAMPLES=$(wc -l < "$MERGED_FILE")
    echo "✓ Merged dataset: $MERGED_FILE"
    echo "  Total samples: $TOTAL_SAMPLES"
else
    echo "✗ No training files found"
fi

echo ""
echo "=============================================="
echo "Data Collection Summary"
echo "=============================================="
echo ""
echo "Individual run files:"
ls -lh "$DATA_DIR"/train_*.csv 2>/dev/null | wc -l | xargs echo "  Count:"

echo ""
echo "Merged dataset: $MERGED_FILE"
echo ""
echo "Next steps:"
echo "  1. Analyze data: python3 analysis/analyze_training_data.py --input $MERGED_FILE"
echo "  2. Train LSTM: (implement lstm_training.py)"
echo ""
