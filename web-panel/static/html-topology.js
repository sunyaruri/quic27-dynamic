// HTML-based Network Topology with Container Cards
// Clean topology layout with visible connections

(function() {
    'use strict';

    console.log('HTML Topology: Script loaded');

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    function init() {
        console.log('HTML Topology: Initializing');
        window.htmlTopologyInstance = new HTMLTopology();
        console.log('HTML Topology: Initialization complete');
    }

    // Fixed positions (in pixels from container edges)
    // Layout: Client0 -> SIM2 -> Client -> [SIM/SIM-1] -> Server
    const TOPOLOGY_HEIGHT = 380;
    
    // Network links with subnet information
    const networkLinks = [
        { from: 'client0', to: 'sim2', network: 'leftnet2', subnet: '193.167.8.0/24' },
        { from: 'sim2', to: 'client', network: 'rightnet2', subnet: '193.167.12.0/24' },
        { from: 'client', to: 'sim', network: 'leftnet', subnet: '193.167.0.0/24' },
        { from: 'client', to: 'sim-1', network: 'leftnet1', subnet: '193.167.4.0/24' },
        { from: 'sim', to: 'server', network: 'rightnet', subnet: '193.167.100.0/24' },
        { from: 'sim-1', to: 'server', network: 'rightnet1', subnet: '193.167.6.0/24' }
    ];

    // Network interface mapping - which subnet each node uses for each network
    const nodeNetworkIPs = {
        client0: [
            { network: 'leftnet2', prefix: '193.167.8.' }
        ],
        sim2: [
            { network: 'leftnet2', prefix: '193.167.8.' },
            { network: 'rightnet2', prefix: '193.167.12.' }
        ],
        client: [
            { network: 'rightnet2', prefix: '193.167.12.' },
            { network: 'leftnet', prefix: '193.167.0.' },
            { network: 'leftnet1', prefix: '193.167.4.' }
        ],
        sim: [
            { network: 'leftnet', prefix: '193.167.0.' },
            { network: 'rightnet', prefix: '193.167.100.' }
        ],
        'sim-1': [
            { network: 'leftnet1', prefix: '193.167.4.' },
            { network: 'rightnet1', prefix: '193.167.6.' }
        ],
        server: [
            { network: 'rightnet', prefix: '193.167.100.' },
            { network: 'rightnet1', prefix: '193.167.6.' }
        ]
    };

    // Node display configuration
    const nodeConfig = {
        client0: { icon: '💻', label: 'Client0' },
        sim2: { icon: '🔀', label: 'SIM2' },
        client: { icon: '💻', label: 'Client' },
        sim: { icon: '⚙️', label: 'SIM (ISP0)' },
        'sim-1': { icon: '⚙️', label: 'SIM-1 (ISP1)' },
        server: { icon: '🖥️', label: 'Server' }
    };

    class HTMLTopology {
        constructor() {
            this.container = null;
            this.svg = null;
            this.nodesContainer = null;
            this.nodes = new Map();
            this.containerData = [];
            this.width = 0;
            this.height = TOPOLOGY_HEIGHT;

            this.init();
        }

        init() {
            this.container = document.querySelector('.topology-main-container');
            if (!this.container) {
                console.error('HTML Topology: Container not found');
                return;
            }

            // Clear and setup container
            this.container.innerHTML = '';
            this.container.style.height = this.height + 'px';

            // Create SVG for lines (background)
            this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            this.svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;';
            this.container.appendChild(this.svg);

            // Create nodes container (foreground)
            this.nodesContainer = document.createElement('div');
            this.nodesContainer.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;z-index:2;';
            this.container.appendChild(this.nodesContainer);

            // Handle resize
            const resizeObserver = new ResizeObserver(() => {
                this.width = this.container.offsetWidth;
                if (this.containerData.length > 0) {
                    this.render();
                }
            });
            resizeObserver.observe(this.container);

            this.width = this.container.offsetWidth;
            console.log('HTML Topology: Setup complete, width:', this.width);
        }

        update(containerData) {
            console.log('HTML Topology: Update with', containerData.length, 'containers');
            this.containerData = containerData;
            this.render();
        }

        getNodePositions() {
            const w = this.width;
            const h = this.height;
            
            // Calculate horizontal positions with better spacing
            const x1 = 80;                    // Client0
            const x2 = w * 0.22;              // SIM2
            const x3 = w * 0.42;              // Client
            const x4 = w * 0.68;              // SIM, SIM-1
            const x5 = w - 80;                // Server

            return {
                client0: { x: x1, y: h / 2 },
                sim2: { x: x2, y: h / 2 },
                client: { x: x3, y: h / 2 },
                sim: { x: x4, y: h * 0.22 },
                'sim-1': { x: x4, y: h * 0.78 },
                server: { x: x5, y: h / 2 }
            };
        }

        render() {
            this.nodesContainer.innerHTML = '';
            this.svg.innerHTML = '';
            this.nodes.clear();

            const positions = this.getNodePositions();

            // Draw connections first (behind nodes)
            this.drawConnections(positions);

            // Then create node elements
            this.containerData.forEach(container => {
                const config = nodeConfig[container.name];
                const pos = positions[container.name];
                if (!config || !pos) return;

                const node = this.createNode(container, config, pos);
                this.nodesContainer.appendChild(node);
                this.nodes.set(container.name, { element: node, ...pos, data: container });
            });
        }

        createNode(container, config, pos) {
            const isRunning = container.state === 'running';
            const borderColor = isRunning ? '#10b981' : (container.state === 'not_created' ? '#6b7280' : '#ef4444');
            const bgGradient = isRunning 
                ? 'linear-gradient(180deg, #1e293b 0%, #064e3b 100%)'
                : (container.state === 'not_created' 
                    ? 'linear-gradient(180deg, #1e293b 0%, #374151 100%)'
                    : 'linear-gradient(180deg, #1e293b 0%, #7f1d1d 100%)');

            // Get network interfaces for this node
            const networkInterfaces = nodeNetworkIPs[container.name] || [];
            
            // Match IPs to networks
            let ipLines = [];
            if (container.ip_addresses && container.ip_addresses.length > 0) {
                const ipv4List = container.ip_addresses
                    .filter(ip => ip.includes('IPv4'))
                    .map(ip => ip.split(' ')[0]);
                
                networkInterfaces.forEach(iface => {
                    const matchedIP = ipv4List.find(ip => ip.startsWith(iface.prefix));
                    if (matchedIP) {
                        ipLines.push({ network: iface.network, ip: matchedIP });
                    }
                });
            }

            // Determine card width based on content
            const hasMultipleIPs = ipLines.length > 1;
            const cardWidth = hasMultipleIPs ? 130 : 115;

            const node = document.createElement('div');
            node.style.cssText = `
                position: absolute;
                left: ${pos.x}px;
                top: ${pos.y}px;
                transform: translate(-50%, -50%);
                width: ${cardWidth}px;
                background: ${bgGradient};
                border: 2px solid ${borderColor};
                border-radius: 8px;
                padding: 8px 6px;
                text-align: center;
                box-shadow: 0 4px 15px rgba(0,0,0,0.5);
                cursor: pointer;
                transition: transform 0.2s, box-shadow 0.2s;
                z-index: 10;
            `;

            // Hover effect
            node.addEventListener('mouseenter', () => {
                node.style.transform = 'translate(-50%, -50%) scale(1.08)';
                node.style.boxShadow = '0 8px 30px rgba(0,0,0,0.7)';
                node.style.zIndex = '20';
            });
            node.addEventListener('mouseleave', () => {
                node.style.transform = 'translate(-50%, -50%)';
                node.style.boxShadow = '0 4px 15px rgba(0,0,0,0.5)';
                node.style.zIndex = '10';
            });

            // Build IP display HTML with network labels
            let ipHtml = '';
            if (ipLines.length > 0) {
                ipHtml = '<div style="margin-top:4px;border-top:1px solid rgba(255,255,255,0.1);padding-top:4px;">';
                ipLines.forEach(item => {
                    ipHtml += `<div style="font-size:7px;color:#9ca3af;margin-top:2px;">${item.network}</div>`;
                    ipHtml += `<div style="font-size:8px;color:#10b981;font-family:monospace;">${item.ip}</div>`;
                });
                ipHtml += '</div>';
            }

            node.innerHTML = `
                <div style="font-size:20px;margin-bottom:2px;">${config.icon}</div>
                <div style="font-size:11px;font-weight:600;color:#fff;margin-bottom:2px;">${config.label}</div>
                <div style="font-size:9px;color:#9ca3af;text-transform:capitalize;">${container.state}</div>
                <div style="width:8px;height:8px;border-radius:50%;background:${borderColor};margin:4px auto;${isRunning ? 'box-shadow:0 0 10px ' + borderColor : ''}"></div>
                ${ipHtml}
            `;

            return node;
        }

        drawConnections(positions) {
            // Create SVG defs for glow effect
            const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
            defs.innerHTML = `
                <filter id="glow-active" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="4" result="blur"/>
                    <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
            `;
            this.svg.appendChild(defs);

            networkLinks.forEach(link => {
                const fromPos = positions[link.from];
                const toPos = positions[link.to];
                if (!fromPos || !toPos) return;

                // Check container states
                const fromData = this.containerData.find(c => c.name === link.from);
                const toData = this.containerData.find(c => c.name === link.to);
                const fromRunning = fromData?.state === 'running';
                const toRunning = toData?.state === 'running';
                const isActive = fromRunning && toRunning;
                const color = isActive ? '#10b981' : '#ef4444';

                // Draw line
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', fromPos.x);
                line.setAttribute('y1', fromPos.y);
                line.setAttribute('x2', toPos.x);
                line.setAttribute('y2', toPos.y);
                line.setAttribute('stroke', color);
                line.setAttribute('stroke-width', '3');
                line.setAttribute('stroke-linecap', 'round');
                if (isActive) {
                    line.setAttribute('filter', 'url(#glow-active)');
                }
                this.svg.appendChild(line);

                // Calculate midpoint and perpendicular offset for label
                const midX = (fromPos.x + toPos.x) / 2;
                const midY = (fromPos.y + toPos.y) / 2;
                
                const dx = toPos.x - fromPos.x;
                const dy = toPos.y - fromPos.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                const offsetDist = len > 200 ? 30 : 20;
                const offsetX = len > 0 ? (-dy / len) * offsetDist : 0;
                const offsetY = len > 0 ? (dx / len) * offsetDist : offsetDist;

                const labelX = midX + offsetX;
                const labelY = midY + offsetY;
                
                // Label background
                const textWidth = 100;
                const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                rect.setAttribute('x', labelX - textWidth / 2);
                rect.setAttribute('y', labelY - 16);
                rect.setAttribute('width', textWidth);
                rect.setAttribute('height', 32);
                rect.setAttribute('rx', '4');
                rect.setAttribute('fill', 'rgba(15, 23, 42, 0.95)');
                rect.setAttribute('stroke', color);
                rect.setAttribute('stroke-width', '1');
                this.svg.appendChild(rect);

                // Network name text
                const text1 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                text1.setAttribute('x', labelX);
                text1.setAttribute('y', labelY - 3);
                text1.setAttribute('text-anchor', 'middle');
                text1.setAttribute('fill', '#fff');
                text1.setAttribute('font-size', '10');
                text1.setAttribute('font-weight', 'bold');
                text1.setAttribute('font-family', 'Arial, sans-serif');
                text1.textContent = link.network;
                this.svg.appendChild(text1);

                // Subnet text
                const text2 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                text2.setAttribute('x', labelX);
                text2.setAttribute('y', labelY + 10);
                text2.setAttribute('text-anchor', 'middle');
                text2.setAttribute('fill', '#10b981');
                text2.setAttribute('font-size', '9');
                text2.setAttribute('font-family', 'Consolas, monospace');
                text2.textContent = link.subnet;
                this.svg.appendChild(text2);
            });
        }
    }

    // Export
    window.HTMLTopology = HTMLTopology;
    console.log('HTML Topology: Class defined');
})();
