// Container log view: keeps the received lines, filters them by research-relevant category, and
// can pause the display without dropping lines (the live stream keeps running; paused lines
// appear on resume).
(function () {
  "use strict";

  const LIMIT = 2000;
  const ERRORS = {
    label: "Error & peringatan",
    re: /error|fail|warn|exit ret=[1-9]/i,
  };
  // Patterns follow the printf formats in picoquic-app/agri_sensor.c and agri_gateway.c.
  const FILTERS = {
    client: [
      {
        label: "Prediksi LSTM (handover diprediksi)",
        re: /PREDICT imminent|LSTM-sched p=/,
      },
      {
        label: "Keputusan pindah jalur (steering)",
        re: /STEER ->|REROUTE|RE-WEIGHT|want to reroute/,
      },
      {
        label: "Aktivasi jalur 4G (probe)",
        re: /ON-DEMAND probe|4G path added|BULK aggregation/,
      },
      { label: "Latensi per record (RTT)", re: /<- RESP seq=/ },
      { label: "Record terkirim", re: /DATA seq=/ },
      { label: "Sinyal WiFi & posisi traktor", re: /\] dist=\d+ rssi=/ },
      { label: "Byte per jalur (WiFi / 4G)", re: /path-bytes:/ },
      {
        label: "Konfigurasi awal",
        re: /steer mode =|mobility seed|MP-QUIC client|scheduler enabled|BULK load|PRIORITY:/,
      },
      ERRORS,
    ],
    server: [
      { label: "Record diterima", re: /RECV stream/ },
      { label: "Balasan ke client", re: /-> RESP seq=/ },
      { label: "Throughput", re: /THROUGHPUT/ },
      { label: "Koneksi ditutup", re: /connection closed/ },
      ERRORS,
    ],
  };

  const content = document.getElementById("log-content");
  const filterSelect = document.getElementById("log-filter");
  const pauseButton = document.getElementById("log-pause-btn");
  const note = document.getElementById("log-note");
  const meta = document.getElementById("log-meta");
  const view = {
    lines: [],
    filters: [],
    active: null,
    counts: [],
    paused: false,
    pending: 0,
    error: "",
  };

  const matches = (line) => !view.active || view.active.re.test(line);
  const nearBottom = () =>
    content.scrollHeight - content.scrollTop - content.clientHeight < 40;

  function lineElement(text, className = "log-line") {
    const div = document.createElement("div");
    div.className = className;
    div.textContent = text;
    return div;
  }

  function recount() {
    view.counts = view.filters.map(
      (filter) => view.lines.filter((line) => filter.re.test(line)).length,
    );
  }

  function updateOptions() {
    [...filterSelect.options].forEach((option, index) => {
      option.textContent = index
        ? `${view.filters[index - 1].label} (${view.counts[index - 1]})`
        : `Semua baris (${view.lines.length})`;
    });
  }

  function updateMeta() {
    const shown = view.active
      ? view.counts[view.filters.indexOf(view.active)]
      : view.lines.length;
    meta.textContent = view.active
      ? `${shown} dari ${view.lines.length} baris: ${view.active.label}`
      : `${view.lines.length} baris`;
    if (view.paused)
      meta.textContent += ` · dijeda, ${view.pending} baris baru tertahan`;
    pauseButton.textContent = view.paused
      ? `Lanjutkan${view.pending ? ` (${view.pending})` : ""}`
      : "Jeda";
    pauseButton.setAttribute("aria-pressed", String(view.paused));
    updateOptions();
  }

  function render() {
    if (view.error) {
      content.replaceChildren(
        lineElement(`Error: ${view.error}`, "log-line error"),
      );
    } else {
      const shown = view.lines.filter(matches);
      const empty = view.lines.length
        ? "Tidak ada baris untuk filter ini."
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
    view.filters.forEach((filter, index) => {
      if (filter.re.test(line)) view.counts[index] += 1;
    });
    if (view.lines.length > LIMIT) {
      view.lines.splice(0, view.lines.length - LIMIT);
      recount();
    }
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
    recount();
    if (view.paused) updateMeta();
    else render();
  }

  function clear() {
    view.lines = [];
    view.pending = 0;
    view.error = "";
    recount();
    render();
  }

  function showError(message) {
    view.error = message;
    render();
  }

  function setContainer(name) {
    view.filters = FILTERS[name] || [];
    view.active = null;
    filterSelect.replaceChildren(
      ...[null, ...view.filters].map((filter, index) =>
        Object.assign(document.createElement("option"), {
          value: String(index),
        }),
      ),
    );
    filterSelect.hidden = !view.filters.length;
    recount();
    updateMeta();
    const isSim = name.startsWith("sim");
    note.hidden = !isSim;
    note.textContent = isSim
      ? `ns-3 di ${name} hanya mencetak scenario yang dipakai. Paket yang lewat direkam ke logs/${name}/trace_node_left.pcap dan trace_node_right.pcap; jumlahnya tampil di kartu topologi.`
      : "";
  }

  filterSelect.addEventListener("change", () => {
    view.active = view.filters[Number(filterSelect.value) - 1] || null;
    render();
  });
  pauseButton.addEventListener("click", () => {
    view.paused = !view.paused;
    view.pending = 0;
    if (view.paused) updateMeta();
    else render();
  });

  window.logView = { push, set, clear, showError, setContainer };
  render();
})();
