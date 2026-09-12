// Network Topology Diagram for QUIC Network Simulator
// Professional implementation with robust rendering

(function() {
    'use strict';

    console.log('Network Topology: Script loaded');

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    function init() {
        console.log('Network Topology: Initializing');

        const canvas = document.getElementById('topology-canvas');
        if (!canvas) {
            console.error('Network Topology: Canvas element not found');
            return;
        }

        console.log('Network Topology: Canvas found, creating topology');
        const topology = new NetworkTopology('topology-canvas');

        // Make it globally accessible for updates
        window.networkTopologyInstance = topology;

        console.log('Network Topology: Initialization complete');
    }

    // Topology data structure
    const topologyData = {
        nodes: [
            { id: 'client0', name: 'Client0', type: 'client', icon: '💻', x: 120, y: 325 },
            { id: 'sim2', name: 'SIM2', type: 'router', icon: '🔀', x: 370, y: 325 },
            { id: 'client', name: 'Client', type: 'client', icon: '💻', x: 620, y: 325 },
            { id: 'sim', name: 'SIM ISP0', type: 'simulator', icon: '⚙️', x: 870, y: 175 },
            { id: 'sim-1', name: 'SIM ISP1', type: 'simulator', icon: '⚙️', x: 870, y: 475 },
            { id: 'server', name: 'Server', type: 'server', icon: '🖥️', x: 1120, y: 325 }
        ],
        links: [
            { source: 'client0', target: 'sim2', label: 'leftnet2' },
            { source: 'sim2', target: 'client', label: 'rightnet2' },
            { source: 'client', target: 'sim', label: 'ISP0' },
            { source: 'client', target: 'sim-1', label: 'ISP1' },
            { source: 'sim', target: 'server', label: 'ISP0' },
            { source: 'sim-1', target: 'server', label: 'ISP1' }
        ]
    };

    class NetworkTopology {
        constructor(canvasId) {
            console.log('NetworkTopology: Constructor called for', canvasId);

            this.canvas = document.getElementById(canvasId);
            if (!this.canvas) {
                console.error('NetworkTopology: Canvas not found');
                return;
            }

            this.ctx = this.canvas.getContext('2d');
            if (!this.ctx) {
                console.error('NetworkTopology: Could not get 2d context');
                return;
            }

            this.nodes = new Map();
            this.links = [];
            this.scale = 1;
            this.offsetX = 0;
            this.offsetY = 0;
            this.isInitialized = false;

            // Initialize immediately
            this.init();
        }

        init() {
            console.log('NetworkTopology.init() called');

            // Wait for next frame to ensure container is sized
            requestAnimationFrame(() => {
                // Set canvas size explicitly
                this.resize();
                console.log('NetworkTopology: Canvas size set to', this.canvas.width, 'x', this.canvas.height);

                // Load topology data
                this.loadTopology(topologyData);
                console.log('NetworkTopology: Data loaded, nodes:', this.nodes.size, 'links:', this.links.length);

                // Initial draw
                this.draw();
                console.log('NetworkTopology: Initial draw complete');

                // Setup resize handler
                window.addEventListener('resize', () => {
                    requestAnimationFrame(() => {
                        this.resize();
                        this.draw();
                    });
                });

                this.isInitialized = true;
            });
        }

        resize() {
            const container = this.canvas.parentElement;
            if (!container) {
                console.warn('NetworkTopology.resize(): No container found');
                return;
            }

            // Get actual display size
            const rect = container.getBoundingClientRect();
            const width = rect.width || 800; // Fallback to reasonable default
            const height = rect.height || 600;

            // Ensure minimum size
            const finalWidth = Math.max(width, 400);
            const finalHeight = Math.max(height, 300);

            // Set canvas size (account for device pixel ratio)
            const dpr = window.devicePixelRatio || 1;
            this.canvas.width = finalWidth * dpr;
            this.canvas.height = finalHeight * dpr;

            // Scale context for high DPI displays
            this.ctx.scale(dpr, dpr);

            // Store logical size
            this.canvas.logicalWidth = finalWidth;
            this.canvas.logicalHeight = finalHeight;

            console.log('NetworkTopology.resize():', finalWidth, 'x', finalHeight, 'DPR:', dpr);

            // Calculate scale to fit topology
            const padding = 80;
            const topologyWidth = 1300;
            const topologyHeight = 650;

            const availableWidth = finalWidth - padding * 2;
            const availableHeight = finalHeight - padding * 2;

            // Ensure available space is positive
            const safeAvailableWidth = Math.max(availableWidth, 200);
            const safeAvailableHeight = Math.max(availableHeight, 150);

            const scaleX = safeAvailableWidth / topologyWidth;
            const scaleY = safeAvailableHeight / topologyHeight;

            // Use the smaller scale to fit, but keep it reasonable
            this.scale = Math.min(scaleX, scaleY);
            this.scale = Math.max(this.scale, 0.3); // Minimum scale to prevent tiny nodes
            this.scale = Math.min(this.scale, 1.5); // Maximum scale

            console.log('NetworkTopology: Scale =', this.scale);

            // Center the topology
            this.offsetX = (finalWidth - topologyWidth * this.scale) / 2;
            this.offsetY = (finalHeight - topologyHeight * this.scale) / 2;

            console.log('NetworkTopology: Offset =', this.offsetX, this.offsetY);
        }

        loadTopology(data) {
            // Load nodes
            data.nodes.forEach(nodeData => {
                const node = {
                    ...nodeData,
                    status: 'unknown',
                    state: 'not_created',
                    ipAddresses: []
                };
                this.nodes.set(nodeData.id, node);
            });

            // Load links
            this.links = data.links.map(linkData => ({
                ...linkData,
                status: 'unknown'
            }));
        }

        updateNodeStatus(containerStatus) {
            console.log('NetworkTopology.updateNodeStatus() with', containerStatus.length, 'containers');

            // Update node status from container status
            containerStatus.forEach(container => {
                const node = this.nodes.get(container.name);
                if (node) {
                    node.status = container.status;
                    node.state = container.state;
                    node.ipAddresses = container.ip_addresses || [];
                    console.log('  Node', container.name, 'state:', node.state);
                }
            });

            // Update link status based on connected nodes
            this.links.forEach(link => {
                const sourceNode = this.nodes.get(link.source);
                const targetNode = this.nodes.get(link.target);

                if (sourceNode && targetNode) {
                    if (sourceNode.state === 'running' && targetNode.state === 'running') {
                        link.status = 'active';
                    } else if (sourceNode.state === 'running' || targetNode.state === 'running') {
                        link.status = 'partial';
                    } else {
                        link.status = 'inactive';
                    }
                }
            });

            this.draw();
        }

        draw() {
            if (!this.canvas || !this.ctx) {
                console.error('NetworkTopology.draw(): Canvas or context not available');
                return;
            }

            const ctx = this.ctx;
            const width = this.canvas.logicalWidth;
            const height = this.canvas.logicalHeight;

            // Clear canvas
            ctx.clearRect(0, 0, width, height);

            // Transform function
            const transform = (x, y) => ({
                x: this.offsetX + x * this.scale,
                y: this.offsetY + y * this.scale
            });

            console.log('NetworkTopology.draw(): Drawing', this.links.length, 'links and', this.nodes.size, 'nodes');

            // Draw links first (so they appear behind nodes)
            this.links.forEach(link => {
                const sourceNode = this.nodes.get(link.source);
                const targetNode = this.nodes.get(link.target);

                if (!sourceNode || !targetNode) return;

                const from = transform(sourceNode.x, sourceNode.y);
                const to = transform(targetNode.x, targetNode.y);

                this.drawLink(ctx, from, to, link);
            });

            // Draw nodes
            this.nodes.forEach(node => {
                const pos = transform(node.x, node.y);
                this.drawNode(ctx, pos, node);
            });

            console.log('NetworkTopology.draw(): Draw complete');
        }

        drawLink(ctx, from, to, link) {
            // Determine color
            let color = '#666';
            if (link.status === 'active') color = '#10b981';
            else if (link.status === 'partial') color = '#f59e0b';
            else if (link.status === 'inactive') color = '#ef4444';

            // Draw line with glow effect
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;

            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.strokeStyle = color;
            ctx.lineWidth = 6 * this.scale;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.shadowBlur = 0; // Reset shadow

            // Draw label
            if (link.label) {
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;

                const fontSize = Math.max(12, 16 * this.scale);
                ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                const metrics = ctx.measureText(link.label);
                const padding = 10;
                const lineHeight = fontSize * 1.2;

                // Background
                ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
                ctx.fillRect(
                    midX - metrics.width / 2 - padding,
                    midY - lineHeight / 2 - padding / 2,
                    metrics.width + padding * 2,
                    lineHeight + padding
                );

                // Border
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 1;
                ctx.strokeRect(
                    midX - metrics.width / 2 - padding,
                    midY - lineHeight / 2 - padding / 2,
                    metrics.width + padding * 2,
                    lineHeight + padding
                );

                // Text
                ctx.fillStyle = '#fff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(link.label, midX, midY);
            }
        }

        drawNode(ctx, pos, node) {
            // Ensure scale is positive
            const safeScale = Math.max(this.scale, 0.1);

            // Determine colors
            let fillColor = '#4a5568';
            let strokeColor = '#2d3748';
            let glowColor = 'transparent';

            if (node.state === 'running') {
                fillColor = '#10b981';
                strokeColor = '#059669';
                glowColor = '#10b981';
            } else if (node.state === 'stopped' || node.state === 'exited') {
                fillColor = '#ef4444';
                strokeColor = '#dc2626';
                glowColor = '#ef4444';
            } else if (node.state === 'error') {
                fillColor = '#f97316';
                strokeColor = '#ea580c';
                glowColor = '#f97316';
            }

            // Draw glow
            if (node.state === 'running') {
                ctx.shadowColor = glowColor;
                ctx.shadowBlur = 20;
            }

            // Draw circle with safe radius calculation
            const radius = Math.max(30, Math.min(60, 60 * safeScale));
            if (radius <= 0) {
                console.warn('Invalid radius:', radius, 'scale:', safeScale);
                return;
            }

            ctx.beginPath();
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
            ctx.fillStyle = fillColor;
            ctx.fill();

            ctx.shadowBlur = 0; // Reset shadow for stroke

            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = Math.max(2, 6 * safeScale);
            ctx.stroke();

            // Inner highlight
            const innerRadius = radius * 0.85;
            if (innerRadius > 0) {
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, innerRadius, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
                ctx.lineWidth = 2;
                ctx.stroke();
            }

            // Draw icon
            if (node.icon) {
                const iconSize = Math.max(16, Math.min(48, 32 * safeScale));
                ctx.font = `${iconSize}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(node.icon, pos.x, pos.y - Math.max(8, 12 * safeScale));
            }

            // Draw name
            const nameSize = Math.max(10, Math.min(24, 16 * safeScale));
            ctx.font = `bold ${nameSize}px Arial, sans-serif`;
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(node.name, pos.x, pos.y + Math.max(16, 24 * safeScale));

            // Draw IP addresses if available
            if (node.ipAddresses && node.ipAddresses.length > 0 && safeScale > 0.5) {
                const ipSize = Math.max(8, Math.min(14, 11 * safeScale));
                ctx.font = `${ipSize}px "Courier New", monospace`;
                ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
                const ipY = pos.y + radius + Math.max(16, 20 * safeScale);

                node.ipAddresses.forEach((ip, index) => {
                    // Simplify IP display
                    const simpleIp = ip.split(' ')[0];
                    ctx.fillText(simpleIp, pos.x, ipY + index * Math.max(12, 14 * safeScale));
                });
            }

            // Status indicator
            const indicatorRadius = Math.max(4, Math.min(12, 8 * safeScale));
            const indicatorOffset = radius - indicatorRadius - 5;
            if (indicatorRadius > 0 && indicatorOffset > 0) {
                ctx.beginPath();
                ctx.arc(pos.x + indicatorOffset, pos.y - radius + indicatorRadius + 5,
                        indicatorRadius, 0, Math.PI * 2);
                ctx.fillStyle = node.state === 'running' ? '#10b981' :
                              node.state === 'not_created' ? '#6b7280' : '#ef4444';
                ctx.fill();
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }

        update(data) {
            console.log('NetworkTopology.update() called');
            this.updateNodeStatus(data);
        }
    }

    // Export to global scope
    window.NetworkTopology = NetworkTopology;

    console.log('Network Topology: Class defined and exported');
})();
