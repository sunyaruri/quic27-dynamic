#!/bin/bash

# Cleanup script for QUIC Network Simulator

echo "=================================="
echo "QUIC Network Simulator Cleanup"
echo "=================================="
echo ""

# Ask what to clean
echo "What would you like to clean?"
echo "1) Stop containers only"
echo "2) Stop containers and remove volumes"
echo "3) Stop containers, remove volumes, and remove networks"
echo "4) Full cleanup (including images)"
echo "5) View current Docker resources"
read -p "Enter choice [1-5]: " choice

case $choice in
    1)
        echo ""
        echo "Stopping containers..."
        docker compose stop
        echo "✓ Containers stopped."
        ;;
    2)
        echo ""
        echo "Stopping containers and removing volumes..."
        docker compose down -v
        echo "✓ Containers and volumes removed."
        ;;
    3)
        echo ""
        echo "Stopping containers, removing volumes and networks..."
        docker compose down -v
        docker network prune -f
        echo "✓ Containers, volumes, and networks removed."
        ;;
    4)
        echo ""
        echo "Performing full cleanup..."
        docker compose down -v
        echo "Removing images..."
        docker rmi quic-network-simulator:local my-quic-client my-quic-server 2>/dev/null || true
        docker network prune -f
        echo "✓ Full cleanup complete."
        ;;
    5)
        echo ""
        echo "=== Docker Containers ==="
        docker ps -a | grep -E "CONTAINER|client|server|sim" || echo "No containers found"
        echo ""
        echo "=== Docker Images ==="
        docker images | grep -E "REPOSITORY|quic" || echo "No images found"
        echo ""
        echo "=== Docker Networks ==="
        docker network ls | grep -E "NETWORK|leftnet|rightnet" || echo "No networks found"
        echo ""
        echo "=== Docker Volumes ==="
        docker volume ls | grep -E "VOLUME|quic" || echo "No volumes found"
        ;;
    *)
        echo "Invalid choice. Exiting."
        exit 1
        ;;
esac

echo ""
echo "Cleanup complete."
