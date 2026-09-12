# Routing Issue Analysis and Solutions

## Problem Identified

The ns-3 `simple-p2p` scenario does NOT properly configure routing between the two networks:

**sim (WiFi):**
- Left node (eth0): 193.167.0.2/24
- Left node (p2p): 193.167.50.x/24
- Right node (p2p): 193.167.50.y/24
- Right node (eth1): 193.167.100.2/24
- **Missing:** Route from 193.167.0.0/24 to 193.167.100.0/24

**sim-1 (4G):**
- Left node (eth0): 193.167.4.2/24
- Left node (p2p): 193.167.5.x/24
- Right node (p2p): 193.167.5.y/24
- Right node (eth1): 193.167.6.2/24
- **Missing:** Route from 193.167.4.0/24 to 193.167.6.0/24

## Why Global Routing Failed

`Ipv4GlobalRoutingHelper::PopulateRoutingTables()` was called but didn't add cross-network routes because:
1. The point-to-point links are created AFTER the EmuFdNetDevices
2. The global routing only sees directly connected networks
3. Static routes must be explicitly added

## Solution Options

### Option 1: Fix simple-p2p.cc (Requires Rebuild)

Add explicit static routes in the scenario:

```cpp
// After p2p.Install(...)
Ptr<Ipv4> leftIpv4 = leftNode->GetObject<Ipv4>();
Ptr<Ipv4> rightIpv4 = rightNode->GetObject<Ipv4>();

// Add cross-network routes
leftStaticRouting->AddNetworkRouteTo(
  Ipv4Address("193.167.100.0"), Ipv4Mask("255.255.255.0"),
  rightP2pIp, leftP2pIf);

rightStaticRouting->AddNetworkRouteTo(
  Ipv4Address("193.167.0.0"), Ipv4Mask("255.255.255.0"),
  leftP2pIp, rightP2pIf);
```

**Status:** Code updated but build takes ~10 minutes.

### Option 2: Use agriculture-handover Scenario (RECOMMENDED)

The `agriculture-handover` scenario creates BOTH WiFi and 4G links in a single simulator with proper routing. This scenario:
- Creates WiFi link (high bandwidth, can be disabled)
- Creates 4G link (lower bandwidth, always available)
- Handles handover internally based on signal strength
- Works correctly because both links are in the same ns-3 instance

**Usage:**
```bash
export SCENARIO0="agriculture-handover \
  --bandwidth=50Mbps \
  --delay=2ms \
  --cellular-bw=10Mbps \
  --cellular-delay=50ms \
  --signal-based=true \
  --rssi-threshold=-85 \
  --speed=5 \
  --sim-time=120"
```

### Option 3: Manual Route Injection

Add routes in the client/server containers to bypass the routing issue:

```bash
# On client - add host routes
ip route add 193.167.100.100 via 193.167.0.2  # WiFi path
ip route add 193.167.6.100 via 193.167.4.2     # 4G path

# On server - add host routes  
ip route add 193.167.0.100 via 193.167.100.2  # WiFi path
ip route add 193.167.4.100 via 193.167.6.2     # 4G path
```

## Recommended Approach

Use **Option 2 (agriculture-handover)** for agricultural testing because:
1. It's already built and working
2. It provides realistic handover behavior
3. Both WiFi and 4G are in one simulator, so routing works correctly
4. Signal-based handover is more realistic than simple on/off

## Test Commands

```bash
# Build the fixed scenario (if using Option 1)
./test-routing-fix.sh

# Or run with agriculture-handover (Option 2)
./test-agriculture-single-sim.sh
```
