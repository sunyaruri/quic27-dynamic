#!/bin/bash
# 06 — Where does the RTT jitter come from? Pings over the plain Docker bridge (no ns-3) and
# through the ns-3 WiFi/4G links, then measures how late the VM wakes up from plain sleeps.
# ns-3 runs in realtime mode and sleeps until its next event, so a VM that wakes up late delays
# every packet it forwards; the Docker bridge path has no such sleeps.
# Needs the simulation containers; starts the dev simulation if they are not running.
source "$(dirname "$0")/lib.sh"
header "06 · Asal jitter RTT: jaringan Docker, ns-3, atau VM?"
if ! docker ps --format '{{.Names}}' | grep -qx client; then
    note "container simulasi belum jalan, menyalakan simulasi dev (±40 detik)..."
    dev_stack_up; sleep 20
fi
N=${N:-200}
ping_to() { docker exec client ping -n -c "$N" -i 0.05 "$@" 2>/dev/null | grep -v DUP | grep -oE 'time=[0-9.]+' | cut -d= -f2; }
note "ping $N paket ke tiap jalur (±30 detik)..."
ping_to 193.167.0.1                    > "$OUT/_ping_bridge.txt"
ping_to 193.167.100.100                > "$OUT/_ping_wifi.txt"
ping_to -I 193.167.4.100 193.167.6.100 > "$OUT/_ping_4g.txt"
note "uji timer VM: seberapa telat VM bangun dari sleep 1, 10, dan 50 ms (±20 detik)..."
"$PY" - "$OUT" <<'EOF'
import sys, time
out = sys.argv[1]
def stats(xs):
    xs = sorted(xs)
    if not xs:
        return None
    q = lambda p: xs[min(len(xs) - 1, int(p * len(xs)))]
    return dict(n=len(xs), min=xs[0], p50=q(.5), p95=q(.95), p99=q(.99), max=xs[-1])
def row(label, s):
    if not s:
        return f"  {label:31s} (tidak ada data)"
    return f"  {label:31s} {s['n']:>4} {s['min']:>7.2f} {s['p50']:>7.2f} {s['p95']:>7.2f} {s['p99']:>7.2f} {s['max']:>7.2f}"
head = f"  {'':31s} {'n':>4} {'min':>7} {'p50':>7} {'p95':>7} {'p99':>7} {'maks':>7}  (ms)"
print("\nRTT ping")
print(head)
p99 = {}
for key, label in (("bridge", "bridge Docker (tanpa ns-3)"), ("wifi", "WiFi lewat ns-3 (ideal ±4 ms)"),
                   ("4g", "4G lewat ns-3 (ideal ±100 ms)")):
    s = stats([float(x) for x in open(f"{out}/_ping_{key}.txt") if x.strip()])
    p99[key] = s["p99"] if s else -1
    print(row(label, s))
print("\nTimer VM: telat bangun dari sleep (idealnya < 1 ms)")
print(head)
for d, n in ((0.001, 2000), (0.010, 500), (0.050, 200)):
    over = []
    for _ in range(n):
        t = time.perf_counter(); time.sleep(d); over.append((time.perf_counter() - t - d) * 1000)
    s = stats(over)
    print(row(f"sleep {d * 1000:.0f} ms", s))
open(f"{out}/_jitter.txt", "w").write(f"{p99['bridge']:.2f} {p99['wifi']:.2f} {p99['4g']:.2f} {s['p99']:.2f}\n")
EOF
read -r b w g t50 < "$OUT/_jitter.txt"

echo; note "CPU container ns-3 dan CPU VM (st = CPU yang direbut host dari VM):"
docker stats --no-stream --format '  {{.Name}} cpu={{.CPUPerc}}' sim sim-1
vmstat 1 4 | awk 'NR==2{for(i=1;i<=NF;i++) c[$i]=i; next} NR>3{print "  us=" $c["us"] "% sy=" $c["sy"] "% id=" $c["id"] "% st=" $c["st"] "%"}'
note "virtualisasi: $(systemd-detect-virt 2>/dev/null) · clocksource: $(cat /sys/devices/system/clocksource/clocksource0/current_clocksource)"

echo
if awk -v b="$b" 'BEGIN{exit !(b >= 5)}'; then
    echo -e "${C_BAD}KESIMPULAN:${C_NC} jaringan Docker biasa (tanpa ns-3) sudah jitter (p99 $b ms): penyebabnya di VM/host, bukan ns-3."
elif awk -v w="$w" -v g="$g" 'BEGIN{exit !(w > 20 || g > 150)}'; then
    if awk -v t="$t50" 'BEGIN{exit !(t > 20)}'; then
        echo -e "${C_BAD}KESIMPULAN:${C_NC} Docker bersih (p99 $b ms), jalur ns-3 jitter (p99 WiFi $w ms, 4G $g ms), dan VM sendiri telat bangun dari sleep 50 ms (p99 +$t50 ms)."
        echo "  ns-3 mode realtime menunggu event berikutnya dengan sleep, jadi ikut telat. Penyebabnya platform VM/host,"
        echo "  bukan kode ns-3. Cek mode VirtualBox di laptop dengan diag/host-check.ps1."
    else
        echo -e "${C_BAD}KESIMPULAN:${C_NC} timer VM tepat (sleep 50 ms p99 +$t50 ms), tapi jalur ns-3 jitter (p99 WiFi $w ms, 4G $g ms): penyebabnya di dalam ns-3."
    fi
else
    echo -e "${C_OK}KESIMPULAN:${C_NC} tidak ada jitter besar saat ini (p99 WiFi $w ms, 4G $g ms)."
fi
