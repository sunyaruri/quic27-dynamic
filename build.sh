#!/bin/bash

# Build script for QUIC Network Simulator

set -e

echo "=================================="
echo "QUIC Network Simulator Build"
echo "=================================="
echo ""

# Check if docker is running
if ! docker info > /dev/null 2>&1; then
    echo "Error: Docker is not running. Please start Docker and try again."
    exit 1
fi

# Set default values
export CLIENT=${CLIENT:-my-quic-client}
export SERVER=${SERVER:-my-quic-server}

echo "Configuration:"
echo "  Client: $CLIENT"
echo "  Server: $SERVER"
echo ""

# Check if Go is installed
if ! command -v go &> /dev/null; then
    echo "Warning: Go is not installed. Skipping local binary build."
    echo "Docker build will compile Go code (slower)."
    echo ""
    BUILD_LOCAL=false
else
    echo "Go version: $(go version)"
    echo ""
    BUILD_LOCAL=true
fi

# Build Go binaries locally (faster)
if [ "$BUILD_LOCAL" = true ]; then
    echo "=================================="
    echo "Building Go binaries locally..."
    echo "=================================="

    # Build client
    echo ""
    echo "Building $CLIENT..."
    cd $CLIENT
    go mod init quic-client 2>/dev/null || true
    go get github.com/quic-go/quic-go@latest
    go mod tidy
    go build -o quic-client main.go
    chmod +x quic-client
    go build -o quic-server server.go
    chmod +x quic-server
    cd ..
    echo "✓ Client binaries: $CLIENT/quic-client, $CLIENT/quic-server"

    # Build server
    echo ""
    echo "Building $SERVER..."
    cd $SERVER
    go mod init quic-server 2>/dev/null || true
    go get github.com/quic-go/quic-go@latest
    go mod tidy
    go build -o quic-server main.go
    chmod +x quic-server
    cd ..
    echo "✓ Server binary: $SERVER/quic-server"

    # Build client0
    echo ""
    echo "Building client0..."
    cd client0
    go mod init quic-client0 2>/dev/null || true
    go get github.com/quic-go/quic-go@latest
    go mod tidy
    go build -o quic-client main.go
    chmod +x quic-client
    cd ..
    echo "✓ Client0 binary: client0/quic-client"

    echo ""
    echo "✓ Go binaries built successfully!"
fi

# Build Docker images
echo ""
echo "=================================="
echo "Building Docker images..."
echo "=================================="

# Ask user what to build
echo "What would you like to build?"
echo "1) All images (sim, sim-1, sim2, client, client0, server)"
echo "2) Simulators only (sim, sim-1, sim2 [simple router])"
echo "3) Client only (client, client0)"
echo "4) Server only"
echo "5) Skip Docker build"
read -p "Enter choice [1-5]: " choice

case $choice in
    1)
        echo ""
        echo "Building all images..."
        docker compose -p quic27 build sim sim-1 sim2 client client0 server
        echo ""
        echo "✓ All images built successfully!"
        echo "  Note: sim2 is now a simple router (not ns-3)"
        ;;
    2)
        echo ""
        echo "Building simulator images..."
        docker compose -p quic27 build sim sim-1 sim2
        echo "✓ Simulator images built successfully!"
        echo "  Note: sim2 is now a simple router (not ns-3)"
        ;;
    3)
        echo ""
        echo "Building client images..."
        docker compose -p quic27 build client client0
        echo "✓ Client images built successfully!"
        ;;
    4)
        echo ""
        echo "Building server image..."
        docker compose -p quic27 build server
        echo "✓ Server image built successfully!"
        ;;
    5)
        echo ""
        echo "Skipping Docker build."
        ;;
    *)
        echo "Invalid choice. Exiting."
        exit 1
        ;;
esac

echo ""
echo "=================================="
echo "Build Summary"
echo "=================================="
docker images | grep -E "REPOSITORY|quic-network-simulator|$CLIENT|$SERVER"
echo ""

echo "Next steps:"
echo "  Run the simulation:"
echo "    ./run.sh"
echo ""
echo "  Or specify custom scenarios:"
echo "    SCENARIO0=\"simple-p2p --delay=10ms\" SCENARIO1=\"simple-p2p --delay=50ms\" SCENARIO2=\"simple-p2p --delay=100ms\" ./run.sh"
echo ""
