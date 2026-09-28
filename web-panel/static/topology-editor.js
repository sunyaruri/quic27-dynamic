// Configuration editor for simulator nodes on the two real QUIC paths.
// Shows one node at a time; the topology view and the node switcher choose which.
(function () {
  "use strict";

  const LANE_LABEL = { wifi: "WiFi", cellular: "4G" };
  const BASE = { wifi: "sim", cellular: "sim-1" };
  const LINK_PARAMS = ["delay", "bandwidth", "queue"];
  const MAX_EXTRA_PER_LANE = 6;
  const MAX_LABEL = 40; // topology.py MAX_LABEL

  const state = {
    nodes: [],
    enable4g: true,
    scenarios: [],
    selected: "sim",
    saved: "",
  };
  const editor = document.getElementById("node-settings");
  const switcher = document.getElementById("node-switcher");
  const saveButton = document.getElementById("save-topology-btn");
  const dirtyBadge = document.getElementById("dirty-badge");
  const statusLine = document.getElementById("topology-editor-status");

  function token() {
    return sessionStorage.getItem("token");
  }
  function scenario(id) {
    return state.scenarios.find((item) => item.id === id);
  }
  function paramsFor(id) {
    return window.quicScenarioConfigs?.[id]?.params || [];
  }
  function isBase(node) {
    return node.id === BASE[node.lane];
  }
  function displayName(node) {
    return node.label || node.id;
  }
  function parsed(command) {
    const [name, ...args] = command.split(/\s+/).filter(Boolean);
    const values = {};
    args.forEach((arg) => {
      const match = /^--([^=]+)(?:=(.*))?$/.exec(arg);
      if (match) values[match[1]] = match[2] === undefined ? true : match[2];
    });
    return { name, values };
  }
  function commandFor(name, values) {
    const parts = [name];
    paramsFor(name).forEach((param) => {
      const value = values[param.name];
      if (param.type === "checkbox") {
        parts.push(`--${param.name}=${value === true ? "true" : "false"}`);
      } else if (value !== "" && value !== undefined && value !== null) {
        parts.push(`--${param.name}=${value}`);
      }
    });
    return parts.join(" ");
  }
  function defaultsFor(name) {
    const values = {};
    paramsFor(name).forEach((param) => {
      values[param.name] = param.default;
    });
    return values;
  }
  // Same defaults the editor fills in, so opening a node does not mark it unsaved.
  function normalized(command) {
    const { name, values } = parsed(command);
    paramsFor(name).forEach((param) => {
      if (values[param.name] === undefined)
        values[param.name] = param.default ?? "";
      if (param.type === "checkbox")
        values[param.name] =
          values[param.name] === true || values[param.name] === "true";
    });
    return commandFor(name, values);
  }
  function sourceFor(id, lane) {
    const item = scenario(id);
    return item
      ? lane === "cellular"
        ? item.source_path_cellular
        : item.source_path
      : "";
  }
  function laneNodes(lane) {
    const nodes = state.nodes.filter((node) => node.lane === lane);
    return [...nodes.filter((node) => !isBase(node)), ...nodes.filter(isBase)];
  }
  function orderedNodes() {
    return ["wifi", "cellular"].flatMap(laneNodes);
  }
  function selectedNode() {
    return state.nodes.find((node) => node.id === state.selected);
  }
  function snapshot() {
    return JSON.stringify({ nodes: state.nodes, enable_4g: state.enable4g });
  }
  function isDirty() {
    return snapshot() !== state.saved;
  }

  function announce(message, error = false) {
    statusLine.textContent = message;
    statusLine.classList.toggle("error", error);
  }
  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#i-${name}`);
    svg.appendChild(use);
    return svg;
  }
  function iconButton(iconName, text, className, onClick, label) {
    const button = el("button", `btn btn-small ${className}`);
    button.type = "button";
    button.append(icon(iconName), el("span", "", text));
    if (label) button.setAttribute("aria-label", label);
    button.addEventListener("click", onClick);
    return button;
  }
  function editorValid() {
    const invalid = [...editor.querySelectorAll("input")].find(
      (input) => !input.checkValidity(),
    );
    if (invalid) invalid.reportValidity();
    return !invalid;
  }

  function refreshChrome() {
    dirtyBadge.classList.toggle("hidden", !isDirty());
    saveButton.disabled = !isDirty();
    window.htmlTopologyInstance?.setTopology(orderedNodes(), {
      enable4g: state.enable4g,
    });
    window.htmlTopologyInstance?.setSelected(state.selected);
    document
      .getElementById("lstm-panel")
      ?.classList.toggle(
        "hidden",
        !state.nodes.some(
          (node) => parsed(node.command).name === "agriculture-handover",
        ),
      );
  }

  function select(id, { scroll = false } = {}) {
    if (id !== state.selected && !editorValid()) return;
    state.selected = id;
    render();
    // After the editor re-renders; scroll-margin-top keeps the heading clear of the sticky header.
    if (scroll)
      requestAnimationFrame(() =>
        document
          .getElementById("config-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  }

  function moveNode(id, direction) {
    const node = state.nodes.find((item) => item.id === id);
    const extras = laneNodes(node.lane).filter((item) => !isBase(item));
    const other =
      extras[extras.findIndex((item) => item.id === id) + direction];
    if (!other) return;
    const index = state.nodes.indexOf(node);
    const otherIndex = state.nodes.indexOf(other);
    [state.nodes[index], state.nodes[otherIndex]] = [
      state.nodes[otherIndex],
      state.nodes[index],
    ];
    render();
  }

  function removeNode(node) {
    if (
      !confirm(
        `Hapus ${node.label ? `${node.label} (${node.id})` : node.id} dari jalur ${LANE_LABEL[node.lane]}? Perubahan berlaku saat simulasi dimulai ulang.`,
      )
    )
      return;
    state.nodes = state.nodes.filter((item) => item.id !== node.id);
    state.selected = BASE[node.lane];
    render();
    announce(
      `${displayName(node)} dihapus dari rancangan. Simpan atau Start untuk menerapkan.`,
    );
  }

  function addNode(lane) {
    const extras = laneNodes(lane).filter((node) => !isBase(node)).length;
    if (extras >= MAX_EXTRA_PER_LANE) {
      announce(`Maksimal ${MAX_EXTRA_PER_LANE} node tambahan per jalur.`, true);
      return;
    }
    if (!editorValid()) return;
    const next =
      Math.max(
        0,
        ...state.nodes.map((node) =>
          Number(/^sim-node-(\d+)$/.exec(node.id)?.[1] || 0),
        ),
      ) + 1;
    const id = `sim-node-${next}`;
    state.nodes.push({
      id,
      lane,
      command: commandFor("simple-p2p", defaultsFor("simple-p2p")),
    });
    select(id, { scroll: true });
    announce(
      `${id} ditambah di jalur ${LANE_LABEL[lane]}. Simpan atau Start untuk menerapkan.`,
    );
  }

  function renderSwitcher() {
    switcher.replaceChildren(
      ...["wifi", "cellular"].map((lane) => {
        const group = el("div", "switcher-group");
        group.appendChild(el("span", "switcher-lane", LANE_LABEL[lane]));
        laneNodes(lane).forEach((node) => {
          const pill = el("button", "switcher-pill", displayName(node));
          pill.dataset.node = node.id;
          pill.type = "button";
          pill.setAttribute("aria-pressed", String(node.id === state.selected));
          pill.addEventListener("click", () => select(node.id));
          group.appendChild(pill);
        });
        return group;
      }),
    );
  }

  function field(param, values, onChange) {
    const group = el("div", "field");
    const id = `param-${param.name}`;
    const label = el("label", "", param.label);
    label.htmlFor = id;
    let input;
    if (param.type === "select") {
      input = document.createElement("select");
      param.options.forEach((value) =>
        input.appendChild(
          Object.assign(document.createElement("option"), {
            value,
            textContent: value,
          }),
        ),
      );
    } else {
      input = document.createElement("input");
      input.type =
        param.type === "checkbox"
          ? "checkbox"
          : param.type === "number"
            ? "number"
            : "text";
      if (input.type === "number") input.step = "any";
      if (param.min !== undefined) input.min = param.min;
      if (param.max !== undefined) input.max = param.max;
      if (param.placeholder) input.placeholder = param.placeholder;
    }
    input.id = id;
    if (input.type === "checkbox") {
      input.checked =
        values[param.name] === true ||
        values[param.name] === "true" ||
        (values[param.name] === undefined && param.default === true);
      values[param.name] = input.checked;
      group.classList.add("field-checkbox");
      group.append(input, label);
    } else {
      input.value =
        values[param.name] !== undefined
          ? values[param.name]
          : (param.default ?? "");
      values[param.name] = input.value;
      group.append(label, input);
    }
    const handler = () => {
      values[param.name] =
        input.type === "checkbox" ? input.checked : input.value;
      onChange();
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
    return group;
  }

  function paramGroup(title, params, values, onChange) {
    const group = el("fieldset", "param-group");
    group.appendChild(el("legend", "", title));
    const grid = el("div", "param-grid");
    params.forEach((param) => grid.appendChild(field(param, values, onChange)));
    group.appendChild(grid);
    return group;
  }

  function renderEditor(node) {
    const { name, values } = parsed(node.command);
    const extras = laneNodes(node.lane).filter((item) => !isBase(item));
    const position = laneNodes(node.lane).indexOf(node) + 1;

    const head = el("div", "editor-head");
    const title = el("div", "editor-title");
    const heading = el("h3", "", displayName(node));
    const idChip = el("code", "editor-id", node.id);
    idChip.hidden = !node.label;
    title.append(
      icon("sim"),
      heading,
      idChip,
      el("span", `badge badge-lane badge-${node.lane}`, LANE_LABEL[node.lane]),
    );
    title.appendChild(
      el(
        "span",
        "editor-position",
        isBase(node)
          ? "simulator dasar jalur ini"
          : `hop ${position} dari ${laneNodes(node.lane).length}`,
      ),
    );
    head.appendChild(title);
    if (!isBase(node)) {
      const actions = el("div", "editor-actions");
      const index = extras.indexOf(node);
      const left = iconButton(
        "left",
        "Geser",
        "btn-ghost",
        () => moveNode(node.id, -1),
        `Geser ${node.id} lebih dekat ke client`,
      );
      const right = iconButton(
        "right",
        "Geser",
        "btn-ghost",
        () => moveNode(node.id, 1),
        `Geser ${node.id} lebih dekat ke server`,
      );
      left.disabled = index === 0;
      right.disabled = index === extras.length - 1;
      actions.append(
        left,
        right,
        iconButton(
          "trash",
          "Hapus",
          "btn-danger-outline",
          () => removeNode(node),
          `Hapus ${node.id}`,
        ),
      );
      head.appendChild(actions);
    }

    const nameField = el("div", "field field-name");
    const nameLabel = el("label", "", "Nama tampilan");
    nameLabel.htmlFor = "node-label";
    const nameInput = document.createElement("input");
    nameInput.id = "node-label";
    nameInput.type = "text";
    nameInput.maxLength = MAX_LABEL;
    nameInput.placeholder = node.id;
    nameInput.value = node.label || "";
    nameInput.setAttribute("aria-describedby", "node-label-hint");
    const nameHint = el(
      "p",
      "field-hint",
      `ID container tetap ${node.id} (dipakai di Container Logs).`,
    );
    nameHint.id = "node-label-hint";
    nameInput.addEventListener("input", () => {
      if (nameInput.value.trim()) node.label = nameInput.value;
      else delete node.label;
      heading.textContent = displayName(node);
      idChip.hidden = !node.label;
      const pill = switcher.querySelector(`[data-node="${node.id}"]`);
      if (pill) pill.textContent = displayName(node);
      refreshChrome();
    });
    nameField.append(nameLabel, nameInput, nameHint);

    const scenarioField = el("div", "field field-scenario");
    const scenarioLabel = el("label", "", "Scenario");
    scenarioLabel.htmlFor = "node-scenario";
    const scenarioSelect = document.createElement("select");
    scenarioSelect.id = "node-scenario";
    state.scenarios.forEach((item) =>
      scenarioSelect.appendChild(
        Object.assign(document.createElement("option"), {
          value: item.id,
          textContent: `${item.id} — ${sourceFor(item.id, node.lane)}`,
        }),
      ),
    );
    scenarioSelect.value = name;
    scenarioSelect.addEventListener("change", () => {
      node.command = commandFor(
        scenarioSelect.value,
        defaultsFor(scenarioSelect.value),
      );
      render();
    });
    const source = el("p", "source-path");
    source.append(icon("file"), el("code", "", sourceFor(name, node.lane)));
    scenarioField.append(scenarioLabel, scenarioSelect, source);

    const preview = el("code", "command-code");
    const onChange = () => {
      node.command = commandFor(name, values);
      preview.textContent = node.command;
      refreshChrome();
    };
    const params = paramsFor(name);
    const body = [head, nameField, scenarioField];
    const link = params.filter((param) => LINK_PARAMS.includes(param.name));
    const specific = params.filter(
      (param) => !LINK_PARAMS.includes(param.name),
    );
    if (link.length) body.push(paramGroup("Link", link, values, onChange));
    if (specific.length)
      body.push(paramGroup(`Parameter ${name}`, specific, values, onChange));
    const command = el("div", "command-preview");
    command.append(el("span", "command-label", "Perintah ns-3"), preview);
    body.push(command);
    editor.replaceChildren(...body);
    node.command = commandFor(name, values);
    preview.textContent = node.command;
  }

  function render() {
    if (!selectedNode()) state.selected = BASE.wifi;
    renderSwitcher();
    const node = selectedNode();
    if (node) renderEditor(node);
    refreshChrome();
  }

  async function load() {
    if (!token()) return false;
    const response = await fetch("/api/topology", {
      headers: { Authorization: `Bearer ${token()}` },
    });
    if (!response.ok) {
      announce("Gagal memuat topology.", true);
      return false;
    }
    const data = await response.json();
    state.enable4g = data.topology.enable_4g !== false;
    state.nodes = data.topology.nodes.map((node) => ({
      ...node,
      command: normalized(node.command),
    }));
    state.scenarios = data.scenarios.filter(
      (item) => window.quicScenarioConfigs?.[item.id],
    );
    state.saved = snapshot();
    render();
    announce(
      `${data.protocol || "IPv4"} · ${state.nodes.length} sim node. Perubahan berlaku saat Start.`,
    );
    return true;
  }

  async function save() {
    if (!token() || !state.nodes.length) {
      announce("Topology belum dimuat.", true);
      return false;
    }
    if (!editorValid()) {
      announce("Periksa nilai parameter node sebelum menyimpan.", true);
      return false;
    }
    state.nodes.forEach((node) => {
      if (node.label?.trim()) node.label = node.label.trim();
      else delete node.label;
    });
    const response = await fetch("/api/topology", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token()}`,
      },
      body: snapshot(),
    });
    const data = await response.json();
    if (!response.ok) {
      announce(data.detail || "Gagal menyimpan topology.", true);
      return false;
    }
    state.saved = snapshot();
    refreshChrome();
    announce("Konfigurasi disimpan. Start ulang simulasi untuk menerapkan.");
    return true;
  }

  saveButton.addEventListener("click", save);
  document.addEventListener("topology:select", (event) =>
    select(event.detail, { scroll: true }),
  );
  document.addEventListener("topology:add", (event) => addNode(event.detail));
  document.addEventListener("topology:toggle-4g", (event) => {
    state.enable4g = event.detail;
    refreshChrome();
    announce(
      state.enable4g
        ? "Client akan memakai jalur 4G (ENABLE_4G=true). Simpan atau Start untuk menerapkan."
        : "Client hanya memakai WiFi (ENABLE_4G=false); container 4G tetap jalan. Simpan atau Start untuk menerapkan.",
    );
  });
  window.topologyEditor = { load, save };
})();
