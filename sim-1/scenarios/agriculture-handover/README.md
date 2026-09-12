# Agriculture Handover Scenario

Simulates tractor moving from barn WiFi to field 4G coverage with real QUIC.

## Usage

```bash
SCENARIO0="agriculture-handover \
  --bandwidth=50Mbps \
  --delay=2ms \
  --cellular-bw=10Mbps \
  --cellular-delay=50ms \
  --cutoff=100 \
  --sim-time=300" \
./run.sh
```

## Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| bandwidth | 50Mbps | WiFi bandwidth |
| delay | 2ms | WiFi latency |
| cellular-bw | 10Mbps | 4G bandwidth |
| cellular-delay | 50ms | 4G latency |
| cutoff | 100s | Time until WiFi drops (simulates leaving range) |
| sim-time | 300s | Total simulation time |

## How It Works

1. **Initial State (t=0 to cutoff):** Both WiFi and 4G links active
2. **Handover (t=cutoff):** WiFi link disabled (simulates out of range)
3. **After Handover:** Only 4G link active

The scenario tests QUIC connection migration when the primary path (WiFi) fails.
