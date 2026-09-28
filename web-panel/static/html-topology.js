// Topology view: one client fans out to the WiFi and 4G lanes and joins at one server.
// Simulator order inside a lane is the order packets traverse.
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  // ponytail: mirrors LANES/build_compose addressing in web-panel/topology.py so unsaved drafts
  // can be drawn; keep both in sync if the addressing plan changes.
  const LANES = {
    wifi: {
      label: "WiFi",
      base: "sim",
      left: "leftnet0",
      right: "rightnet0",
      slot: 0,
      clientSubnet: "193.167.0.0/24",
      serverSubnet: "193.167.100.0/24",
      serverIp: "193.167.100.100",
      baseLeft: "193.167.0.2",
      baseRight: "193.167.100.2",
    },
    cellular: {
      label: "4G",
      base: "sim-1",
      left: "leftnet1",
      right: "rightnet1",
      slot: 16,
      clientSubnet: "193.167.4.0/24",
      serverSubnet: "193.167.6.0/24",
      serverIp: "193.167.6.100",
      baseLeft: "193.167.4.2",
      baseRight: "193.167.6.2",
    },
  };
  const MAX_EXTRA_PER_LANE = 6; // topology.py MAX_EXTRA_PER_LANE
  const STATE_TEXT = {
    running: "running",
    stopped: "stopped",
    idle: "belum dibuat",
  };

  const prefix = (ip) => ip.slice(0, ip.lastIndexOf("."));

  // Links and addresses of one lane, extras first, then the base simulator.
  function planLane(laneId, nodes) {
    const spec = LANES[laneId];
    const extras = nodes.filter(
      (node) => node.lane === laneId && node.id !== spec.base,
    );
    const chain = [...extras.map((node) => node.id), spec.base];
    const hops = ["client", ...chain, "server"];
    const nets = extras.map((_, i) => ({
      name: `web-${laneId}-${i}`,
      subnet: `10.250.${spec.slot + i}.0/24`,
    }));
    nets.push(
      { name: spec.left, subnet: spec.clientSubnet },
      { name: spec.right, subnet: spec.serverSubnet },
    );
    const links = hops
      .slice(1)
      .map((to, i) => ({ from: hops[i], to, lane: laneId, ...nets[i] }));
    const addresses = {};
    extras.forEach((node, i) => {
      addresses[node.id] = [
        `10.250.${spec.slot + i}.2`,
        i + 1 < extras.length
          ? `10.250.${spec.slot + i + 1}.3`
          : `${prefix(spec.baseLeft)}.3`,
      ];
    });
    addresses[spec.base] = [spec.baseLeft, spec.baseRight];
    const clientIp = extras.length
      ? `10.250.${spec.slot}.100`
      : `${prefix(spec.baseLeft)}.100`;
    return { chain, links, addresses, clientIp, serverIp: spec.serverIp };
  }

  function stateOf(status) {
    if (status?.state === "running") return "running";
    if (status?.state === "stopped" || status?.state === "error")
      return "stopped";
    return "idle";
  }

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#i-${name}`);
    svg.appendChild(use);
    return svg;
  }

  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function summary(command) {
    const [name, ...args] = (command || "").split(/\s+/).filter(Boolean);
    const values = args
      .map((arg) => arg.split("=")[1])
      .filter(Boolean)
      .slice(0, 2);
    return [name, ...values].join(" · ");
  }

  class HTMLTopology {
    constructor() {
      this.container = document.querySelector(".topology-main-container");
      this.nodes = [];
      this.statuses = new Map();
      this.samples = new Map();
      this.rates = new Map();
      this.selected = null;
      this.signature = null;
      this.cards = new Map();
      this.paths = [];
      if (!this.container) return;
      new ResizeObserver(() => this.drawLinks()).observe(this.container);
      this.render();
    }

    setTopology(nodes, { enable4g = true } = {}) {
      this.nodes = nodes || [];
      this.enable4g = enable4g;
      this.render();
    }

    update(containers) {
      this.statuses = new Map(
        (containers || []).map((item) => [item.name, item]),
      );
      this.updateRates();
      this.applyStatuses();
    }

    // Packets per second from the change since the previous status poll.
    updateRates() {
      const now = performance.now();
      this.statuses.forEach((item, name) => {
        const packets = item.packets;
        const previous = this.samples.get(name);
        if (!packets) {
          this.samples.delete(name);
          this.rates.delete(name);
          return;
        }
        const seconds = previous ? (now - previous.t) / 1000 : 0;
        const rate = (key) => Math.round((packets[key] - previous[key]) / seconds);
        if (seconds > 0.5 && packets.to_server >= previous.to_server && packets.to_client >= previous.to_client) {
          this.rates.set(name, { to_server: rate("to_server"), to_client: rate("to_client") });
        } else {
          this.rates.delete(name);
        }
        this.samples.set(name, { ...packets, t: now });
      });
    }

    setSelected(id) {
      this.selected = id;
      this.cards.forEach((card, name) =>
        card.classList.toggle("is-selected", name === id),
      );
    }

    card(name, { kind, title, subtitle, addresses }) {
      const selectable = kind === "sim";
      const card = el(
        selectable ? "button" : "div",
        `topo-node topo-node-${kind}`,
      );
      if (selectable) {
        card.type = "button";
        card.setAttribute("aria-label", `Atur ${name}`);
        card.title = title === name ? name : `${title} (${name})`;
        card.addEventListener("click", () =>
          document.dispatchEvent(
            new CustomEvent("topology:select", { detail: name }),
          ),
        );
      }
      const head = el("div", "topo-node-head");
      head.append(icon(kind), el("strong", "topo-node-title", title));
      const status = el("span", "topo-node-status");
      status.append(el("span", "status-dot"), el("span", "status-text"));
      card.append(head, el("span", "topo-node-sub", subtitle), status);
      if (kind === "sim") {
        const traffic = el("div", "topo-node-traffic");
        traffic.hidden = true;
        traffic.title =
          "Paket yang masuk ke node ini: dari arah client (menuju server) dan dari arah server (menuju client). Dibaca dari counter interface eth0/eth1.";
        traffic.append(el("span", "to-server"), el("span", "to-client"));
        card.appendChild(traffic);
      }
      const list = el("dl", "topo-node-ips");
      addresses.forEach(([label, ip]) =>
        list.append(el("dt", "", label), el("dd", "", ip)),
      );
      card.appendChild(list);
      this.cards.set(name, card);
      return card;
    }

    render() {
      if (!this.container) return;
      const signature = JSON.stringify([this.nodes, this.enable4g]);
      if (signature === this.signature) return;
      this.signature = signature;
      this.cards.clear();
      this.plans = Object.keys(LANES).map((laneId) => [
        laneId,
        planLane(laneId, this.nodes),
      ]);

      const canvas = el("div", "topo");
      this.svg = document.createElementNS(SVG_NS, "svg");
      this.svg.setAttribute("class", "topo-links");
      this.svg.setAttribute("aria-hidden", "true");
      this.labels = el("div", "topo-labels");
      this.labels.setAttribute("aria-hidden", "true");

      const clientCol = el("div", "topo-end");
      clientCol.appendChild(
        this.card("client", {
          kind: "client",
          title: "Client",
          subtitle: "agri_sensor",
          addresses: this.plans.map(([laneId, plan]) => [
            LANES[laneId].label,
            plan.clientIp,
          ]),
        }),
      );
      const serverCol = el("div", "topo-end");
      serverCol.appendChild(
        this.card("server", {
          kind: "server",
          title: "Server",
          subtitle: "agri_gateway",
          addresses: this.plans.map(([laneId, plan]) => [
            LANES[laneId].label,
            plan.serverIp,
          ]),
        }),
      );

      const lanes = el("div", "topo-lanes");
      this.plans.forEach(([laneId, plan]) => {
        const spec = LANES[laneId];
        const off = laneId === "cellular" && this.enable4g === false;
        const lane = el("div", `topo-lane topo-lane-${laneId}${off ? " is-off" : ""}`);
        const head = el("div", "topo-lane-head");
        const extras = plan.chain.length - 1;
        head.append(
          el("span", "lane-tag", spec.label),
          el(
            "span",
            "lane-meta",
            `${plan.chain.length} sim node${extras ? ` · ${extras} tambahan` : ""}`,
          ),
        );
        const add = el("button", "lane-add btn btn-ghost btn-small");
        add.type = "button";
        add.disabled = extras >= MAX_EXTRA_PER_LANE;
        add.title = add.disabled
          ? `Maksimal ${MAX_EXTRA_PER_LANE} node tambahan per jalur`
          : "";
        add.append(icon("plus"), el("span", "", "Tambah node"));
        add.setAttribute(
          "aria-label",
          `Tambah sim node di jalur ${spec.label}`,
        );
        add.addEventListener("click", () =>
          document.dispatchEvent(
            new CustomEvent("topology:add", { detail: laneId }),
          ),
        );
        head.appendChild(add);
        if (laneId === "cellular") {
          const toggle = el("label", "lane-switch");
          const input = document.createElement("input");
          input.type = "checkbox";
          input.setAttribute("role", "switch");
          input.checked = !off;
          input.addEventListener("change", () =>
            document.dispatchEvent(
              new CustomEvent("topology:toggle-4g", { detail: input.checked }),
            ),
          );
          toggle.title = "ENABLE_4G: apakah client QUIC memakai jalur 4G";
          input.setAttribute("aria-label", "Jalur 4G dipakai client QUIC (ENABLE_4G)");
          toggle.append(input, el("span", "lane-switch-state", off ? "OFF" : "ON"));
          head.appendChild(toggle);
        }
        const row = el("div", "topo-lane-row");
        plan.chain.forEach((id) => {
          const node = this.nodes.find((item) => item.id === id);
          row.appendChild(
            this.card(id, {
              kind: "sim",
              title:
                node?.label || (id === spec.base ? `${id} (${spec.label})` : id),
              subtitle: summary(node?.command),
              addresses: [
                ...(node?.label ? [["id", id]] : []),
                ["in", plan.addresses[id][0]],
                ["out", plan.addresses[id][1]],
              ],
            }),
          );
        });
        lane.append(head, row);
        lanes.appendChild(lane);
      });

      canvas.append(this.svg, clientCol, lanes, serverCol, this.labels);
      this.container.replaceChildren(canvas);
      this.canvas = canvas;
      this.setSelected(this.selected);
      this.applyStatuses();
      requestAnimationFrame(() => this.drawLinks());
    }

    linkState(link) {
      const states = [link.from, link.to].map((name) =>
        stateOf(this.statuses.get(name)),
      );
      if (states.every((state) => state === "running")) return "running";
      return states.includes("stopped") ? "stopped" : "idle";
    }

    showTraffic(traffic, name) {
      const packets = this.statuses.get(name)?.packets;
      traffic.hidden = !packets;
      if (!packets) return;
      const rate = this.rates.get(name);
      [["to-server", "to_server", "→", "menuju server"], ["to-client", "to_client", "←", "menuju client"]].forEach(
        ([className, key, arrow, label]) => {
          const perSecond = rate ? rate[key] : null;
          const span = traffic.querySelector(`.${className}`);
          span.textContent = `${arrow} ${packets[key].toLocaleString("id-ID")}${perSecond === null ? "" : ` · ${perSecond}/s`}`;
          span.setAttribute(
            "aria-label",
            `${packets[key]} paket ${label}${perSecond === null ? "" : `, ${perSecond} per detik`}`,
          );
        },
      );
    }

    linkClass(link) {
      const off = link.lane === "cellular" && this.enable4g === false;
      return `topo-link ${this.linkState(link)}${off ? " lane-off" : ""}`;
    }

    applyStatuses() {
      this.cards.forEach((card, name) => {
        const state = stateOf(this.statuses.get(name));
        card.dataset.state = state;
        card.querySelector(".status-text").textContent = STATE_TEXT[state];
        const traffic = card.querySelector(".topo-node-traffic");
        if (traffic) this.showTraffic(traffic, name);
      });
      this.paths.forEach(({ path, link }) =>
        path.setAttribute("class", this.linkClass(link)),
      );
    }

    drawLinks() {
      if (!this.canvas || !this.plans) return;
      const box = this.canvas.getBoundingClientRect();
      const width = this.canvas.scrollWidth;
      const height = this.canvas.scrollHeight;
      this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      this.svg.setAttribute("width", width);
      this.svg.setAttribute("height", height);
      this.svg.replaceChildren();
      this.labels.replaceChildren();
      this.paths = [];
      const anchor = (name, side) => {
        const rect = this.cards.get(name).getBoundingClientRect();
        return [
          side === "right" ? rect.right - box.left : rect.left - box.left,
          rect.top - box.top + rect.height / 2,
        ];
      };
      this.plans.forEach(([, plan]) =>
        plan.links.forEach((link) => {
          const [x1, y1] = anchor(link.from, "right");
          const [x2, y2] = anchor(link.to, "left");
          const bend = (x2 - x1) / 2;
          const d =
            Math.abs(y2 - y1) < 1
              ? `M${x1},${y1} L${x2},${y2}`
              : `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute("d", d);
          path.setAttribute("class", this.linkClass(link));
          this.svg.appendChild(path);
          this.paths.push({ path, link });
          const label = el(
            "div",
            `topo-label${link.lane === "cellular" && this.enable4g === false ? " lane-off" : ""}`,
          );
          label.append(
            el("span", "topo-label-net", link.name),
            el("span", "topo-label-subnet", link.subnet),
          );
          label.style.left = `${(x1 + x2) / 2}px`;
          label.style.top = `${(y1 + y2) / 2}px`;
          this.labels.appendChild(label);
        }),
      );
    }
  }

  function init() {
    window.htmlTopologyInstance = new HTMLTopology();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
