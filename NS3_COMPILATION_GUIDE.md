# NS-3 Agriculture Scenario - Compilation Guide

**Date:** February 16, 2026  
**NS-3 Version:** 3.46.1  
**Build System:** CMake (ns3)

---

## Critical Fix Applied

### Issue Found & Fixed
**Problem:** Missing `NS_OBJECT_ENSURE_REGISTERED` macro in ErrorModel  
**Impact:** Would cause "undefined reference" linking errors  
**Fix:** Added macro to both `sim` and `sim-1` versions

```cpp
// Added to agriculture-error-model.cc in BOTH sim and sim-1
NS_OBJECT_ENSURE_REGISTERED(AgricultureErrorModel);
```

---

## Compilation Checklist

### ✅ Pre-Compilation Requirements

| Requirement | Status | Location |
|-------------|--------|----------|
| NS_OBJECT_ENSURE_REGISTERED | ✅ Fixed | All .cc files |
| GetTypeId() method | ✅ Present | error-model, signal-monitor |
| NS_LOG_COMPONENT_DEFINE | ✅ Present | All .cc files |
| CMakeLists.patch | ✅ Present | sim/CMakeLists.patch |
| Helper files | ✅ Present | sim/helper/, sim-1/helper/ |
| Scenario files | ✅ Present | sim/scenarios/agriculture-handover/ |
| Scenario in sim-1 | ✅ Copied | sim-1/scenarios/agriculture-handover/ |

### ✅ File Structure

```
sim/
├── CMakeLists.patch                    # Patches scratch build
├── Dockerfile                          # Ubuntu 24.04 + NS-3.46.1
├── run.sh                              # Container entrypoint
└── scenarios/
    ├── helper/                         # QUIC helper classes
    │   ├── quic-network-simulator-helper.cc
    │   ├── quic-network-simulator-helper.h
    │   ├── quic-packet.cc
    │   ├── quic-packet.h
    │   ├── quic-point-to-point-helper.cc
    │   └── quic-point-to-point-helper.h
    └── agriculture-handover/           # OUR SCENARIO
        ├── agriculture-error-model.cc  # Fixed ✅
        ├── agriculture-error-model.h
        ├── agriculture-handover.cc     # Main scenario
        ├── signal-monitor.cc           # LSTM data collection
        ├── signal-monitor.h
        └── README.md

sim-1/
└── scenarios/
    ├── helper/                         # Same as sim (different IPs)
    └── agriculture-handover/           # Copied ✅
```

---

## How the Build Works

### Docker Build Process

```dockerfile
# 1. Download and extract NS-3.46.1
ADD ns-3.46.1.tar.bz2 → /ns3

# 2. Configure NS-3 with CMake
RUN ./ns3 configure --build-profile=release --out=out/

# 3. Apply CMake patch (includes helper files)
COPY CMakeLists.patch .
RUN patch -d scratch < CMakeLists.patch

# 4. Copy scenarios (including agriculture-handover)
COPY scenarios scratch/

# 5. Build ALL scenarios
RUN ./ns3 build

# 6. Strip version prefix from binaries
RUN find out/scratch -name "ns3.46.1-*" | xargs -n2 mv
```

### CMakeLists.patch Function

The patch modifies `scratch/CMakeLists.txt` to:
1. Include helper files from `helper/` directory
2. Exclude `helper/` from being treated as a scenario
3. Link helper files with each scenario binary

```cmake
# Patched content:
file(GLOB helper_files CONFIGURE_DEPENDS ${scratch_dirname}/../helper/*)
list(APPEND source_files ${helper_files})
```

This allows scenarios to use shared helper classes.

---

## Compilation Steps

### Method 1: Docker Build (Recommended)

```bash
cd /home/ross/hafid/research26/quic27

# Build the simulator image
docker build -t quic-network-simulator:local ./sim

# If you see errors, check:
# 1. NS_OBJECT_ENSURE_REGISTERED is present
# 2. All header files have include guards
# 3. No syntax errors in .cc files
```

### Method 2: Local NS-3 Build (For Development)

```bash
# Assuming NS-3.46.1 is installed at /ns3
cd /ns3

# 1. Clean previous build (if needed)
rm -rf out/

# 2. Configure
./ns3 configure --build-profile=release --out=out/

# 3. Apply patch
cp /home/ross/hafid/research26/quic27/sim/CMakeLists.patch scratch/
patch -d scratch < scratch/CMakeLists.patch

# 4. Copy scenarios
cp -r /home/ross/hafid/research26/quic27/sim/scenarios/* scratch/

# 5. Build specific target
./ns3 build scratch-agriculture-handover

# 6. Check binary exists
ls -la out/scratch/agriculture-handover/
```

---

## Common Compilation Errors & Fixes

### Error 1: "undefined reference to `vtable for...`"
**Cause:** Missing `NS_OBJECT_ENSURE_REGISTERED`  
**Fix:** ✅ Already applied

### Error 2: "error: 'GetTypeId' is not a member of..."
**Cause:** Header not included or method not declared  
**Fix:** Check `#include` statements

### Error 3: "fatal error: ns3/...h: No such file"
**Cause:** Missing NS-3 module dependency  
**Fix:** Add module to CMakeLists.txt LIBRARIES_TO_LINK

### Error 4: "multiple definition of..."
**Cause:** Implementation in header file  
**Fix:** Move implementation to .cc file

### Error 5: "program 'agriculture-handover' not found"
**Cause:** Scenario not in scratch directory  
**Fix:** Check directory structure

---

## Verification Steps

### Before Docker Build

```bash
cd /home/ross/hafid/research26/quic27

# 1. Check all required files exist
ls sim/scenarios/agriculture-handover/*.cc
ls sim/scenarios/agriculture-handover/*.h
ls sim/scenarios/helper/*.cc

# 2. Verify NS_OBJECT_ENSURE_REGISTERED
grep "NS_OBJECT_ENSURE_REGISTERED" sim/scenarios/agriculture-handover/*.cc

# 3. Check sim-1 also has the files
ls sim-1/scenarios/agriculture-handover/
```

### During Docker Build

```bash
# Build with verbose output
docker build --progress=plain -t quic-network-simulator:local ./sim 2>&1 | tee build.log

# Watch for:
# - "Building target scratch/agriculture-handover..."
# - No "error:" or "undefined reference" messages
# - "Successfully built" at the end
```

### After Docker Build

```bash
# 1. Check image exists
docker images | grep quic-network-simulator

# 2. Run container and check binary
docker run --rm quic-network-simulator:local ls -la /ns3/scratch/

# 3. Look for agriculture-handover binary
docker run --rm quic-network-simulator:local ls /ns3/scratch/agriculture-handover/
```

---

## Quick Test

```bash
cd /home/ross/hafid/research26/quic27

# Build images
docker build -t quic-network-simulator:local ./sim
docker build -t quic-network-simulator-sim1:local ./sim-1
docker build -t agri-sensor:local ./agri-sensor
docker build -t agri-gateway:local ./agri-gateway

# Run quick test
MODE=signal SIM_TIME=60 ./test-agriculture.sh
```

---

## NS-3 Version Compatibility

| Component | Version | Notes |
|-----------|---------|-------|
| NS-3 | 3.46.1 | Uses CMake (not waf) |
| Ubuntu | 24.04 | Base image |
| CMake | 3.x | Via apt |
| Build Profile | release | Optimized |

---

## Status: ✅ READY FOR COMPILATION

All critical fixes applied:
- [x] NS_OBJECT_ENSURE_REGISTERED added to ErrorModel
- [x] All files present in sim/ and sim-1/
- [x] Helper files linked correctly
- [x] CMakeLists.patch configured

**Next Step:** Run `docker build` to verify compilation
