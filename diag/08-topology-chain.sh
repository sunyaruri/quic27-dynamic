#!/bin/bash
# 08 — Do packets really pass through every simulator node the web panel adds?
# Runs the stack the panel would start (topology.py write_compose) for several topologies. Every
# node gets its own delay, so the ping RTT of a lane must equal 2 x the sum of the delays of the
# nodes on that lane, and each node's interface counters must move only when its own lane carries
# traffic. Also checks that QUIC data from the client reaches the server through the chains, and
# that the panel's 4G switch (enable_4g -> ENABLE_4G) decides whether the client uses the 4G path.
# Uses the existing images (no build) and stops any running simulation. ±75 s per case.
source "$(dirname "$0")/lib.sh"
header "08 · Node simulator tambahan: apakah paket benar-benar lewat setiap node?"

PANEL_PY="$ROOT/web-panel/.venv/bin/python"
[ -x "$PANEL_PY" ] || PANEL_PY="$PY"
N=${N:-60}
QUIC_WINDOW=${QUIC_WINDOW:-60}
DIR="$OUT/08"
mkdir -p "$DIR"
export SEED=42 STEER_MODE=predictive SIM_TIME=3600

# name|topology json (delays are one-way, per node; enable_4g defaults to true)
CASES=(
'base|{"nodes":[{"id":"sim","lane":"wifi","command":"simple-p2p --delay=5ms --bandwidth=10Mbps --queue=100"},{"id":"sim-1","lane":"cellular","command":"simple-p2p --delay=25ms --bandwidth=10Mbps --queue=100"}]}'
'4g-off|{"nodes":[{"id":"sim","lane":"wifi","command":"simple-p2p --delay=5ms --bandwidth=10Mbps --queue=100"},{"id":"sim-1","lane":"cellular","command":"simple-p2p --delay=25ms --bandwidth=10Mbps --queue=100"}],"enable_4g":false}'
'wifi+1|{"nodes":[{"id":"sim","lane":"wifi","command":"simple-p2p --delay=5ms --bandwidth=10Mbps --queue=100"},{"id":"sim-1","lane":"cellular","command":"simple-p2p --delay=25ms --bandwidth=10Mbps --queue=100"},{"id":"sim-node-1","lane":"wifi","command":"simple-p2p --delay=20ms --bandwidth=10Mbps --queue=100"}]}'
'4g+1|{"nodes":[{"id":"sim","lane":"wifi","command":"simple-p2p --delay=5ms --bandwidth=10Mbps --queue=100"},{"id":"sim-1","lane":"cellular","command":"simple-p2p --delay=25ms --bandwidth=10Mbps --queue=100"},{"id":"sim-node-1","lane":"cellular","command":"simple-p2p --delay=15ms --bandwidth=10Mbps --queue=100"}]}'
'mix-2wifi+1-4g|{"nodes":[{"id":"sim","lane":"wifi","command":"simple-p2p --delay=5ms --bandwidth=10Mbps --queue=100"},{"id":"sim-1","lane":"cellular","command":"simple-p2p --delay=25ms --bandwidth=10Mbps --queue=100"},{"id":"sim-node-1","lane":"wifi","command":"simple-p2p --delay=10ms --bandwidth=10Mbps --queue=100","label":"Tower sawah"},{"id":"sim-node-2","lane":"wifi","command":"simple-p2p --delay=30ms --bandwidth=10Mbps --queue=100"},{"id":"sim-node-3","lane":"cellular","command":"simple-p2p --delay=15ms --bandwidth=10Mbps --queue=100"}]}'
)

compose() { docker compose -f "$1" --project-directory "$ROOT" -p quic27 "${@:2}"; }
counter() { docker exec "$1" cat "/sys/class/net/$2/statistics/rx_packets" 2>/dev/null || echo 0; }

# Stop whatever the panel or an earlier case left running.
for f in "$ROOT/.active-compose.yml" "$DIR"/compose-*.yml; do
    [ -f "$f" ] && compose "$f" down --remove-orphans >/dev/null 2>&1
done
docker compose -p quic27 down --remove-orphans >/dev/null 2>&1

REPORT="$DIR/report.txt"
: > "$REPORT"
FAILED=0
for entry in "${CASES[@]}"; do
    name=${entry%%|*}; topo=${entry#*|}; case_dir="$DIR/$name"; file="$DIR/compose-$name.yml"
    mkdir -p "$case_dir"
    echo "$topo" > "$case_dir/topology.json"
    note "[$name] membuat compose dan menyalakan simulasi..."
    "$PANEL_PY" - "$ROOT" "$topo" "$file" <<'EOF' || { echo "gagal membuat compose"; exit 1; }
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(sys.argv[1]) / "web-panel"))
from topology import write_compose
write_compose(Path(sys.argv[3]), Path(sys.argv[1]), json.loads(sys.argv[2]))
EOF
    compose "$file" up -d > "$case_dir/up.log" 2>&1

    # Wait for the first QUIC response (client -> chain -> server -> back).
    for _ in $(seq 1 45); do
        docker logs client 2>&1 | grep -q 'RESP seq=' && break
        sleep 2
    done
    docker ps -a --filter label=com.docker.compose.project=quic27 --format '{{.Names}} {{.State}}' > "$case_dir/containers.txt"

    # Ping each lane from its own client address, reading every node's counters around it.
    client_wifi=$(grep -m1 'CLIENT_WIFI_IP' "$file" | grep -oE '[0-9]+(\.[0-9]+){3}')
    client_cell=$(grep -m1 'CLIENT_CELL_IP' "$file" | grep -oE '[0-9]+(\.[0-9]+){3}')
    nodes=$("$PANEL_PY" -c "import json,sys; print(' '.join(n['id']+':'+n['lane'] for n in json.loads(sys.argv[1])['nodes']))" "$topo")
    for lane in wifi cellular; do
        if [ "$lane" = wifi ]; then src=$client_wifi; dst=193.167.100.100; else src=$client_cell; dst=193.167.6.100; fi
        : > "$case_dir/counters-$lane.txt"
        for n in $nodes; do id=${n%%:*}; echo "$id before $(counter "$id" eth0) $(counter "$id" eth1)" >> "$case_dir/counters-$lane.txt"; done
        docker exec client ping -n -c "$N" -i 0.1 -I "$src" "$dst" > "$case_dir/ping-$lane.txt" 2>&1
        for n in $nodes; do id=${n%%:*}; echo "$id after $(counter "$id" eth0) $(counter "$id" eth1)" >> "$case_dir/counters-$lane.txt"; done
    done

    note "[$name] mengamati trafik QUIC selama $QUIC_WINDOW detik..."
    since=$(date +%s)
    sleep "$QUIC_WINDOW"
    docker logs --since "$since" client > "$case_dir/client.log" 2>&1
    docker logs --since "$since" server > "$case_dir/server.log" 2>&1
    compose "$file" down --remove-orphans > "$case_dir/down.log" 2>&1

    "$PANEL_PY" - "$case_dir" "$topo" "$N" "$name" >> "$REPORT" <<'EOF'
import json, re, statistics, sys
from pathlib import Path
d, topo, n_ping, name = Path(sys.argv[1]), json.loads(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
nodes = topo["nodes"]
delay = {x["id"]: int(re.search(r"--delay=(\d+)ms", x["command"]).group(1)) for x in nodes}
lane_of = {x["id"]: x["lane"] for x in nodes}
ok = True
lines = [f"== {name} =="]
containers = dict(l.split() for l in (d / "containers.txt").read_text().split("\n") if l.strip())
want = ["client", "server"] + [x["id"] for x in nodes]
down = [c for c in want if containers.get(c) != "running"]
ok &= not down
lines.append(f"  container: {len(want) - len(down)}/{len(want)} running" + (f"  (bermasalah: {', '.join(down)})" if down else ""))
for lane, label in (("wifi", "WiFi"), ("cellular", "4G")):
    base = "sim" if lane == "wifi" else "sim-1"
    on_lane = [i for i in delay if lane_of[i] == lane and i != base] + [base]
    expected = 2 * sum(delay[i] for i in on_lane)
    text = (d / f"ping-{lane}.txt").read_text()
    rtts = [float(x) for x in re.findall(r"time=([\d.]+)", text)]
    med = statistics.median(rtts) if rtts else float("nan")
    rtt_ok = bool(rtts) and expected - 2 <= med <= expected + 30 and len(rtts) >= 0.9 * n_ping
    counts = {}
    for row in (d / f"counters-{lane}.txt").read_text().split("\n"):
        if row.strip():
            node, when, eth0, eth1 = row.split()
            counts.setdefault(node, {})[when] = (int(eth0), int(eth1))
    moved = {k: min(v["after"][0] - v["before"][0], v["after"][1] - v["before"][1]) for k, v in counts.items()}
    through = all(moved[i] >= 0.9 * n_ping for i in on_lane)
    quiet = all(moved[i] < 0.5 * n_ping for i in moved if i not in on_lane)
    ok &= rtt_ok and through and quiet
    chain = " -> ".join(on_lane)
    lines.append(f"  {label:4s} jalur client -> {chain} -> server")
    lines.append(f"       ping: {len(rtts)}/{n_ping} balas, median {med:.1f} ms, harapan >= {expected} ms  [{'OK' if rtt_ok else 'SALAH'}]")
    lines.append("       paket diteruskan per node: " + ", ".join(f"{k}={moved[k]}" for k in moved)
                 + f"  [{'OK' if through and quiet else 'SALAH'}]")
client = (d / "client.log").read_text().replace("\r", "")
server = (d / "server.log").read_text().replace("\r", "")
sent = set(map(int, re.findall(r"DATA seq=(\d+)", client)))
got = set(map(int, re.findall(r'"seq":(\d+)', server)))
resp = [float(x) for x in re.findall(r"RTT=([\d.]+) ms", client)]
bytes4g = re.findall(r"4g\(1\)=(\d+)", client)
enable_4g = topo.get("enable_4g", True)
used_4g = bool(bytes4g) and int(bytes4g[-1]) > 0
g4_ok = used_4g == enable_4g
ok &= g4_ok
quic_ok = bool(sent) and len(sent & got) >= 0.9 * len(sent)
ok &= quic_ok
lines.append(f"  QUIC: client kirim {len(sent)} record, server terima {len(sent & got)}"
             f", median RTT aplikasi {statistics.median(resp):.0f} ms" if resp else f"  QUIC: client kirim {len(sent)}, server terima {len(sent & got)}")
lines[-1] += f"  [{'OK' if quic_ok else 'SALAH'}]"
lines.append(f"  4G di client: {'ON' if enable_4g else 'OFF'}, byte lewat 4G (path 1): {bytes4g[-1] if bytes4g else 0}"
             f"  [{'OK' if g4_ok else 'SALAH'}]")
lines.append(f"  KESIMPULAN {name}: {'BENAR' if ok else 'ADA YANG SALAH'}")
print("\n".join(lines) + "\n")
sys.exit(0 if ok else 1)
EOF
    [ $? -eq 0 ] || FAILED=1
done

echo
cat "$REPORT"
if [ "$FAILED" -eq 0 ]; then
    echo -e "${C_OK}HASIL: semua topologi benar — paket lewat setiap node sesuai urutan dan delay-nya${C_NC}"
else
    echo -e "${C_BAD}HASIL: ada topologi yang salah — lihat $DIR${C_NC}"
fi
note "Simulasi dimatikan lagi. Detail per kasus: $DIR/<kasus>/"
