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
    const time = document.createElement("div");
    time.className = "activity-time";
    time.textContent = formatTime(new Date().toISOString());
    const text = document.createElement("div");
    text.className = "activity-text";
    text.textContent = message;
    item.append(time, text);
    elements.activityList.insertBefore(item, elements.activityList.firstChild);

    // Keep only last 50 items
    while (elements.activityList.children.length > 50) {
      elements.activityList.removeChild(elements.activityList.lastChild);
    }
  }

  function setButtonLabel(button, text) {
    const label = button.querySelector("span");
    (label || button).textContent = text;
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
      await window.topologyEditor?.load();
      await refreshStatus();
      startStatusPolling();
      loadLogs(state.currentContainer);
      startLogPolling();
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
    renderSummary(containers);
    updateTopology(containers);
    syncContainerControls(containers);
  }

  function renderSummary(containers) {
    if (!elements.simSummary) return;
    const running = containers.filter((item) => item.state === "running").length;
    const total = containers.length;
    const stateName = running === 0 ? "idle" : running === total ? "running" : "partial";
    const text = {
      idle: "Simulasi tidak berjalan",
      running: `Simulasi berjalan · ${running}/${total} container`,
      partial: `Sebagian berjalan · ${running}/${total} container`,
    };
    elements.simSummary.textContent = text[stateName];
    elements.simSummary.dataset.state = stateName;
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
    if (!names.has(state.currentContainer)) state.currentContainer = "client";
  }

  // Topology functions
  function initTopology() {
    state.networkTopology = window.htmlTopologyInstance || null;
  }

  function updateTopology(containers) {
    (window.htmlTopologyInstance || state.networkTopology)?.update(containers);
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
    setButtonLabel(elements.startBtn, "Starting...");
    if (!await window.topologyEditor?.save()) {
      elements.startBtn.disabled = false;
      setButtonLabel(elements.startBtn, "Start Simulation");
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
    setButtonLabel(elements.startBtn, "Start Simulation");
  }

  async function stopSimulation() {
    if (!confirm("Are you sure you want to stop the simulation?")) {
      return;
    }

    elements.stopBtn.disabled = true;
    setButtonLabel(elements.stopBtn, "Stopping...");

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
    setButtonLabel(elements.stopBtn, "Stop");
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

  function initElements() {
    elements = {
      loginScreen: document.getElementById("login-screen"),
      dashboardScreen: document.getElementById("dashboard-screen"),
      loginForm: document.getElementById("login-form"),
      passwordInput: document.getElementById("password-input"),
      loginError: document.getElementById("login-error"),
      connectionStatus: document.getElementById("connection-status"),
      logoutBtn: document.getElementById("logout-btn"),
      simSummary: document.getElementById("sim-summary"),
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
      window.topologyEditor?.load();
      refreshStatus();
      startStatusPolling();
      loadLogs(state.currentContainer);
      startLogPolling(); // Use polling instead of WebSocket
    }

    // Handle visibility change
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopStatusPolling();
        stopLogPolling();
      } else if (state.token) {
        startStatusPolling();
        startLogPolling();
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
