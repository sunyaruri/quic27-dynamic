# Dual-Path Agricultural QUIC Solution

## Problem
Only one network path (either sim or sim-1) was working, but both WiFi and 4G paths are needed for handover simulation.

## Root Cause Analysis

### The Architecture
The system uses **two separate ns-3 simulators**, each handling one network path:

```
┌─────────────┐         ┌─────────┐         ┌─────────────┐
│   Client    │◄───────►│  sim    │◄───────►│    Server   │
│193.167.0.100│  WiFi   │(ISP0)   │  WiFi   │193.167.100.1│
│  (eth0)     │         │         │         │   (eth0)    │
└─────────────┘         └─────────┘         └─────────────┘
       ▲                                          ▲
       │                                          │
       ▼                                          ▼
┌─────────────┐         ┌─────────┐         ┌─────────────┐
│   Client    │◄───────►│ sim-1   │◄───────►│    Server   │
│193.167.4.100│   4G    │(ISP1)   │   4G    │193.167.6.100│
│  (eth1)     │         │         │         │   (eth1)    │
└─────────────┘         └─────────┘         └─────────────┘
```

### How It Works

1. **sim** (WiFi/ISP0):
   - Connects to `leftnet0` (193.167.0.0/24) and `rightnet0` (193.167.100.0/24)
   - Runs scenario from `SCENARIO0` env var
   - Port: 57832

2. **sim-1** (4G/ISP1):
   - Connects to `leftnet1` (193.167.4.0/24) and `rightnet1` (193.167.6.0/24)
   - Runs scenario from `SCENARIO1` env var
   - Port: 57833

3. **Client** (agri-sensor):
   - Has TWO interfaces: eth0 (193.167.0.100) and eth1 (193.167.4.100)
   - Policy-based routing sends packets from each IP out the correct interface
   - Internal handover logic switches between WiFi and 4G based on simulated RSSI

4. **Server** (agri-gateway):
   - Has TWO interfaces: eth0 (193.167.100.100) and eth1 (193.167.6.100)
   - Listens on 0.0.0.0:4242 (all interfaces)
   - Can receive connections from either path

## The Fix

### Key Issue: Environment Variables Must Be Set Before Build

The `docker-compose.yml` uses variable substitution for build paths:
```yaml
client:
  build: ./$CLIENT    # Needs CLIENT env var
  
server:
  build: ./$SERVER    # Needs SERVER env var
```

**BEFORE:** The test scripts set `CLIENT` and `SERVER` AFTER the build step, causing Docker to look for Dockerfiles in the wrong location.

**AFTER:** The fixed scripts set these variables BEFORE any `docker compose` command.

## Usage

### Option 1: Fixed Interactive Script
```bash
./test-agriculture-interactive.sh
```

### Option 2: Fixed Quick Test
```bash
./test-agriculture.sh
```

### Option 3: New Dual-Path Script
```bash
./test-agriculture-dualpath.sh
```

### Skip Build (Faster)
```bash
SKIP_BUILD=true ./test-agriculture-dualpath.sh
```

## Verification

To verify both paths are working:

```bash
# Check network interfaces on client
docker logs quic27-client | grep -E "(WiFi|4G|eth)"

# Check routing rules
docker logs quic27-client | grep -A 20 "Final routing rules"

# Check gateway received messages from both paths
docker logs quic27-server | grep -E "Via WiFi|Via 4G"

# Check handover events
docker logs quic27-client | grep -i handover
```

## Expected Behavior

1. **Start (0-60s)**: Client connects via WiFi, sends sensor data
2. **Handover (~80s)**: WiFi RSSI drops below threshold, client switches to 4G
3. **Continue (80s+)**: Client sends data via 4G

The server should receive messages from both paths and detect the failover event.

## Troubleshooting

### If only one path works:

1. **Check simulators are running:**
   ```bash
   docker ps | grep quic27
   ```

2. **Check routing on client:**
   ```bash
   docker compose -p quic27 exec client ip rule show
   docker compose -p quic27 exec client ip route show table 100
   docker compose -p quic27 exec client ip route show table 101
   ```

3. **Test connectivity:**
   ```bash
   # From client, test WiFi path
   docker compose -p quic27 exec client ping -c 3 193.167.100.100
   
   # From client, test 4G path
   docker compose -p quic27 exec client ping -c 3 193.167.6.100
   ```

4. **Check simulator logs:**
   ```bash
   docker logs quic27-sim
   docker logs quic27-sim-1
   ```

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| `failed to read dockerfile` | CLIENT/SERVER not set before build | Set env vars before `docker compose build` |
| Only WiFi works | sim-1 not running or routing wrong | Check sim-1 logs, verify routing table 101 |
| Only 4G works | sim not running or routing wrong | Check sim logs, verify routing table 100 |
| No handover | Simulation time too short | Increase SIM_TIME to 120+ seconds |

## Files Changed

1. `test-agriculture.sh` - Fixed to set env vars before build
2. `test-agriculture-interactive.sh` - Fixed to set env vars before build
3. `test-agriculture-dualpath.sh` - New comprehensive test script
4. `test-network-debug.sh` - New network debugging script
