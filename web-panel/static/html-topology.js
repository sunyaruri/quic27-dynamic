// Topology view: simulator order is the order packets traverse.
(function () {
  "use strict";
  class HTMLTopology {
    constructor() {
      this.container = document.querySelector(".topology-main-container");
      this.topology = [];
      this.statuses = new Map();
      this.render();
    }
    setTopology(nodes) {
      this.topology = nodes || [];
      this.render();
    }
    update(containers) {
      this.statuses = new Map((containers || []).map(item => [item.name, item]));
      this.render();
    }
    node(name, label, selectable = false) {
      const status = this.statuses.get(name);
      const element = document.createElement(selectable ? "button" : "div");
      if (selectable) {
        element.type = "button";
        element.addEventListener("click", () => document.dispatchEvent(new CustomEvent("topology:select", { detail: name })));
        element.setAttribute("aria-label", `Atur node ${name}`);
      }
      element.className = `topology-node ${status?.state === "running" ? "running" : "inactive"}`;
      const title = document.createElement("strong");
      title.textContent = label;
      const state = document.createElement("span");
      state.textContent = status?.state || "not_created";
      element.append(title, state);
      if (status?.ip_addresses?.length) {
        const ip = document.createElement("small");
        ip.textContent = status.ip_addresses.find(value => value.includes("IPv4"))?.split(" ")[0] || "";
        element.appendChild(ip);
      }
      return element;
    }
    render() {
      if (!this.container) return;
      this.container.replaceChildren();
      for (const [lane, label, base] of [["wifi", "WiFi", "sim"], ["cellular", "4G", "sim-1"]]) {
        const section = document.createElement("section");
        section.className = "topology-lane";
        const heading = document.createElement("h3");
        heading.textContent = label;
        const flow = document.createElement("div");
        flow.className = "topology-flow";
        const nodes = [
          ["client", "Client", false],
          ...this.topology.filter(node => node.lane === lane && node.id !== base).map(node => [node.id, node.id, true]),
          [base, base === "sim" ? "SIM (WiFi)" : "SIM-1 (4G)", true],
          ["server", "Server", false],
        ];
        nodes.forEach(([id, title, selectable], index) => {
          if (index) {
            const link = document.createElement("span");
            link.className = "topology-link";
            link.textContent = "→";
            link.setAttribute("aria-hidden", "true");
            flow.appendChild(link);
          }
          flow.appendChild(this.node(id, title, selectable));
        });
        section.append(heading, flow);
        this.container.appendChild(section);
      }
    }
  }
  function init() { window.htmlTopologyInstance = new HTMLTopology(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
