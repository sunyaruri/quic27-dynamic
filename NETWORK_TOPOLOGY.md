# QUIC Agricultural Network Topology

## Dual-ISP Setup (WiFi + 4G)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              DOCKER COMPOSE NETWORK                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────┐         ┌──────────────┐         ┌──────────────┐         │
│  │   CLIENT     │         │     SIM      │         │    SERVER    │         │
│  │ (agri-sensor)│◄───────►│  (ISP0/WiFi) │◄───────►│ (agri-gateway│         │
│  │              │  eth0   │              │  eth1   │              │         │
│  │ 193.167.0.100│         │ 193.167.0.2  │         │193.167.100.100         │
│  │              │         │       ▼      │         │              │         │
│  │              │         │  193.167.100.2         │              │         │
│  └──────────────┘         └──────────────┘         └──────────────┘         │
│         │                          │                                               │
│         │ eth1                     │                                               │
│         ▼                          │                                               │
│  ┌──────────────┐         ┌────────┴───┐                                            │
│  │    SIM-1     │         │   SIM-2    │ (unused)                                   │
│  │  (ISP1/4G)   │◄────────┘            │                                            │
│  │              │  eth0                │                                            │
│  │ 193.167.4.2  │                      │                                            │
│  │       ▼      │                      │                                            │
│  │  193.167.6.2 │                      │                                            │
│  └──────────────┘                      │                                            │
│         │                              │                                            │
│         │ eth1                         │                                            │
│         ▼                              │                                            │
│  ┌──────────────┐                      │                                            │
│  │    SERVER    │◄─────────────────────┘                                            │
│  │ (agri-gateway)│                                                                   │
│  │              │                                                                   │
│  │ 193.167.6.100│                                                                   │
│  └──────────────┘                                                                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## IP Address Mapping

### ISP0 (WiFi) - Network: 193.167.0.0/16 + 193.167.100.0/24
| Container | Interface | IP Address | Purpose |
|-----------|-----------|------------|---------|
| client (agri-sensor) | eth0 | 193.167.0.100 | Client WiFi interface |
| sim | eth0 | 193.167.0.2 | Simulator left side |
| sim | eth1 | 193.167.100.2 | Simulator right side |
| server (agri-gateway) | eth0 | 193.167.100.100 | Server WiFi interface |

### ISP1 (4G) - Network: 193.167.4.0/16 + 193.167.6.0/24
| Container | Interface | IP Address | Purpose |
|-----------|-----------|------------|---------|
| client (agri-sensor) | eth1 | 193.167.4.100 | Client 4G interface |
| sim-1 | eth0 | 193.167.4.2 | Simulator left side |
| sim-1 | eth1 | 193.167.6.2 | Simulator right side |
| server (agri-gateway) | eth1 | 193.167.6.100 | Server 4G interface |

## QUIC Connection Endpoints

| ISP | Client Endpoint | Server Endpoint | Protocol |
|-----|-----------------|-----------------|----------|
| ISP0 (WiFi) | 193.167.0.100:0 | 193.167.100.100:4242 | QUIC |
| ISP1 (4G) | 193.167.4.100:0 | 193.167.6.100:4242 | QUIC |

## File Locations

### Scenarios (Must exist in BOTH sim and sim-1)
- `sim/scenarios/agriculture-handover/` - WiFi path scenario
- `sim-1/scenarios/agriculture-handover/` - 4G path scenario

### Helper Files (Different IPs for each sim)
- `sim/scenarios/helper/quic-network-simulator-helper.cc` - ISP0 IPs
- `sim-1/scenarios/helper/quic-network-simulator-helper.cc` - ISP1 IPs

## Test Configuration

### SCENARIO0 (ISP0/WiFi via sim)
```bash
agriculture-handover \
  --bandwidth=50Mbps \
  --delay=2ms \
  --signal-based=true \
  --rssi-threshold=-85 \
  --speed=5 \
  --path-loss=3.5
```

### SCENARIO1 (ISP1/4G via sim-1)
```bash
agriculture-handover \
  --cellular-bw=10Mbps \
  --cellular-delay=50ms
```

## Data Flow

1. **Client** (agri-sensor) has two interfaces:
   - eth0 (193.167.0.100) → connects through sim (WiFi)
   - eth1 (193.167.4.100) → connects through sim-1 (4G)

2. **Server** (agri-gateway) has two interfaces:
   - eth0 (193.167.100.100) ← receives from sim (WiFi)
   - eth1 (193.167.6.100) ← receives from sim-1 (4G)

3. **Failover Process**:
   - Client tries WiFi first (ISP0)
   - When WiFi RSSI drops below threshold, sim disables WiFi link
   - Client detects timeout and fails over to 4G (ISP1)
   - Connection continues via sim-1 (4G)

## Verification Commands

```bash
# Check all scenarios exist in both sim directories
ls sim/scenarios/agriculture-handover/
ls sim-1/scenarios/agriculture-handover/

# Verify IP configurations
grep -r "193.167" sim/scenarios/helper/quic-network-simulator-helper.cc
grep -r "193.167" sim-1/scenarios/helper/quic-network-simulator-helper.cc

# Check client configuration
grep "localIP" agri-sensor/main.go

# Check server configuration
grep "server" agri-sensor/main.go | head -5
```

## Status

| Component | Location | Status |
|-----------|----------|--------|
| agriculture-handover (sim) | sim/scenarios/agriculture-handover/ | ✅ |
| agriculture-handover (sim-1) | sim-1/scenarios/agriculture-handover/ | ✅ |
| signal-monitor | Both sim and sim-1 | ✅ |
| agri-sensor | agri-sensor/main.go | ✅ |
| agri-gateway | agri-gateway/main.go | ✅ |
| test-agriculture.sh | quic27/test-agriculture.sh | ✅ |

**Ready for dual-ISP simulation!**
