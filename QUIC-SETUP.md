# QUIC Network Simulator - Custom Build Setup

This setup uses the quic-network-simulator framework with custom-built Docker images for:
1. **ns3 Simulator** - Built from the `sim/` folder (not Docker Hub)
2. **HTTP Client** - Custom implementation in `my-quic-client/`
3. **HTTP Server** - Custom implementation in `my-quic-server/`

> **Note:** This simplified setup uses HTTP/TCP to demonstrate the ns-3 network simulator functionality. For full QUIC/HTTP3 testing, you can replace the client/server implementations with QUIC-enabled applications.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        QUIC Network Simulator                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  +──────────────┐         +─────────────┐         +─────────────┐ │
│  │    Client    │         │  Simulator  │         │    Server   │ │
│  │              │         │     (ns3)   │         │             │ │
│  │  193.167.0.  │────────▶│  .0.2       │────────▶│  193.167.100 │ │
│  │     100      │ leftnet │    .100.2   │ rightnet│     .100    │ │
│  +──────────────┘         +─────────────┘         +─────────────┘ │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

## Prerequisites

- Docker and Docker Compose installed
- At least 4GB of free disk space for Docker images
- Build tools (for compiling ns3 in the sim image)

## Directory Structure

```
/home/alip/quic/
├── docker-compose.yml          # Main orchestration (modified)
├── sim/                        # ns3 simulator (builds locally)
│   ├── Dockerfile
│   ├── run.sh
│   └── scenarios/              # Network simulation scenarios
├── my-quic-client/             # Custom QUIC client
│   ├── Dockerfile
│   ├── run_endpoint.sh
│   └── setup.sh
├── my-quic-server/             # Custom QUIC server
│   ├── Dockerfile
│   ├── run_endpoint.sh
│   └── setup.sh
└── logs/                       # Generated logs (created at runtime)
    ├── client/
    ├── server/
    └── sim/
```

## Building the Images

### Build All Images

```bash
CLIENT=my-quic-server SERVER=my-quic-server docker-compose build
```

### Build Individual Images

```bash
# Build simulator image (takes ~15-20 minutes)
docker-compose build sim

# Build client image
docker-compose build client

# Build server image
docker-compose build server
```

## Running Simulations

### Simple Point-to-Point

```bash
CLIENT=my-quic-client \
SERVER=my-quic-server \
SCENARIO="simple-p2p --delay=15ms --bandwidth=10Mbps --queue=25" \
docker-compose up
```

### With Custom Parameters

```bash
CLIENT=my-quic-client \
CLIENT_PARAMS="--help" \
SERVER=my-quic-server \
SERVER_PARAMS="--help" \
SCENARIO="simple-p2p --delay=50ms --bandwidth=1Mbps --queue=50" \
docker-compose up
```

### Available Scenarios

Located in `sim/scenarios/`:
- `simple-p2p` - Simple point-to-point link
- `drop-rate` - Configurable packet drop rate
- `tcp-cross-traffic` - TCP cross-traffic
- `udp-cross-traffic` - UDP cross-traffic
- `corrupt-rate` - Configurable packet corruption rate
- `blackhole` - Blackhole routing
- `rebind` - Address rebinding
- `droplist` - Drop specific packets

## Accessing Containers

### While Running

```bash
# Access client shell
docker exec -it client /bin/bash

# Access server shell
docker exec -it server /bin/bash

# Access simulator shell
docker exec -it sim /bin/bash
```

### Viewing Logs

```bash
# Client logs
tail -f logs/client/*.log

# Server logs
tail -f logs/server/*.log

# Simulator logs
tail -f logs/sim/*.log
```

## Testing Connection

From within the client container:
```bash
# Test HTTP connection
curl http://server4/

# Test ping
ping server4

# Use nc for basic TCP testing
nc -zv server4 80
```

### To Upgrade to Full QUIC/HTTP3

Replace the client and server Dockerfiles with QUIC implementations:

1. **For the server**: Install nginx with HTTP/3 module or use a QUIC server like `quiche`
2. **For the client**: Install curl with HTTP/3 support or use `quiche` client tools

Example QUIC implementations to consider:
- [quiche](https://github.com/cloudflare/quiche) - Cloudflare's QUIC implementation
- [msquic](https://github.com/microsoft/msquic) - Microsoft's QUIC library
- [lsquic](https://github.com/litespeedtech/lsquic) - LiteSpeed's QUIC library

## Network Configuration

### Client Network
- IPv4: 193.167.0.100
- IPv6: fd00:cafe:cafe:0::100
- Gateway: 193.167.0.2 (simulator)

### Server Network
- IPv4: 193.167.100.100
- IPv6: fd00:cafe:cafe:100::100
- Gateway: 193.167.100.2 (simulator)

### Simulator Network
- Left (client side):
  - IPv4: 193.167.0.2
  - IPv6: fd00:cafe:cafe:0::2
- Right (server side):
  - IPv4: 193.167.100.2
  - IPv6: fd00:cafe:cafe:100::2

## Cleanup

```bash
# Stop and remove containers
docker-compose down

# Remove volumes
docker-compose down -v

# Remove images (free space)
docker rmi quic-network-simulator:local my-quic-client my-quic-server
```

## Modifying the Implementation

### To Change the Client

1. Edit `my-quic-client/Dockerfile` or `my-quic-client/run_endpoint.sh`
2. Rebuild: `CLIENT=my-quic-client docker-compose build client`
3. Restart: `docker-compose up client`

### To Change the Server

1. Edit `my-quic-server/Dockerfile` or `my-quic-server/run_endpoint.sh`
2. Rebuild: `SERVER=my-quic-server docker-compose build server`
3. Restart: `docker-compose up server`

### To Use a Different QUIC Implementation

1. Create a new directory (e.g., `my-quic-impl/`)
2. Add:
   - `Dockerfile` - Build your QUIC implementation
   - `run_endpoint.sh` - Script to start client/server
   - `setup.sh` - Network setup script
3. Use in docker-compose: `CLIENT=my-quic-impl SERVER=my-quic-impl`

## Troubleshooting

### Images Not Found
- Ensure images are built: `docker images | grep quic`
- Rebuild if needed

### Container Won't Start
- Check logs: `docker-compose logs [service]`
- Verify ports aren't in use
- Ensure networks exist: `docker network ls`

### QUIC Connection Fails
- Verify simulator is running: `docker exec sim ps aux`
- Check routing in containers: `docker exec client route -n`
- Test with TCP first: `curl -v http://server4:443/`

### Build Fails
- Ensure sufficient disk space
- Check Docker daemon is running
- Try with `--no-cache`: `docker-compose build --no-cache`

## Key Changes from Original

1. **Simulator Image**: Built from `./sim` instead of pulling from Docker Hub
2. **Custom Endpoints**: `my-quic-client` and `my-quic-server` with nginx and curl
3. **HTTP/3 Support**: Configured in both client and server
4. **Self-signed Certificates**: Auto-generated for testing

## References

- [QUIC Network Simulator](https://github.com/quic-interop/quic-network-simulator)
- [ns-3 Network Simulator](https://www.nsnam.org/)
- [QUIC Protocol](https://quicwg.org/)
