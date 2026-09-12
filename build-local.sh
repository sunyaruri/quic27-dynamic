#!/bin/bash

# Build Go binaries locally, then copy to Docker images

set -e

echo "=================================="
echo "Building QUIC binaries locally..."
echo "=================================="

# Check if Go is installed
if ! command -v go &> /dev/null; then
    echo "Error: Go is not installed. Please install Go first."
    echo "Visit: https://go.dev/dl/"
    exit 1
fi

echo "Go version: $(go version)"

# Build client
echo ""
echo "Building client..."
cd my-quic-client
go mod init quic-client 2>/dev/null || true
go get github.com/quic-go/quic-go@latest
go mod tidy
go build -o quic-client main.go
chmod +x quic-client
echo "✓ Client binary: my-quic-client/quic-client"
cd ..

# Build server
echo ""
echo "Building server..."
cd my-quic-server
go mod init quic-server 2>/dev/null || true
go get github.com/quic-go/quic-go@latest
go mod tidy
go build -o quic-server main.go
chmod +x quic-server
echo "✓ Server binary: my-quic-server/quic-server"
cd ..

echo ""
echo "=================================="
echo "Build complete!"
echo "=================================="
echo ""
echo "Now run: ./run.sh"
