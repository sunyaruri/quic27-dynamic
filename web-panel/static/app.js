// QUIC Simulator Control Panel - Frontend Logic

(function() {
    'use strict';

    // API base URL
    const API_BASE = window.location.origin;

    // App state
    const state = {
        token: null,
        currentContainer: 'client',
        autoScroll: true,
        logStreamEnabled: true,  // Controls log polling - enabled by default
        statusInterval: null,
        scenarioPresets: null,
        logPollInterval: null,
        terminal: null,           // xterm.js terminal instance
        terminalSocket: null,     // WebSocket for shell
        terminalConnected: false,
        // File logs state
        currentFileLogType: 'client',
        fileLogAutoScroll: true,
        fileLogAutoRefresh: true,
        fileLogPollInterval: null,
        lastFileLogContent: '',
        // Topology state
        networkTopology: null
    };

    // DOM Elements (initialized when DOM is ready)
    let elements = {};

    // Utility Functions
    function formatTime(isoString) {
        const date = new Date(isoString);
        return date.toLocaleTimeString();
    }

    function showNotification(message, type = 'info') {
        if (elements.toast) {
            elements.toast.textContent = message;
            elements.toast.className = `toast ${type}`;
            setTimeout(() => {
                elements.toast.classList.add('hidden');
            }, 3000);
        }
    }

    function addActivity(message, type = 'info') {
        if (!elements.activityList) return;
        const item = document.createElement('div');
        item.className = `activity-item ${type}`;
        item.innerHTML = `
            <div class="activity-time">${formatTime(new Date().toISOString())}</div>
            <div>${message}</div>
        `;
        elements.activityList.insertBefore(item, elements.activityList.firstChild);

        // Keep only last 50 items
        while (elements.activityList.children.length > 50) {
            elements.activityList.removeChild(elements.activityList.lastChild);
        }
    }

    function setConnectionStatus(connected) {
        if (!elements.connectionStatus) return;
        if (connected) {
            elements.connectionStatus.className = 'status-indicator connected';
            elements.connectionStatus.textContent = 'Connected';
        } else {
            elements.connectionStatus.className = 'status-indicator disconnected';
            elements.connectionStatus.textContent = 'Disconnected';
        }
    }

    // API Functions
    async function apiRequest(endpoint, options = {}) {
        const url = `${API_BASE}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (state.token && !endpoint.includes('/login')) {
            headers['Authorization'] = `Bearer ${state.token}`;
        }

        try {
            const response = await fetch(url, { ...options, headers });
            if (response.status === 401) {
                logout();
                throw new Error('Unauthorized');
            }
            const data = await response.json();
            return { success: response.ok, data, status: response.status };
        } catch (error) {
            console.error('API request error:', error);
            return { success: false, error: error.message };
        }
    }

    // Authentication
    async function login(password) {
        const result = await apiRequest('/api/login', {
            method: 'POST',
            body: JSON.stringify({ password })
        });

        if (result.success && result.data.token) {
            state.token = result.data.token;
            sessionStorage.setItem('token', state.token);
            elements.loginScreen.classList.add('hidden');
            elements.dashboardScreen.classList.remove('hidden');
            addActivity('Logged in successfully', 'success');
            initTopology();  // Initialize topology diagram
            initTerminal();  // Initialize terminal
            renderScenarioParams('simple-p2p');  // Initialize scenario params
            await loadScenarios();
            await refreshStatus();
            startStatusPolling();
            loadLogs(state.currentContainer);
            startLogPolling();
            loadFileLogs(state.currentFileLogType);
            startFileLogPolling();
            return true;
        } else {
            elements.loginError.textContent = 'Invalid password';
            return false;
        }
    }

    function logout() {
        state.token = null;
        sessionStorage.removeItem('token');
        stopStatusPolling();
        stopLogPolling();
        disconnectTerminal();  // Clean up terminal connection
        elements.loginScreen.classList.remove('hidden');
        elements.dashboardScreen.classList.add('hidden');
    }

    // Status Management
    async function refreshStatus() {
        const result = await apiRequest('/api/status');
        if (result.success) {
            renderStatus(result.data.containers.containers);
            setConnectionStatus(true);
        } else {
            setConnectionStatus(false);
        }
    }

    function renderStatus(containers) {
        if (!elements.statusGrid) return;
        elements.statusGrid.innerHTML = '';

        containers.forEach(container => {
            const card = document.createElement('div');
            card.className = `status-card ${container.status}`;

            let ipHtml = '';
            if (container.ip_addresses && container.ip_addresses.length > 0) {
                ipHtml = '<div class="status-card-ips">';
                container.ip_addresses.forEach(ip => {
                    ipHtml += `<div class="status-card-ip">🌐 ${ip}</div>`;
                });
                ipHtml += '</div>';
            }

            card.innerHTML = `
                <div class="status-card-name">${container.name}</div>
                <div class="status-card-state">${container.state}</div>
                ${container.id ? `<div class="status-card-id">ID: ${container.id}</div>` : ''}
                ${ipHtml}
            `;
            elements.statusGrid.appendChild(card);
        });

        // Update topology with container status
        updateTopology(containers);
    }

    // Topology functions
    function initTopology() {
        console.log('initTopology() called');

        // Prefer HTML-based topology
        if (window.htmlTopologyInstance) {
            console.log('Using existing HTML topology instance');
            state.networkTopology = window.htmlTopologyInstance;
            return;
        }

        if (typeof HTMLTopology !== 'undefined') {
            console.log('Creating new HTMLTopology instance');
            state.networkTopology = new HTMLTopology();
            return;
        }

        console.error('HTMLTopology class not found');
    }

    function updateTopology(containers) {
        console.log('updateTopology() called with', containers.length, 'containers');

        // Use HTML topology instance
        if (window.htmlTopologyInstance) {
            console.log('Updating via HTML topology instance');
            window.htmlTopologyInstance.update(containers);
            return;
        }

        if (state.networkTopology && state.networkTopology.update) {
            console.log('Updating via state instance');
            state.networkTopology.update(containers);
            return;
        }

        console.warn('No topology instance available for update');
    }

    function startStatusPolling() {
        refreshStatus();
        state.statusInterval = setInterval(refreshStatus, 2000);
    }

    function stopStatusPolling() {
        if (state.statusInterval) {
            clearInterval(state.statusInterval);
            state.statusInterval = null;
        }
    }

    // Scenario Management
    async function loadScenarios() {
        const result = await apiRequest('/api/scenarios');
        if (result.success) {
            state.scenarioPresets = {};
            result.data.scenarios.forEach(scenario => {
                state.scenarioPresets[scenario.key || scenario.name.toLowerCase().replace(/[^a-z]/g, '-')] = scenario;
            });
        }
    }

    // Scenario configuration definitions
    const scenarioConfigs = {
        'simple-p2p': {
            params: [
                { name: 'delay', label: 'Delay', default: '1ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '2', type: 'number' }
            ]
        },
        'agriculture-handover': {
            params: [
                { name: 'delay', label: 'WiFi Delay', default: '2ms', type: 'text' },
                { name: 'bandwidth', label: 'WiFi Bandwidth', default: '50Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '100', type: 'number' },
                { name: 'cellular-delay', label: '4G Delay', default: '50ms', type: 'text' },
                { name: 'cellular-bw', label: '4G Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'signal-based', label: 'Signal-Based Handover', default: true, type: 'checkbox' },
                { name: 'rssi-threshold', label: 'RSSI Threshold (dBm)', default: '-85', type: 'number' },
                { name: 'cutoff', label: 'Time Cutoff (s) - if not signal-based', default: '100', type: 'number' },
                { name: 'speed', label: 'Tractor Speed (m/s)', default: '5', type: 'number' },
                { name: 'path-loss', label: 'Path Loss Exponent', default: '3.5', type: 'number', min: 1.5, max: 6 },
                { name: 'sim-time', label: 'Simulation Time (s)', default: '300', type: 'number' }
            ]
        },
        'drop-rate': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' },
                { name: 'rate_to_client', label: 'Drop Rate to Client (%)', default: '1', type: 'number', min: 0, max: 100 },
                { name: 'rate_to_server', label: 'Drop Rate to Server (%)', default: '1', type: 'number', min: 0, max: 100 },
                { name: 'burst_to_client', label: 'Max Burst Drop to Client', default: '3', type: 'number', min: 1 },
                { name: 'burst_to_server', label: 'Max Burst Drop to Server', default: '3', type: 'number', min: 1 }
            ]
        },
        'corrupt-rate': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' },
                { name: 'rate_to_client', label: 'Corrupt Rate to Client (%)', default: '1', type: 'number', min: 0, max: 100 },
                { name: 'rate_to_server', label: 'Corrupt Rate to Server (%)', default: '1', type: 'number', min: 0, max: 100 },
                { name: 'burst_to_client', label: 'Max Burst Corrupt to Client', default: '3', type: 'number', min: 1 },
                { name: 'burst_to_server', label: 'Max Burst Corrupt to Server', default: '3', type: 'number', min: 1 }
            ]
        },
        'droplist': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' },
                { name: 'drops_to_client', label: 'Drop List to Client', default: '', type: 'text', placeholder: '1,3,15' },
                { name: 'drops_to_server', label: 'Drop List to Server', default: '', type: 'text', placeholder: '5,10' }
            ]
        },
        'blackhole': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' },
                { name: 'on', label: 'Traffic ON Duration', default: '10s', type: 'text' },
                { name: 'off', label: 'Traffic OFF Duration', default: '2s', type: 'text' },
                { name: 'repeat', label: 'Repeat Count', default: '1', type: 'number', min: 1 },
                { name: 'direction', label: 'Block Direction', default: 'both', type: 'select', options: ['both', 'toclient', 'toserver'] }
            ]
        },
        'tcp-cross-traffic': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' }
            ]
        },
        'udp-cross-traffic': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' }
            ]
        },
        'rebind': {
            params: [
                { name: 'delay', label: 'Delay', default: '15ms', type: 'text' },
                { name: 'bandwidth', label: 'Bandwidth', default: '10Mbps', type: 'text' },
                { name: 'queue', label: 'Queue Size', default: '25', type: 'number' },
                { name: 'first-rebind', label: 'First Rebind Time', default: '1s', type: 'text' },
                { name: 'rebind-freq', label: 'Rebind Frequency', default: '', type: 'text', placeholder: '3s (optional)' },
                { name: 'rebind-addr', label: 'Rebind IP Address', default: false, type: 'checkbox' }
            ]
        }
    };

    // Default ISP settings
    const ispDefaults = {
        isp0: { delay: '1ms', bandwidth: '10Mbps', queue: '2' },
        isp1: { delay: '1ms', bandwidth: '50Mbps', queue: '2' },
        isp2: { delay: '1ms', bandwidth: '10Mbps', queue: '2' }
    };

    // Agriculture scenario ISP defaults (WiFi + 4G)
    const agricultureDefaults = {
        isp0: { 
            delay: '2ms', 
            bandwidth: '50Mbps', 
            queue: '100',
            'cellular-delay': '50ms',
            'cellular-bw': '10Mbps',
            'signal-based': true,
            'rssi-threshold': -85,
            cutoff: 100,
            speed: 5,
            'path-loss': 3.5,
            'sim-time': 300
        },
        isp1: { 
            delay: '2ms', 
            bandwidth: '50Mbps', 
            queue: '100',
            'cellular-delay': '50ms',
            'cellular-bw': '10Mbps',
            'signal-based': true,
            'rssi-threshold': -85,
            cutoff: 100,
            speed: 5,
            'path-loss': 3.5,
            'sim-time': 300
        },
        isp2: { 
            delay: '2ms', 
            bandwidth: '50Mbps', 
            queue: '100',
            'cellular-delay': '50ms',
            'cellular-bw': '10Mbps',
            'signal-based': true,
            'rssi-threshold': -85,
            cutoff: 100,
            speed: 5,
            'path-loss': 3.5,
            'sim-time': 300
        }
    };

    function buildScenarioCommand(scenarioType, params) {
        const config = scenarioConfigs[scenarioType];
        if (!config) return '';

        let cmd = scenarioType;

        config.params.forEach(param => {
            let value = params[param.name];

            // Use param default if no value
            if (!value && param.default !== undefined && param.default !== '') {
                value = param.default;
            }

            // Skip empty optional parameters
            if (!value || value === '') return;
            if (param.type === 'checkbox' && !value) return;

            if (param.type === 'checkbox') {
                cmd += ` --${param.name}`;
            } else {
                cmd += ` --${param.name}=${value}`;
            }
        });

        return cmd;
    }

    function renderScenarioParams(scenarioType) {
        const config = scenarioConfigs[scenarioType];
        if (!config) return;

        // Render for all ISPs
        ['isp0', 'isp1', 'isp2'].forEach(isp => {
            const container = document.getElementById(`${isp}-params`);
            if (!container) return;

            container.innerHTML = '';

            config.params.forEach(param => {
                const div = document.createElement('div');
                div.className = 'form-group';
                if (param.name === 'drops_to_client' || param.name === 'drops_to_server' ||
                    param.name === 'rebind-freq' || param.name === 'first-rebind') {
                    div.classList.add('full-width');
                }

                const label = document.createElement('label');
                label.textContent = param.label;
                div.appendChild(label);

                let input;
                if (param.type === 'select') {
                    input = document.createElement('select');
                    input.dataset.isp = isp;
                    param.options.forEach(opt => {
                        const option = document.createElement('option');
                        option.value = opt;
                        option.textContent = opt;
                        if (opt === param.default) option.selected = true;
                        input.appendChild(option);
                    });
                } else if (param.type === 'checkbox') {
                    input = document.createElement('input');
                    input.type = 'checkbox';
                    input.dataset.isp = isp;
                    if (param.default) input.checked = true;
                } else if (param.type === 'number') {
                    input = document.createElement('input');
                    input.type = 'number';
                    input.dataset.isp = isp;
                    input.value = param.default;
                    if (param.min !== undefined) input.min = param.min;
                    if (param.max !== undefined) input.max = param.max;
                } else {
                    input = document.createElement('input');
                    input.type = 'text';
                    input.dataset.isp = isp;
                    
                    // Use scenario-specific defaults
                    const currentDefaults = (scenarioType === 'agriculture-handover') ? 
                        agricultureDefaults[isp] : ispDefaults[isp];
                    
                    // Use ISP-specific defaults for base params
                    if (['delay', 'bandwidth', 'queue'].includes(param.name)) {
                        input.value = currentDefaults[param.name] || param.default;
                    } else if (scenarioType === 'agriculture-handover' && currentDefaults[param.name] !== undefined) {
                        input.value = currentDefaults[param.name];
                    } else {
                        input.value = param.default;
                    }
                    if (param.placeholder) input.placeholder = param.placeholder;
                }

                input.dataset.param = param.name;
                input.addEventListener('input', updateCommandPreview);
                input.addEventListener('change', updateCommandPreview);
                div.appendChild(input);
                container.appendChild(div);
            });
        });

        updateCommandPreview();
    }

    function getScenarioParams(isp) {
        const params = {};
        document.querySelectorAll(`[data-isp="${isp}"]`).forEach(input => {
            const paramName = input.dataset.param;
            if (input.type === 'checkbox') {
                params[paramName] = input.checked;
            } else {
                params[paramName] = input.value;
            }
        });
        return params;
    }

    function updateCommandPreview() {
        const scenarioType = document.getElementById('scenario-type').value;
        const params0 = getScenarioParams('isp0');
        const params1 = getScenarioParams('isp1');
        const params2 = getScenarioParams('isp2');

        const preview0 = document.getElementById('preview-scenario0');
        const preview1 = document.getElementById('preview-scenario1');
        const preview2 = document.getElementById('preview-scenario2');

        preview0.textContent = buildScenarioCommand(scenarioType, params0);
        preview1.textContent = buildScenarioCommand(scenarioType, params1);
        preview2.textContent = buildScenarioCommand(scenarioType, params2);
    }

    // Simulation Control
    async function startSimulation() {
        elements.startBtn.disabled = true;
        elements.startBtn.textContent = 'Starting...';

        const scenarioType = document.getElementById('scenario-type').value;
        const params0 = getScenarioParams('isp0');
        const params1 = getScenarioParams('isp1');
        const params2 = getScenarioParams('isp2');

        const config = {
            scenario0: buildScenarioCommand(scenarioType, params0),
            scenario1: buildScenarioCommand(scenarioType, params1),
            scenario2: buildScenarioCommand(scenarioType, params2),
            client_params: elements.clientParams.value,
            server_params: elements.serverParams.value,
            client: elements.clientImage.value,
            server: elements.serverImage.value
        };

        const result = await apiRequest('/api/start', {
            method: 'POST',
            body: JSON.stringify(config)
        });

        if (result.success) {
            addActivity('Simulation started successfully', 'success');
            showNotification('Simulation started', 'success');
            // Restart log polling after containers start
            setTimeout(() => {
                clearLogs();
                loadLogs(state.currentContainer);
                startLogPolling();
            }, 3000);
        } else {
            addActivity(`Failed to start: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Failed to start simulation', 'error');
        }

        elements.startBtn.disabled = false;
        elements.startBtn.textContent = 'Start Simulation';
    }

    async function stopSimulation() {
        if (!confirm('Are you sure you want to stop the simulation?')) {
            return;
        }

        elements.stopBtn.disabled = true;
        elements.stopBtn.textContent = 'Stopping...';

        const result = await apiRequest('/api/stop', { method: 'POST' });

        if (result.success) {
            addActivity('Simulation stopped', 'warning');
            showNotification('Simulation stopped', 'warning');
        } else {
            addActivity(`Failed to stop: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Failed to stop simulation', 'error');
        }

        elements.stopBtn.disabled = false;
        elements.stopBtn.textContent = 'Stop Simulation';
    }

    // Log Management
    let lastLogContent = '';  // Track last log content to detect changes

    async function loadLogs(container, tail = 50) {
        const result = await apiRequest(`/api/logs/${container}?tail=${tail}`);

        if (result.success && result.data && result.data.logs) {
            const logs = result.data.logs;

            // Only update if content changed
            if (logs !== lastLogContent) {
                lastLogContent = logs;
                renderLogs(logs);
                if (state.autoScroll) {
                    scrollToBottom();
                }
            }
        } else if (result.data && result.data.error) {
            // Only show error once
            if (lastLogContent !== `ERROR: ${result.data.error}`) {
                lastLogContent = `ERROR: ${result.data.error}`;
                if (elements.logContent) {
                    elements.logContent.innerHTML = '';
                    const div = document.createElement('div');
                    div.className = 'log-line error';
                    div.textContent = `Error: ${result.data.error}`;
                    elements.logContent.appendChild(div);
                }
                addActivity(`Failed to load logs: ${result.data.error}`, 'error');
            }
        }
    }

    function startLogPolling() {
        stopLogPolling();
        state.logPollInterval = setInterval(() => {
            if (state.token && state.currentContainer && state.logStreamEnabled) {
                loadLogs(state.currentContainer, 50);
            }
        }, 2000);  // Poll every 2 seconds
    }

    function stopLogPolling() {
        if (state.logPollInterval) {
            clearInterval(state.logPollInterval);
            state.logPollInterval = null;
        }
    }

    function renderLogs(logs) {
        if (!elements.logContent) return;
        elements.logContent.innerHTML = '';
        if (!logs || logs.trim() === '') {
            const div = document.createElement('div');
            div.className = 'log-line';
            div.textContent = 'Waiting for logs...';
            div.style.color = '#666';
            elements.logContent.appendChild(div);
            return;
        }
        const lines = logs.split('\n');
        lines.forEach(line => {
            if (line.trim()) {
                const div = document.createElement('div');
                div.className = 'log-line';
                div.textContent = line;
                elements.logContent.appendChild(div);
            }
        });
    }

    function appendLogLine(line) {
        if (!elements.logContent) return;
        const div = document.createElement('div');
        div.className = 'log-line';
        div.textContent = line;
        elements.logContent.appendChild(div);

        // Limit log lines
        while (elements.logContent.children.length > 1000) {
            elements.logContent.removeChild(elements.logContent.firstChild);
        }
    }

    function scrollToBottom() {
        if (elements.logContent) {
            elements.logContent.scrollTop = elements.logContent.scrollHeight;
        }
    }

    function clearLogs() {
        if (elements.logContent) {
            elements.logContent.innerHTML = '';
        }
        lastLogContent = '';
    }

    // File Logs Functions
    async function loadFileLogs(logType, tail = 100) {
        const result = await apiRequest(`/api/file-logs/${logType}?tail=${tail}`);

        if (result.success && result.data) {
            const logs = result.data.logs || '';

            // Only update if content changed
            if (logs !== state.lastFileLogContent) {
                state.lastFileLogContent = logs;
                renderFileLogs(logs);

                if (result.data.file_path) {
                    if (elements.fileLogInfo) {
                        elements.fileLogInfo.textContent = `File: ${result.data.file_path} | Lines: ${result.data.lines || 0}`;
                    }
                }

                if (state.fileLogAutoScroll) {
                    scrollFileLogToBottom();
                }
            }

            if (result.data.message) {
                if (elements.fileLogInfo) {
                    elements.fileLogInfo.textContent = result.data.message;
                }
            }
        } else if (result.data && result.data.error) {
            if (elements.fileLogContent) {
                elements.fileLogContent.innerHTML = '';
                const div = document.createElement('div');
                div.className = 'log-line error';
                div.textContent = `Error: ${result.data.error}`;
                elements.fileLogContent.appendChild(div);
            }
        }
    }

    function startFileLogPolling() {
        stopFileLogPolling();
        state.fileLogPollInterval = setInterval(() => {
            if (state.token && state.currentFileLogType && state.fileLogAutoRefresh) {
                loadFileLogs(state.currentFileLogType, 100);
            }
        }, 2000);  // Poll every 2 seconds
    }

    function stopFileLogPolling() {
        if (state.fileLogPollInterval) {
            clearInterval(state.fileLogPollInterval);
            state.fileLogPollInterval = null;
        }
    }

    function renderFileLogs(logs) {
        if (!elements.fileLogContent) return;
        elements.fileLogContent.innerHTML = '';
        if (!logs || logs.trim() === '') {
            const div = document.createElement('div');
            div.className = 'log-line';
            div.textContent = 'Waiting for logs...';
            div.style.color = '#666';
            elements.fileLogContent.appendChild(div);
            return;
        }
        const lines = logs.split('\n');
        lines.forEach(line => {
            if (line.trim()) {
                const div = document.createElement('div');
                div.className = 'log-line';
                div.textContent = line;
                elements.fileLogContent.appendChild(div);
            }
        });
    }

    function scrollFileLogToBottom() {
        if (elements.fileLogContent) {
            elements.fileLogContent.scrollTop = elements.fileLogContent.scrollHeight;
        }
    }

    function clearFileLogs() {
        if (elements.fileLogContent) {
            elements.fileLogContent.innerHTML = '';
        }
        state.lastFileLogContent = '';
    }

    // Build Functions
    async function buildImages(target) {
        const result = await apiRequest('/api/build', {
            method: 'POST',
            body: JSON.stringify({ target })
        });

        if (result.success) {
            addActivity(`Build completed: ${result.data.message}`, 'success');
            showNotification(result.data.message, 'success');
            if (result.data.steps) {
                result.data.steps.forEach(step => addActivity(step, 'info'));
            }
            if (result.data.errors) {
                result.data.errors.forEach(err => addActivity(err, 'warning'));
            }
        } else {
            addActivity(`Build failed: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Build failed', 'error');
        }
    }

    async function buildGoBinaries(target) {
        const result = await apiRequest('/api/build-go', {
            method: 'POST',
            body: JSON.stringify({ target })
        });

        if (result.success) {
            addActivity(`Go build completed: ${result.data.message}`, 'success');
            showNotification(result.data.message, 'success');
            if (result.data.steps) {
                result.data.steps.forEach(step => addActivity(step, 'info'));
            }
            if (result.data.errors) {
                result.data.errors.forEach(err => addActivity(err, 'warning'));
            }
        } else {
            addActivity(`Go build failed: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Go build failed', 'error');
        }
    }

    // Restart Simulator Functions
    async function restartSimulator(simulator, scenario) {
        if (!confirm(`Restart ${simulator} with scenario: ${scenario}?`)) {
            return;
        }

        const result = await apiRequest('/api/restart-sim', {
            method: 'POST',
            body: JSON.stringify({ simulator, scenario })
        });

        if (result.success) {
            addActivity(`${result.data.message}`, 'success');
            showNotification(result.data.message, 'success');
            if (result.data.steps) {
                result.data.steps.forEach(step => addActivity(step, 'info'));
            }
            if (result.data.errors) {
                result.data.errors.forEach(err => addActivity(err, 'warning'));
            }
            // Refresh status after restart
            setTimeout(() => refreshStatus(), 2000);
        } else {
            addActivity(`Restart failed: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Restart failed', 'error');
        }
    }

    // Cleanup Functions
    async function cleanupResources(mode) {
        const confirmMessages = {
            'stop': 'Stop all containers?',
            'down': 'Remove all containers and volumes?',
            'prune': 'Remove containers, volumes, and prune networks?',
            'full': 'Perform full cleanup (including images)?'
        };

        if (!confirm(confirmMessages[mode] || 'Proceed with cleanup?')) {
            return;
        }

        const result = await apiRequest('/api/cleanup', {
            method: 'POST',
            body: JSON.stringify({ mode })
        });

        if (result.success) {
            addActivity(`Cleanup: ${result.data.message}`, 'success');
            showNotification(result.data.message, 'success');
        } else {
            addActivity(`Cleanup failed: ${result.data?.error || 'Unknown error'}`, 'error');
            showNotification('Cleanup failed', 'error');
        }
    }

    // View Resources Function
    async function viewResources() {
        const result = await apiRequest('/api/cleanup', {
            method: 'POST',
            body: JSON.stringify({ mode: 'view' })
        });

        if (result.success) {
            const output = document.getElementById('resources-output');
            if (output) {
                output.classList.remove('hidden');
                output.innerHTML = `
                    <strong>=== Docker Containers ===</strong>
${result.data.containers || 'No containers'}

                    <strong>=== Docker Images ===</strong>
${result.data.images || 'No images'}

                    <strong>=== Docker Networks ===</strong>
${result.data.networks || 'No networks'}
                `;
            }
            addActivity('Resources refreshed', 'success');
        } else {
            addActivity('Failed to get resources', 'error');
        }
    }

    // Initialize Elements and Event Listeners
    function initElements() {
        elements = {
            loginScreen: document.getElementById('login-screen'),
            dashboardScreen: document.getElementById('dashboard-screen'),
            loginForm: document.getElementById('login-form'),
            passwordInput: document.getElementById('password-input'),
            loginError: document.getElementById('login-error'),
            connectionStatus: document.getElementById('connection-status'),
            logoutBtn: document.getElementById('logout-btn'),
            statusGrid: document.getElementById('status-grid'),
            refreshBtn: document.getElementById('refresh-btn'),
            startBtn: document.getElementById('start-btn'),
            stopBtn: document.getElementById('stop-btn'),
            scenarioPreset: document.getElementById('scenario-preset'),
            scenario0: document.getElementById('scenario0'),
            scenario1: document.getElementById('scenario1'),
            clientParams: document.getElementById('client-params'),
            serverParams: document.getElementById('server-params'),
            clientImage: document.getElementById('client-image'),
            serverImage: document.getElementById('server-image'),
            logTabs: document.querySelectorAll('.log-tab'),
            logContainer: document.getElementById('log-container'),
            logContent: document.getElementById('log-content'),
            logClearBtn: document.getElementById('log-clear-btn'),
            logScrollBtn: document.getElementById('log-scroll-btn'),
            logStreamCheckbox: document.getElementById('log-stream-checkbox'),
            activityList: document.getElementById('activity-list'),
            toast: document.getElementById('toast'),
            terminalContainer: document.getElementById('terminal-container'),
            terminalConnectBtn: document.getElementById('terminal-connect-btn'),
            terminalDisconnectBtn: document.getElementById('terminal-disconnect-btn'),
            terminalDiv: document.getElementById('terminal'),
            // File log elements
            fileLogTabs: document.querySelectorAll('.file-log-tab'),
            fileLogContainer: document.getElementById('file-log-container'),
            fileLogContent: document.getElementById('file-log-content'),
            fileLogClearBtn: document.getElementById('file-log-clear-btn'),
            fileLogScrollBtn: document.getElementById('file-log-scroll-btn'),
            fileLogAutoRefreshCheckbox: document.getElementById('file-log-auto-refresh-checkbox'),
            fileLogInfo: document.getElementById('file-log-info')
        };
    }

    function initEventListeners() {
        // Login form
        if (elements.loginForm) {
            elements.loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await login(elements.passwordInput.value);
            });
        }

        // Logout button
        if (elements.logoutBtn) {
            elements.logoutBtn.addEventListener('click', logout);
        }

        // Refresh button
        if (elements.refreshBtn) {
            elements.refreshBtn.addEventListener('click', refreshStatus);
        }

        // Start button
        if (elements.startBtn) {
            elements.startBtn.addEventListener('click', startSimulation);
        }

        // Stop button
        if (elements.stopBtn) {
            elements.stopBtn.addEventListener('click', stopSimulation);
        }

        // Scenario type change
        const scenarioTypeSelect = document.getElementById('scenario-type');
        if (scenarioTypeSelect) {
            scenarioTypeSelect.addEventListener('change', (e) => {
                const scenarioType = e.target.value;
                renderScenarioParams(scenarioType);
                
                // Show/hide LSTM panel for agriculture scenario
                const lstmPanel = document.getElementById('lstm-panel');
                if (lstmPanel) {
                    if (scenarioType === 'agriculture-handover') {
                        lstmPanel.classList.remove('hidden');
                        addActivity('Agriculture scenario selected - LSTM training mode enabled', 'info');
                    } else {
                        lstmPanel.classList.add('hidden');
                    }
                }
            });
        }

        // Log tabs
        elements.logTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const container = tab.dataset.container;
                state.currentContainer = container;
                elements.logTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                clearLogs();
                loadLogs(container);
                if (state.logStreamEnabled) {
                    startLogPolling();
                }
            });
        });

        // Log clear button
        if (elements.logClearBtn) {
            elements.logClearBtn.addEventListener('click', clearLogs);
        }

        // Log scroll button
        if (elements.logScrollBtn) {
            elements.logScrollBtn.addEventListener('click', () => {
                state.autoScroll = !state.autoScroll;
                elements.logScrollBtn.textContent = `Auto-scroll: ${state.autoScroll ? 'ON' : 'OFF'}`;
            });
        }

        // Live refresh checkbox (was log stream checkbox)
        if (elements.logStreamCheckbox) {
            elements.logStreamCheckbox.checked = true;  // Enable by default
            elements.logStreamCheckbox.addEventListener('change', (e) => {
                state.logStreamEnabled = e.target.checked;
                if (state.logStreamEnabled) {
                    startLogPolling();
                } else {
                    stopLogPolling();
                }
            });
        }

        // Build buttons - Go binaries
        const buildGoAllBtn = document.getElementById('build-go-all-btn');
        const buildGoClientBtn = document.getElementById('build-go-client-btn');
        const buildGoClient0Btn = document.getElementById('build-go-client0-btn');
        const buildGoServerBtn = document.getElementById('build-go-server-btn');

        if (buildGoAllBtn) buildGoAllBtn.addEventListener('click', () => buildGoBinaries('all'));
        if (buildGoClientBtn) buildGoClientBtn.addEventListener('click', () => buildGoBinaries('client'));
        if (buildGoClient0Btn) buildGoClient0Btn.addEventListener('click', () => buildGoBinaries('client0'));
        if (buildGoServerBtn) buildGoServerBtn.addEventListener('click', () => buildGoBinaries('server'));

        // Build buttons - Docker images
        const buildAllBtn = document.getElementById('build-all-btn');
        const buildSimBtn = document.getElementById('build-sim-btn');
        const buildClientBtn = document.getElementById('build-client-btn');
        const buildClient0Btn = document.getElementById('build-client0-btn');
        const buildServerBtn = document.getElementById('build-server-btn');

        if (buildAllBtn) buildAllBtn.addEventListener('click', () => buildImages('all'));
        if (buildSimBtn) buildSimBtn.addEventListener('click', () => buildImages('sim'));
        if (buildClientBtn) buildClientBtn.addEventListener('click', () => buildImages('client'));
        if (buildClient0Btn) buildClient0Btn.addEventListener('click', () => buildImages('client0'));
        if (buildServerBtn) buildServerBtn.addEventListener('click', () => buildImages('server'));

        // Restart simulator buttons
        const restartSim0Btn = document.getElementById('restart-sim0-btn');
        const restartSim1Btn = document.getElementById('restart-sim1-btn');
        const restartSim2Btn = document.getElementById('restart-sim2-btn');

        if (restartSim0Btn) {
            restartSim0Btn.addEventListener('click', () => {
                const scenario = document.getElementById('preview-scenario0').textContent;
                restartSimulator('sim', scenario);
            });
        }
        if (restartSim1Btn) {
            restartSim1Btn.addEventListener('click', () => {
                const scenario = document.getElementById('preview-scenario1').textContent;
                restartSimulator('sim-1', scenario);
            });
        }
        if (restartSim2Btn) {
            restartSim2Btn.addEventListener('click', () => {
                const scenario = document.getElementById('preview-scenario2').textContent;
                restartSimulator('sim2', scenario);
            });
        }

        // Cleanup buttons
        const cleanupStopBtn = document.getElementById('cleanup-stop-btn');
        const cleanupDownBtn = document.getElementById('cleanup-down-btn');
        const cleanupPruneBtn = document.getElementById('cleanup-prune-btn');
        const cleanupFullBtn = document.getElementById('cleanup-full-btn');
        const cleanupViewBtn = document.getElementById('cleanup-view-btn');

        if (cleanupStopBtn) cleanupStopBtn.addEventListener('click', () => cleanupResources('stop'));
        if (cleanupDownBtn) cleanupDownBtn.addEventListener('click', () => cleanupResources('down'));
        if (cleanupPruneBtn) cleanupPruneBtn.addEventListener('click', () => cleanupResources('prune'));
        if (cleanupFullBtn) cleanupFullBtn.addEventListener('click', () => cleanupResources('full'));
        if (cleanupViewBtn) cleanupViewBtn.addEventListener('click', viewResources);

        // Terminal buttons
        if (elements.terminalConnectBtn) {
            elements.terminalConnectBtn.addEventListener('click', connectTerminal);
        }
        if (elements.terminalDisconnectBtn) {
            elements.terminalDisconnectBtn.addEventListener('click', disconnectTerminal);
        }

        // File log tabs
        elements.fileLogTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const logType = tab.dataset.logType;
                state.currentFileLogType = logType;
                elements.fileLogTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                clearFileLogs();
                loadFileLogs(logType);
                if (state.fileLogAutoRefresh) {
                    startFileLogPolling();
                }
            });
        });

        // File log clear button
        if (elements.fileLogClearBtn) {
            elements.fileLogClearBtn.addEventListener('click', clearFileLogs);
        }

        // File log scroll button
        if (elements.fileLogScrollBtn) {
            elements.fileLogScrollBtn.addEventListener('click', () => {
                state.fileLogAutoScroll = !state.fileLogAutoScroll;
                elements.fileLogScrollBtn.textContent = `Auto-scroll: ${state.fileLogAutoScroll ? 'ON' : 'OFF'}`;
            });
        }

        // File log auto-refresh checkbox
        if (elements.fileLogAutoRefreshCheckbox) {
            elements.fileLogAutoRefreshCheckbox.checked = true;
            elements.fileLogAutoRefreshCheckbox.addEventListener('change', (e) => {
                state.fileLogAutoRefresh = e.target.checked;
                if (state.fileLogAutoRefresh) {
                    startFileLogPolling();
                } else {
                    stopFileLogPolling();
                }
            });
        }
    }

    // Terminal Functions
    function initTerminal() {
        if (!elements.terminalDiv || state.terminal) return;

        // Create xterm.js terminal
        state.terminal = new Terminal({
            cursorBlink: true,
            theme: {
                background: '#1a1a1a',
                foreground: '#eaeaea',
                cursor: '#eaeaea'
            },
            fontSize: 14,
            fontFamily: 'Courier New, monospace',
            rows: 20,
            cols: 80
        });

        state.terminal.open(elements.terminalDiv);
        state.terminal.writeln('Welcome to QUIC Simulator Shell');
        state.terminal.writeln('Select a container and click "Connect" to start.');
        state.terminal.writeln('');

        // Register input handler ONCE - sends data to WebSocket when connected
        state.terminal.onData((data) => {
            if (state.terminalSocket && state.terminalSocket.readyState === WebSocket.OPEN) {
                state.terminalSocket.send(data);
            }
        });
    }

    function connectTerminal() {
        const container = elements.terminalContainer.value;

        if (!state.token) {
            addActivity('Not logged in', 'error');
            return;
        }

        if (state.terminalConnected) {
            disconnectTerminal();
        }

        // Initialize terminal if not already done
        if (!state.terminal) {
            initTerminal();
        } else {
            state.terminal.reset();
            state.terminal.clear();
        }

        state.terminal.writeln(`Connecting to ${container}...`);

        // Connect via WebSocket
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${wsProtocol}//${window.location.host}/api/ws/shell/${container}?token=${state.token}`;

        try {
            state.terminalSocket = new WebSocket(wsUrl);

            state.terminalSocket.onopen = () => {
                state.terminalConnected = true;
                state.terminal.reset();
                elements.terminalConnectBtn.disabled = true;
                elements.terminalDisconnectBtn.disabled = false;
                elements.terminalContainer.disabled = true;
                addActivity(`Connected to ${container} shell`, 'success');
            };

            state.terminalSocket.onmessage = (event) => {
                // Direct raw text from server
                state.terminal.write(event.data);
            };

            state.terminalSocket.onerror = (error) => {
                state.terminal.writeln(`\r\nConnection error. Make sure the container is running.\r\n`);
            };

            state.terminalSocket.onclose = () => {
                state.terminalConnected = false;
                elements.terminalConnectBtn.disabled = false;
                elements.terminalDisconnectBtn.disabled = true;
                elements.terminalContainer.disabled = false;
            };

        } catch (error) {
            state.terminal.writeln(`\r\nFailed to connect: ${error.message}\r\n`);
        }
    }

    function disconnectTerminal() {
        if (state.terminalSocket) {
            state.terminalSocket.close();
            state.terminalSocket = null;
        }
        state.terminalConnected = false;
        elements.terminalConnectBtn.disabled = false;
        elements.terminalDisconnectBtn.disabled = true;
        elements.terminalContainer.disabled = false;
        if (state.terminal) {
            state.terminal.writeln('\r\nDisconnected.');
        }
        addActivity('Terminal disconnected', 'warning');
    }

    // Initialize App
    function init() {
        initElements();
        initEventListeners();

        // Initialize scenario params
        renderScenarioParams('simple-p2p');

        // Check for existing session
        const savedToken = sessionStorage.getItem('token');
        if (savedToken) {
            state.token = savedToken;
            if (elements.loginScreen) elements.loginScreen.classList.add('hidden');
            if (elements.dashboardScreen) elements.dashboardScreen.classList.remove('hidden');
            initTopology();  // Initialize topology diagram
            initTerminal();  // Initialize terminal
            loadScenarios();
            refreshStatus();
            startStatusPolling();
            loadLogs(state.currentContainer);
            startLogPolling();  // Use polling instead of WebSocket
            loadFileLogs(state.currentFileLogType);
            startFileLogPolling();
        }

        // Handle visibility change
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                stopStatusPolling();
                stopLogPolling();
                stopFileLogPolling();
            } else if (state.token) {
                startStatusPolling();
                startLogPolling();
                startFileLogPolling();
                refreshStatus();
            }
        });
    }

    // Start when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
