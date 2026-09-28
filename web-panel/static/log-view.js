// Container log view: keeps the received lines, filters them, and can pause the display without
// dropping lines (the live stream keeps running; paused lines appear on resume).
(function () {
  "use strict";

  const LIMIT = 2000;
  const PRESETS = {
    client: ["PREDICT", "STEER", "RTT=", "path-bytes", "4G"],
    server: ["RECV", "THROUGHPUT", "closed"],
  };

  const content = document.getElementById("log-content");
  const filterInput = document.getElementById("log-filter");
  const pauseButton = document.getElementById("log-pause-btn");
  const presets = document.getElementById("log-presets");
  const note = document.getElementById("log-note");
  const meta = document.getElementById("log-meta");
  const view = { lines: [], paused: false, pending: 0, filter: "", error: "" };

  const matches = (line) =>
    !view.filter || line.toLowerCase().includes(view.filter);
  const nearBottom = () =>
    content.scrollHeight - content.scrollTop - content.clientHeight < 40;

  function lineElement(text, className = "log-line") {
    const div = document.createElement("div");
    div.className = className;
    div.textContent = text;
    return div;
  }

  function updateMeta() {
    const shown = view.lines.filter(matches).length;
    meta.textContent = view.filter
      ? `${shown} dari ${view.lines.length} baris cocok dengan "${filterInput.value.trim()}"`
      : `${view.lines.length} baris`;
    if (view.paused)
      meta.textContent += ` · dijeda, ${view.pending} baris baru tertahan`;
    pauseButton.textContent = view.paused
      ? `Lanjutkan${view.pending ? ` (${view.pending})` : ""}`
      : "Jeda";
    pauseButton.setAttribute("aria-pressed", String(view.paused));
  }

  function render() {
    if (view.error) {
      content.replaceChildren(
        lineElement(`Error: ${view.error}`, "log-line error"),
      );
    } else {
      const shown = view.lines.filter(matches);
      const empty = view.lines.length
        ? "Tidak ada baris yang cocok dengan filter."
        : "Menunggu log…";
      content.replaceChildren(
        ...(shown.length
          ? shown.map((line) => lineElement(line))
          : [lineElement(empty, "log-line muted")]),
      );
    }
    content.scrollTop = content.scrollHeight;
    updateMeta();
  }

  function push(line) {
    view.error = "";
    view.lines.push(line);
    if (view.lines.length > LIMIT)
      view.lines.splice(0, view.lines.length - LIMIT);
    if (view.paused) {
      view.pending += 1;
      updateMeta();
      return;
    }
    if (matches(line)) {
      const stick = nearBottom();
      content.querySelector(".muted")?.remove();
      content.appendChild(lineElement(line));
      while (content.children.length > LIMIT) content.firstChild.remove();
      if (stick) content.scrollTop = content.scrollHeight;
    }
    updateMeta();
  }

  function set(lines) {
    view.error = "";
    view.lines = lines.slice(-LIMIT);
    if (view.paused) updateMeta();
    else render();
  }

  function clear() {
    view.lines = [];
    view.pending = 0;
    view.error = "";
    render();
  }

  function showError(message) {
    view.error = message;
    render();
  }

  function applyFilter(value) {
    filterInput.value = value;
    view.filter = value.trim().toLowerCase();
    presets
      .querySelectorAll("button")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.textContent === value),
        ),
      );
    render();
  }

  function setContainer(name) {
    presets.replaceChildren(
      ...(PRESETS[name] || []).map((term) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "log-preset";
        button.textContent = term;
        button.setAttribute("aria-pressed", String(filterInput.value === term));
        button.addEventListener("click", () =>
          applyFilter(filterInput.value === term ? "" : term),
        );
        return button;
      }),
    );
    const isSim = name.startsWith("sim");
    note.hidden = !isSim;
    note.textContent = isSim
      ? `ns-3 di ${name} hanya mencetak scenario yang dipakai. Paket yang lewat direkam ke logs/${name}/trace_node_left.pcap dan trace_node_right.pcap.`
      : "";
  }

  filterInput.addEventListener("input", () => applyFilter(filterInput.value));
  pauseButton.addEventListener("click", () => {
    view.paused = !view.paused;
    view.pending = 0;
    if (view.paused) updateMeta();
    else render();
  });

  window.logView = { push, set, clear, showError, setContainer };
  render();
})();
