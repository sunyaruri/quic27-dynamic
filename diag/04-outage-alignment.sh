#!/bin/bash
# 04 — Does the fixed outage window (98:135 s ≈ seq 33–45) line up with the moment the tractor
# actually leaves WiFi range (distance > 330 m in agri_sensor) for seed 42?
source "$(dirname "$0")/lib.sh"
header "04 · Jendela outage selaras dengan lintasan traktor?"
run_case off-outage STEER_MODE=off
d="$OUT/off-outage"
clean "$d/client.log" | sed -nE 's/.*DATA seq=([0-9]+) -> server \(dist=([0-9]+).*/\1 \2/p' > "$OUT/_seq_dist.txt"
first=$(awk '$2>330{print $1; exit}' "$OUT/_seq_dist.txt")
last=$(awk '$2>330{l=$1} END{print l}' "$OUT/_seq_dist.txt")
d33=$(awk '$1==33{print $2}' "$OUT/_seq_dist.txt")

echo
echo "Outage ns-3 (WIFI_OUTAGES=98:135)          : ±seq 33–45 (tick 3 s)"
echo "Jarak traktor di seq 33 (outage mulai)     : ${d33:-?} m"
echo "Traktor di luar jangkauan (> 330 m)        : seq ${first:-tidak pernah}${last:+–$last}"
echo "Record terakhir diterima gateway (mode off): seq $(recv_max "$d")"

[ -z "$first" ] || [ $(( first > 33 ? first - 33 : 33 - first )) -gt 2 ]
verdict $? "WiFi dimatikan di ±seq 33, sedangkan traktor baru keluar jangkauan di seq ${first:-(tidak pernah)}."
