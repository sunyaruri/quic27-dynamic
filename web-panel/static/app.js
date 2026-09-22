// QUIC Simulator Control Panel - Frontend Logic

(function () {
  "use strict";

  // API base URL
  const API_BASE = window.location.origin;

  // App state
  const state = {
    token: null,
    currentContainer: "client",
    autoScroll: true,
    logStreamEnabled: true, // Controls log polling - enabled by default
    statusInterval: null,
    logPollInterval: null,
    logSocket: null,
    terminal: null, // xterm.js terminal instance
    terminalSocket: null, // WebSocket for shell
    terminalConnected: false,
    // File logs state
    currentFileLogType: "client",
    fileLogAutoScroll: true,
    fileLogAutoRefresh: true,
    fileLogPollInterval: null,
    lastFileLogContent: "",
    // Topology state
    networkTopology: null,
  };

  // DOM Elements (initialized when DOM is ready)
  let elements = {};

  // Utility Functions
  function formatTime(isoString) {
    const date = new Date(isoString);
    return date.toLocaleTimeString();
  }

  function showNotification(message, type = "info") {
    if (elements.toast) {
      elements.toast.textContent = message;
      elements.toast.className = `toast ${type}`;
      setTimeout(() => {
        elements.toast.classList.add("hidden");
      }, 3000);
    }
  }

  function addActivity(message, type = "info") {
    if (!elements.activityList) return;
    const item = document.createElement("div");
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
      elements.connectionStatus.className = "status-indicator connected";
      elements.connectionStatus.textContent = "Connected";
    } else {
      elements.connectionStatus.className = "status-indicator disconnected";
      elements.connectionStatus.textContent = "Disconnected";
    }
  }

  // API Functions
  async function apiRequest(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {
      "Content-Type": "application/json",
      ...options.headers,
    };

    if (state.token && !endpoint.includes("/login")) {
      headers["Authorization"] = `Bearer ${state.token}`;
    }

    try {
      const response = await fetch(url, { ...options, headers });
      if (response.status === 401) {
        logout();
        throw new Error("Unauthorized");
      }
      const data = await response.json();
      return { success: response.ok, data, status: response.status };
    } catch (error) {
      console.error("API request error:", error);
      return { success: false, error: error.message };
    }
  }

  // Authentication
  async function login(password) {
    const result = await apiRequest("/api/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });

    if (result.success && result.data.token) {
      state.token = result.data.token;
      sessionStorage.setItem("token", state.token);
      elements.loginScreen.classList.add("hidden");
      elements.dashboardScreen.classList.remove("hidden");
      addActivity("Logged in successfully", "success");
      initTopology(); // Initialize topology diagram
      initTerminal(); // Initialize terminal
      await window.topologyEditor?.load();
      await refreshStatus();
      startStatusPolling();
      loadLogs(state.currentContainer);
      startLogPolling();
      loadFileLogs(state.currentFileLogType);
      startFileLogPolling();
      return true;
    } else {
      elements.loginError.textContent = "Invalid password";
      return false;
    }
  }

  function logout() {
    state.token = null;
    sessionStorage.removeItem("token");
    stopStatusPolling();
    stopLogPolling();
    disconnectTerminal(); // Clean up terminal connection
    elements.loginScreen.classList.remove("hidden");
    elements.dashboardScreen.classList.add("hidden");
  }

  // Status Management
  async function refreshStatus() {
    const result = await apiRequest("/api/status");
    if (result.success) {
      renderStatus(result.data.containers.containers);
      setConnectionStatus(true);
    } else {
      setConnectionStatus(false);
    }
  }

  function renderStatus(containers) {
    if (!elements.statusGrid) return;
    elements.statusGrid.innerHTML = "";

    containers.forEach((container) => {
      const card = document.createElement("div");
      card.className = `status-card ${container.status}`;

      let ipHtml = "";
      if (container.ip_addresses && container.ip_addresses.length > 0) {
        ipHtml = '<div class="status-card-ips">';
        container.ip_addresses.forEach((ip) => {
          ipHtml += `<div class="status-card-ip">🌐 ${ip}</div>`;
        });
        ipHtml += "</div>";
      }

      card.innerHTML = `
                <div class="status-card-name">${container.name}</div>
                <div class="status-card-state">${container.state}</div>
                ${container.id ? `<div class="status-card-id">ID: ${container.id}</div>` : ""}
                ${ipHtml}
            `;
      elements.statusGrid.appendChild(card);
    });

    // Update topology with container status
    updateTopology(containers);
    syncContainerControls(containers);
  }

  function syncContainerControls(containers) {
    const names = new Set(containers.map(item => item.name));
    const logTabs = document.getElementById("log-tabs");
    logTabs.querySelectorAll(".log-tab").forEach(tab => {
      if (!names.has(tab.dataset.container)) tab.remove();
    });
    containers.forEach(container => {
      if (!logTabs.querySelector(`[data-container="${container.name}"]`)) {
        const tab = document.createElement("button");
        tab.className = "log-tab";
        tab.dataset.container = container.name;
        tab.textContent = container.name;
        logTabs.appendChild(tab);
      }
    });
    const terminal = elements.terminalContainer;
    [...terminal.options].forEach(option => {
      if (!names.has(option.value)) option.remove();
    });
    containers.forEach(container => {
      if (![...terminal.options].some(option => option.value === container.name)) {
        const option = document.createElement("option");
        option.value = container.name;
        option.textContent = container.name;
        terminal.appendChild(option);
      }
    });
    if (!names.has(state.currentContainer)) state.currentContainer = "client";
  }

  // Topology functions
  function initTopology() {
    console.log("initTopology() called");

    // Prefer HTML-based topology
    if (window.htmlTopologyInstance) {
      console.log("Using existing HTML topology instance");
      state.networkTopology = window.htmlTopologyInstance;
      return;
    }

    if (typeof HTMLTopology !== "undefined") {
      console.log("Creating new HTMLTopology instance");
      state.networkTopology = new HTMLTopology();
      return;
    }

    console.error("HTMLTopology class not found");
  }

  function updateTopology(containers) {
    console.log(
      "updateTopology() called with",
      containers.length,
      "containers",
    );

    // Use HTML topology instance
    if (window.htmlTopologyInstance) {
      console.log("Updating via HTML topology instance");
      window.htmlTopologyInstance.update(containers);
      return;
    }

    if (state.networkTopology && state.networkTopology.update) {
      console.log("Updating via state instance");
      state.networkTopology.update(containers);
      return;
    }

    console.warn("No topology instance available for update");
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

  // Scenario configuration definitions
  const scenarioConfigs = {
    "simple-p2p": {
      params: [
        { name: "delay", label: "Delay", default: "1ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "2", type: "number" },
      ],
    },
    "agriculture-handover": {
      params: [
        { name: "delay", label: "WiFi Delay", default: "2ms", type: "text" },
        {
          name: "bandwidth",
          label: "WiFi Bandwidth",
          default: "50Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "100", type: "number" },
        {
          name: "cellular-delay",
          label: "4G Delay",
          default: "50ms",
          type: "text",
        },
        {
          name: "cellular-bw",
          label: "4G Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        {
          name: "signal-based",
          label: "Signal-Based Handover",
          default: true,
          type: "checkbox",
        },
        {
          name: "rssi-threshold",
          label: "RSSI Threshold (dBm)",
          default: "-85",
          type: "number",
        },
        {
          name: "cutoff",
          label: "Time Cutoff (s) - if not signal-based",
          default: "100",
          type: "number",
        },
        {
          name: "max-speed",
          label: "Tractor Speed (m/s)",
          default: "5",
          type: "number",
        },
        {
          name: "path-loss",
          label: "Path Loss Exponent",
          default: "3.5",
          type: "number",
          min: 1.5,
          max: 6,
        },
        {
          name: "sim-time",
          label: "Simulation Time (s)",
          default: "300",
          type: "number",
        },
      ],
    },
    "drop-rate": {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
        {
          name: "rate_to_client",
          label: "Drop Rate to Client (%)",
          default: "1",
          type: "number",
          min: 0,
          max: 100,
        },
        {
          name: "rate_to_server",
          label: "Drop Rate to Server (%)",
          default: "1",
          type: "number",
          min: 0,
          max: 100,
        },
        {
          name: "burst_to_client",
          label: "Max Burst Drop to Client",
          default: "3",
          type: "number",
          min: 1,
        },
        {
          name: "burst_to_server",
          label: "Max Burst Drop to Server",
          default: "3",
          type: "number",
          min: 1,
        },
      ],
    },
    "corrupt-rate": {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
        {
          name: "rate_to_client",
          label: "Corrupt Rate to Client (%)",
          default: "1",
          type: "number",
          min: 0,
          max: 100,
        },
        {
          name: "rate_to_server",
          label: "Corrupt Rate to Server (%)",
          default: "1",
          type: "number",
          min: 0,
          max: 100,
        },
        {
          name: "burst_to_client",
          label: "Max Burst Corrupt to Client",
          default: "3",
          type: "number",
          min: 1,
        },
        {
          name: "burst_to_server",
          label: "Max Burst Corrupt to Server",
          default: "3",
          type: "number",
          min: 1,
        },
      ],
    },
    droplist: {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
        {
          name: "drops_to_client",
          label: "Drop List to Client",
          default: "",
          type: "text",
          placeholder: "1,3,15",
        },
        {
          name: "drops_to_server",
          label: "Drop List to Server",
          default: "",
          type: "text",
          placeholder: "5,10",
        },
      ],
    },
    blackhole: {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
        {
          name: "on",
          label: "Traffic ON Duration",
          default: "10s",
          type: "text",
        },
        {
          name: "off",
          label: "Traffic OFF Duration",
          default: "2s",
          type: "text",
        },
        {
          name: "repeat",
          label: "Repeat Count",
          default: "1",
          type: "number",
          min: 1,
        },
        {
          name: "direction",
          label: "Block Direction",
          default: "both",
          type: "select",
          options: ["both", "toclient", "toserver"],
        },
      ],
    },
    "tcp-cross-traffic": {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
      ],
    },
    "udp-cross-traffic": {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
      ],
    },
    rebind: {
      params: [
        { name: "delay", label: "Delay", default: "15ms", type: "text" },
        {
          name: "bandwidth",
          label: "Bandwidth",
          default: "10Mbps",
          type: "text",
        },
        { name: "queue", label: "Queue Size", default: "25", type: "number" },
        {
          name: "first-rebind",
          label: "First Rebind Time",
          default: "1s",
          type: "text",
        },
        {
          name: "rebind-freq",
          label: "Rebind Frequency",
          default: "",
          type: "text",
          placeholder: "3s (optional)",
        },
        {
          name: "rebind-addr",
          label: "Rebind IP Address",
          default: false,
          type: "checkbox",
        },
      ],
    },
    "wifi-outage": {
      params: [
        { name: "delay", label: "Delay", default: "1ms", type: "text" },
        { name: "bandwidth", label: "Bandwidth", default: "10Mbps", type: "text" },
        { name: "queue", label: "Queue Size", default: "2", type: "number" },
        { name: "rel-outages", label: "Outage windows", default: "", type: "text", placeholder: "10:20,30:40" },
        { name: "degrade", label: "Degradation", default: "", type: "text", placeholder: "10:20:0.5" },
        { name: "rand-degrade", label: "Random degradation", default: "0", type: "number", min: 0, max: 1 },
        { name: "busy", label: "Busy window", default: "", type: "text", placeholder: "10:20:1Mbps" },
      ],
    },
  };
  window.quicScenarioConfigs = scenarioConfigs;

  // Simulation Control
  async function startSimulation() {
    elements.startBtn.disabled = true;
    elements.startBtn.textContent = "Starting...";
    if (!await window.topologyEditor?.save()) {
      elements.startBtn.disabled = false;
      elements.startBtn.textContent = "Start Simulation";
      return;
    }

    const result = await apiRequest("/api/start", {
      method: "POST",
      body: "{}",
    });

    if (result.success) {
      addActivity("Simulation started successfully", "success");
      showNotification("Simulation started", "success");
      // Restart log polling after containers start
      setTimeout(() => {
        clearLogs();
        loadLogs(state.currentContainer);
        startLogPolling();
      }, 3000);
    } else {
      addActivity(
        `Failed to start: ${result.data?.error || "Unknown error"}`,
        "error",
      );
      showNotification("Failed to start simulation", "error");
    }

    elements.startBtn.disabled = false;
    elements.startBtn.textContent = "Start Simulation";
  }

  async function stopSimulation() {
    if (!confirm("Are you sure you want to stop the simulation?")) {
      return;
    }

    elements.stopBtn.disabled = true;
    elements.stopBtn.textContent = "Stopping...";

    const result = await apiRequest("/api/stop", { method: "POST" });

    if (result.success) {
      addActivity("Simulation stopped", "warning");
      showNotification("Simulation stopped", "warning");
    } else {
      addActivity(
        `Failed to stop: ${result.data?.error || "Unknown error"}`,
        "error",
      );
      showNotification("Failed to stop simulation", "error");
    }

    elements.stopBtn.disabled = false;
    elements.stopBtn.textContent = "Stop Simulation";
  }

  // Log Management
  let lastLogContent = ""; // Track last log content to detect changes

  async function loadLogs(container, tail = 50) {
    const result = await apiRequest(`/api/logs/${container}?tail=${tail}`);
    if (state.logSocket) return; // a live socket owns the log view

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
          elements.logContent.innerHTML = "";
          const div = document.createElement("div");
          div.className = "log-line error";
          div.textContent = `Error: ${result.data.error}`;
          elements.logContent.appendChild(div);
        }
        addActivity(`Failed to load logs: ${result.data.error}`, "error");
      }
    }
  }

  // Live logs are pushed over a WebSocket; 2 s polling is only the fallback if it drops.
  function startLogPolling() {
    stopLogPolling();
    if (!state.token || !state.currentContainer || !state.logStreamEnabled)
      return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(
      `${protocol}//${window.location.host}/api/ws/logs/${state.currentContainer}?token=${state.token}`,
    );
    state.logSocket = socket;
    socket.onopen = () => clearLogs();
    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type !== "log") return;
      appendLogLine(formatLogLine(msg.line));
      if (state.autoScroll) scrollToBottom();
    };
    socket.onclose = () => {
      if (state.logSocket !== socket) return; // closed on purpose by stopLogPolling
      state.logSocket = null;
      state.logPollInterval = setInterval(() => {
        if (state.token && state.currentContainer && state.logStreamEnabled) {
          loadLogs(state.currentContainer, 50);
        }
      }, 2000);
    };
  }

  function stopLogPolling() {
    const socket = state.logSocket;
    state.logSocket = null;
    if (socket) socket.close();
    if (state.logPollInterval) {
      clearInterval(state.logPollInterval);
      state.logPollInterval = null;
    }
  }

  // Docker prefixes each streamed line with an RFC3339Nano timestamp; show local HH:MM:SS.mmm.
  function formatLogLine(line) {
    const space = line.indexOf(" ");
    const time = new Date(line.slice(0, space).replace(/(\.\d{3})\d*/, "$1"));
    if (space < 0 || isNaN(time)) return line;
    const ms = String(time.getMilliseconds()).padStart(3, "0");
    return `${time.toLocaleTimeString("en-GB")}.${ms} ${line.slice(space + 1)}`;
  }

  function renderLogs(logs) {
    if (!elements.logContent) return;
    elements.logContent.innerHTML = "";
    if (!logs || logs.trim() === "") {
      const div = document.createElement("div");
      div.className = "log-line";
      div.textContent = "Waiting for logs...";
      div.style.color = "#666";
      elements.logContent.appendChild(div);
      return;
    }
    const lines = logs.split("\n");
    lines.forEach((line) => {
      if (line.trim()) {
        const div = document.createElement("div");
        div.className = "log-line";
        div.textContent = line;
        elements.logContent.appendChild(div);
      }
    });
  }

  function appendLogLine(line) {
    if (!elements.logContent) return;
    const div = document.createElement("div");
    div.className = "log-line";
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
      elements.logContent.innerHTML = "";
    }
    lastLogContent = "";
  }

  // File Logs Functions
  async function loadFileLogs(logType, tail = 100) {
    const result = await apiRequest(`/api/file-logs/${logType}?tail=${tail}`);

    if (result.success && result.data) {
      const logs = result.data.logs || "";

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
        elements.fileLogContent.innerHTML = "";
        const div = document.createElement("div");
        div.className = "log-line error";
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
    }, 2000); // Poll every 2 seconds
  }

  function stopFileLogPolling() {
    if (state.fileLogPollInterval) {
      clearInterval(state.fileLogPollInterval);
      state.fileLogPollInterval = null;
    }
  }

  function renderFileLogs(logs) {
    if (!elements.fileLogContent) return;
    elements.fileLogContent.innerHTML = "";
    if (!logs || logs.trim() === "") {
      const div = document.createElement("div");
      div.className = "log-line";
      div.textContent = "Waiting for logs...";
      div.style.color = "#666";
      elements.fileLogContent.appendChild(div);
      return;
    }
    const lines = logs.split("\n");
    lines.forEach((line) => {
      if (line.trim()) {
        const div = document.createElement("div");
        div.className = "log-line";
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
      elements.fileLogContent.innerHTML = "";
    }
    state.lastFileLogContent = "";
  }

  // Initialize Elements and Event Listeners
  function initElements() {
    elements = {
      loginScreen: document.getElementById("login-screen"),
      dashboardScreen: document.getElementById("dashboard-screen"),
      loginForm: document.getElementById("login-form"),
      passwordInput: document.getElementById("password-input"),
      loginError: document.getElementById("login-error"),
      connectionStatus: document.getElementById("connection-status"),
      logoutBtn: document.getElementById("logout-btn"),
      statusGrid: document.getElementById("status-grid"),
      refreshBtn: document.getElementById("refresh-btn"),
      startBtn: document.getElementById("start-btn"),
      stopBtn: document.getElementById("stop-btn"),
      logTabs: document.querySelectorAll(".log-tab"),
      logContainer: document.getElementById("log-container"),
      logContent: document.getElementById("log-content"),
      logClearBtn: document.getElementById("log-clear-btn"),
      logScrollBtn: document.getElementById("log-scroll-btn"),
      logStreamCheckbox: document.getElementById("log-stream-checkbox"),
      activityList: document.getElementById("activity-list"),
      toast: document.getElementById("toast"),
      terminalContainer: document.getElementById("terminal-container"),
      terminalConnectBtn: document.getElementById("terminal-connect-btn"),
      terminalDisconnectBtn: document.getElementById("terminal-disconnect-btn"),
      terminalDiv: document.getElementById("terminal"),
      // File log elements
      fileLogTabs: document.querySelectorAll(".file-log-tab"),
      fileLogContainer: document.getElementById("file-log-container"),
      fileLogContent: document.getElementById("file-log-content"),
      fileLogClearBtn: document.getElementById("file-log-clear-btn"),
      fileLogScrollBtn: document.getElementById("file-log-scroll-btn"),
      fileLogAutoRefreshCheckbox: document.getElementById(
        "file-log-auto-refresh-checkbox",
      ),
      fileLogInfo: document.getElementById("file-log-info"),
    };
  }

  function initEventListeners() {
    // Login form
    if (elements.loginForm) {
      elements.loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await login(elements.passwordInput.value);
      });
    }

    // Logout button
    if (elements.logoutBtn) {
      elements.logoutBtn.addEventListener("click", logout);
    }

    // Refresh button
    if (elements.refreshBtn) {
      elements.refreshBtn.addEventListener("click", refreshStatus);
    }

    // Start button
    if (elements.startBtn) {
      elements.startBtn.addEventListener("click", startSimulation);
    }

    // Stop button
    if (elements.stopBtn) {
      elements.stopBtn.addEventListener("click", stopSimulation);
    }

    // Log tabs
    document.getElementById("log-tabs").addEventListener("click", (event) => {
      const tab = event.target.closest(".log-tab");
      if (tab) {
        const container = tab.dataset.container;
        state.currentContainer = container;
        document.querySelectorAll(".log-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        clearLogs();
        loadLogs(container);
        if (state.logStreamEnabled) {
          startLogPolling();
        }
      }
    });

    // Log clear button
    if (elements.logClearBtn) {
      elements.logClearBtn.addEventListener("click", clearLogs);
    }

    // Log scroll button
    if (elements.logScrollBtn) {
      elements.logScrollBtn.addEventListener("click", () => {
        state.autoScroll = !state.autoScroll;
        elements.logScrollBtn.textContent = `Auto-scroll: ${state.autoScroll ? "ON" : "OFF"}`;
      });
    }

    // Live refresh checkbox (was log stream checkbox)
    if (elements.logStreamCheckbox) {
      elements.logStreamCheckbox.checked = true; // Enable by default
      elements.logStreamCheckbox.addEventListener("change", (e) => {
        state.logStreamEnabled = e.target.checked;
        if (state.logStreamEnabled) {
          startLogPolling();
        } else {
          stopLogPolling();
        }
      });
    }

    // Terminal buttons
    if (elements.terminalConnectBtn) {
      elements.terminalConnectBtn.addEventListener("click", connectTerminal);
    }
    if (elements.terminalDisconnectBtn) {
      elements.terminalDisconnectBtn.addEventListener(
        "click",
        disconnectTerminal,
      );
    }

    // File log tabs
    elements.fileLogTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const logType = tab.dataset.logType;
        state.currentFileLogType = logType;
        elements.fileLogTabs.forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        clearFileLogs();
        loadFileLogs(logType);
        if (state.fileLogAutoRefresh) {
          startFileLogPolling();
        }
      });
    });

    // File log clear button
    if (elements.fileLogClearBtn) {
      elements.fileLogClearBtn.addEventListener("click", clearFileLogs);
    }

    // File log scroll button
    if (elements.fileLogScrollBtn) {
      elements.fileLogScrollBtn.addEventListener("click", () => {
        state.fileLogAutoScroll = !state.fileLogAutoScroll;
        elements.fileLogScrollBtn.textContent = `Auto-scroll: ${state.fileLogAutoScroll ? "ON" : "OFF"}`;
      });
    }

    // File log auto-refresh checkbox
    if (elements.fileLogAutoRefreshCheckbox) {
      elements.fileLogAutoRefreshCheckbox.checked = true;
      elements.fileLogAutoRefreshCheckbox.addEventListener("change", (e) => {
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
        background: "#1a1a1a",
        foreground: "#eaeaea",
        cursor: "#eaeaea",
      },
      fontSize: 14,
      fontFamily: "Courier New, monospace",
      rows: 20,
      cols: 80,
    });

    state.terminal.open(elements.terminalDiv);
    state.terminal.writeln("Welcome to QUIC Simulator Shell");
    state.terminal.writeln('Select a container and click "Connect" to start.');
    state.terminal.writeln("");

    // Register input handler ONCE - sends data to WebSocket when connected
    state.terminal.onData((data) => {
      if (
        state.terminalSocket &&
        state.terminalSocket.readyState === WebSocket.OPEN
      ) {
        state.terminalSocket.send(data);
      }
    });
  }

  function connectTerminal() {
    const container = elements.terminalContainer.value;

    if (!state.token) {
      addActivity("Not logged in", "error");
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
    const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${wsProtocol}//${window.location.host}/api/ws/shell/${container}?token=${state.token}`;

    try {
      state.terminalSocket = new WebSocket(wsUrl);

      state.terminalSocket.onopen = () => {
        state.terminalConnected = true;
        state.terminal.reset();
        elements.terminalConnectBtn.disabled = true;
        elements.terminalDisconnectBtn.disabled = false;
        elements.terminalContainer.disabled = true;
        addActivity(`Connected to ${container} shell`, "success");
      };

      state.terminalSocket.onmessage = (event) => {
        // Direct raw text from server
        state.terminal.write(event.data);
      };

      state.terminalSocket.onerror = (error) => {
        state.terminal.writeln(
          `\r\nConnection error. Make sure the container is running.\r\n`,
        );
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
      state.terminal.writeln("\r\nDisconnected.");
    }
    addActivity("Terminal disconnected", "warning");
  }

  // Initialize App
  function init() {
    initElements();
    initEventListeners();

    // Check for existing session
    const savedToken = sessionStorage.getItem("token");
    if (savedToken) {
      state.token = savedToken;
      if (elements.loginScreen) elements.loginScreen.classList.add("hidden");
      if (elements.dashboardScreen)
        elements.dashboardScreen.classList.remove("hidden");
      initTopology(); // Initialize topology diagram
      initTerminal(); // Initialize terminal
      window.topologyEditor?.load();
      refreshStatus();
      startStatusPolling();
      loadLogs(state.currentContainer);
      startLogPolling(); // Use polling instead of WebSocket
      loadFileLogs(state.currentFileLogType);
      startFileLogPolling();
    }

    // Handle visibility change
    document.addEventListener("visibilitychange", () => {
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
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
