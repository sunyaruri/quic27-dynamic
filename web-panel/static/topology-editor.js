// Configuration editor for simulator nodes on the two real QUIC paths.
(function () {
  "use strict";

  const state = { nodes: [], scenarios: [], status: "" };
  const settings = document.getElementById("node-settings");
  const defaultScenario = document.getElementById("scenario-type");
  const sourcePath = document.getElementById("scenario-source-path");
  const laneSelect = document.getElementById("node-lane");
  const addButton = document.getElementById("add-sim-node");
  const saveButton = document.getElementById("save-topology-btn");

  function token() { return sessionStorage.getItem("token"); }
  function scenario(id) { return state.scenarios.find(item => item.id === id); }
  function paramsFor(id) { return window.quicScenarioConfigs?.[id]?.params || []; }
  function parsed(command) {
    const [name, ...args] = command.split(/\s+/).filter(Boolean);
    const values = {};
    args.forEach(arg => {
      const match = /^--([^=]+)(?:=(.*))?$/.exec(arg);
      if (match) values[match[1]] = match[2] === undefined ? true : match[2];
    });
    return { name, values };
  }
  function commandFor(name, values) {
    const parts = [name];
    paramsFor(name).forEach(param => {
      const value = values[param.name];
      if (param.type === "checkbox") {
        parts.push(`--${param.name}=${value === true ? "true" : "false"}`);
      } else if (value !== "" && value !== undefined && value !== null) {
        parts.push(`--${param.name}=${value}`);
      }
    });
    return parts.join(" ");
  }
  function sourceFor(id, lane) {
    const item = scenario(id);
    return item ? (lane === "cellular" ? item.source_path_cellular : item.source_path) : "";
  }
  function orderedNodes() {
    return ["wifi", "cellular"].flatMap(lane => {
      const nodes = state.nodes.filter(node => node.lane === lane);
      return [...nodes.filter(node => node.id !== (lane === "wifi" ? "sim" : "sim-1")),
        ...nodes.filter(node => node.id === (lane === "wifi" ? "sim" : "sim-1"))];
    });
  }
  function announce(message, error = false) {
    state.status = message;
    let output = document.getElementById("topology-editor-status");
    if (!output) {
      output = document.createElement("p");
      output.id = "topology-editor-status";
      output.setAttribute("role", "status");
      settings.before(output);
    }
    output.textContent = message;
    output.className = error ? "editor-status error" : "editor-status";
  }

  function updateTopologyView() {
    window.htmlTopologyInstance?.setTopology(orderedNodes());
  }
  function updateDefaultPath() {
    sourcePath.textContent = `Source code: ${sourceFor(defaultScenario.value, laneSelect.value)}`;
  }
  function optionList(selected, lane) {
    const select = document.createElement("select");
    state.scenarios.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.id} — ${sourceFor(item.id, lane)}`;
      select.appendChild(option);
    });
    select.value = selected;
    return select;
  }
  function moveNode(id, direction) {
    const inLane = state.nodes.filter(node => node.lane === state.nodes.find(item => item.id === id)?.lane && !["sim", "sim-1"].includes(node.id));
    const position = inLane.findIndex(node => node.id === id);
    const other = inLane[position + direction];
    if (!other) return;
    const index = state.nodes.findIndex(node => node.id === id);
    const otherIndex = state.nodes.findIndex(node => node.id === other.id);
    [state.nodes[index], state.nodes[otherIndex]] = [state.nodes[otherIndex], state.nodes[index]];
    render();
  }

  function nodeCard(node) {
    const card = document.createElement("article");
    card.className = "node-setting-card";
    card.id = `settings-${node.id}`;
    const header = document.createElement("div");
    header.className = "node-setting-header";
    const title = document.createElement("h4");
    title.textContent = `${node.id} · ${node.lane === "wifi" ? "WiFi" : "4G"}`;
    header.appendChild(title);
    if (!["sim", "sim-1"].includes(node.id)) {
      const actions = document.createElement("div");
      actions.className = "node-setting-actions";
      [["↑", "Pindah ke depan", -1], ["↓", "Pindah ke belakang", 1]].forEach(([glyph, label, direction]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-small btn-secondary";
        button.textContent = glyph;
        button.setAttribute("aria-label", `${label}: ${node.id}`);
        button.addEventListener("click", () => moveNode(node.id, direction));
        actions.appendChild(button);
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-small btn-danger";
      remove.textContent = "Hapus";
      remove.setAttribute("aria-label", `Hapus ${node.id}`);
      remove.addEventListener("click", () => {
        if (!confirm(`Hapus ${node.id} dari jalur ${node.lane}? Perubahan berlaku saat simulasi dimulai ulang.`)) return;
        state.nodes = state.nodes.filter(item => item.id !== node.id);
        render();
        announce(`${node.id} dihapus dari rancangan. Simpan atau mulai ulang untuk menerapkan.`);
      });
      actions.appendChild(remove);
      header.appendChild(actions);
    }
    card.appendChild(header);

    const choice = document.createElement("div");
    choice.className = "form-group";
    const choiceLabel = document.createElement("label");
    choiceLabel.textContent = "Scenario Type";
    choiceLabel.htmlFor = `scenario-${node.id}`;
    const select = optionList(parsed(node.command).name, node.lane);
    select.id = choiceLabel.htmlFor;
    select.addEventListener("change", () => {
      const defaults = {};
      paramsFor(select.value).forEach(param => { defaults[param.name] = param.default; });
      node.command = commandFor(select.value, defaults);
      render();
    });
    choice.append(choiceLabel, select);
    const path = document.createElement("p");
    path.className = "source-path";
    path.textContent = `Source code: ${sourceFor(select.value, node.lane)}`;
    choice.appendChild(path);
    card.appendChild(choice);

    const fields = document.createElement("div");
    fields.className = "node-param-grid";
    const values = parsed(node.command).values;
    const preview = document.createElement("code");
    preview.className = "node-command";
    const refreshCommand = () => {
      node.command = commandFor(select.value, values);
      preview.textContent = node.command;
    };
    paramsFor(select.value).forEach(param => {
      const group = document.createElement("div");
      group.className = "form-group";
      const label = document.createElement("label");
      label.htmlFor = `${node.id}-${param.name}`;
      label.textContent = param.label;
      let input;
      if (param.type === "select") {
        input = document.createElement("select");
        param.options.forEach(value => {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = value;
          input.appendChild(option);
        });
      } else {
        input = document.createElement("input");
        input.type = param.type === "checkbox" ? "checkbox" : param.type === "number" ? "number" : "text";
        if (input.type === "number") input.step = "any";
        if (param.min !== undefined) input.min = param.min;
        if (param.max !== undefined) input.max = param.max;
        if (param.placeholder) input.placeholder = param.placeholder;
      }
      input.id = label.htmlFor;
      if (input.type === "checkbox") {
        input.checked = values[param.name] === true || (values[param.name] === undefined && param.default === true);
        if (values[param.name] === undefined) values[param.name] = input.checked;
      }
      else input.value = values[param.name] !== undefined ? values[param.name] : (param.default ?? "");
      if (values[param.name] === undefined && input.type !== "checkbox") values[param.name] = input.value;
      input.addEventListener("input", () => {
        values[param.name] = input.type === "checkbox" ? input.checked : input.value;
        refreshCommand();
      });
      input.addEventListener("change", () => {
        values[param.name] = input.type === "checkbox" ? input.checked : input.value;
        refreshCommand();
      });
      group.append(label, input);
      fields.appendChild(group);
    });
    card.appendChild(fields);
    const commandLabel = document.createElement("p");
    commandLabel.className = "node-command-label";
    commandLabel.textContent = "Perintah simulator";
    card.append(commandLabel, preview);
    refreshCommand();
    return card;
  }

  function render() {
    settings.replaceChildren(...orderedNodes().map(nodeCard));
    updateTopologyView();
    const lstmPanel = document.getElementById("lstm-panel");
    lstmPanel?.classList.toggle("hidden", !state.nodes.some(node => parsed(node.command).name === "agriculture-handover"));
  }
  async function load() {
    if (!token()) return false;
    const response = await fetch("/api/topology", { headers: { Authorization: `Bearer ${token()}` } });
    if (!response.ok) { announce("Gagal memuat topology.", true); return false; }
    const data = await response.json();
    state.nodes = data.topology.nodes;
    state.scenarios = data.scenarios.filter(item => window.quicScenarioConfigs?.[item.id]);
    defaultScenario.replaceChildren();
    state.scenarios.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.id} — ${item.source_path}`;
      defaultScenario.appendChild(option);
    });
    defaultScenario.value = "simple-p2p";
    updateDefaultPath();
    render();
    announce(`IPv4 aktif · ${state.nodes.length} sim node dikonfigurasi.`);
    return true;
  }
  async function save() {
    if (!token() || !state.nodes.length) { announce("Topology belum dimuat.", true); return false; }
    const invalid = [...settings.querySelectorAll("input")].find(input => !input.checkValidity());
    if (invalid) {
      invalid.reportValidity();
      announce("Periksa nilai parameter node sebelum menyimpan.", true);
      return false;
    }
    const response = await fetch("/api/topology", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ nodes: state.nodes }),
    });
    const data = await response.json();
    if (!response.ok) { announce(data.detail || "Gagal menyimpan topology.", true); return false; }
    announce("Konfigurasi node disimpan. Mulai ulang simulasi untuk menerapkan perubahan.");
    return true;
  }
  addButton.addEventListener("click", () => {
    const lane = laneSelect.value;
    const count = state.nodes.filter(node => node.lane === lane && !["sim", "sim-1"].includes(node.id)).length;
    if (count >= 6) { announce("Maksimal 6 node tambahan per jalur.", true); return; }
    const next = Math.max(0, ...state.nodes.map(node => Number(/^sim-node-(\d+)$/.exec(node.id)?.[1] || 0))) + 1;
    const scenarioId = defaultScenario.value || "simple-p2p";
    const defaults = {};
    paramsFor(scenarioId).forEach(param => { defaults[param.name] = param.default; });
    const id = `sim-node-${next}`;
    state.nodes.push({ id, lane, command: commandFor(scenarioId, defaults) });
    render();
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    announce(`${id} ditambah pada jalur ${lane}. Simpan atau mulai ulang untuk menerapkan.`);
  });
  saveButton.addEventListener("click", save);
  defaultScenario.addEventListener("change", updateDefaultPath);
  laneSelect.addEventListener("change", updateDefaultPath);
  document.addEventListener("topology:select", event => {
    document.getElementById(`settings-${event.detail}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  window.topologyEditor = { load, save };
})();
