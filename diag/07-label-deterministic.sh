#!/bin/bash
# 07 — Is the handover_imminent label a deterministic function of the current row (RSSI, trend,
# direction)? If a fixed rule reproduces it, a high model score says nothing about prediction.
source "$(dirname "$0")/lib.sh"
header "07 · Label handover_imminent bisa dihitung dari satu baris?"
"$PY" - vm4-csv*/lstm_enhanced.csv <<'EOF'
import csv, sys
THR = -85
def rule(r):
    rssi, trend, direction = float(r["rssi"]), float(r["rssi_trend"]), int(float(r["direction"]))
    if direction != 1:
        return 0
    if rssi <= THR + 10 and trend < -0.3 and 0 < (rssi - THR) / -trend <= 12:
        return 1
    return 1 if THR < rssi <= THR + 3 else 0
tot = ok = pos = 0
for path in sys.argv[1:]:
    for r in csv.DictReader(open(path)):
        y = int(r["handover_imminent"])
        tot += 1; pos += y; ok += rule(r) == y
print(f"\nbaris data latih: {tot}   label=1: {pos} ({100 * pos / tot:.1f}%)")
print("aturan: menjauh, RSSI <= -75, turun > 0,3 dB/s dan menyentuh -85 dalam <= 12 s; atau -85 < RSSI <= -82")
print(f"aturan tetap itu cocok dengan label: {ok}/{tot} baris = {100 * ok / tot:.2f}%")
sys.exit(0 if ok / tot > 0.995 else 1)
EOF
verdict $? "label bisa dihitung dari satu baris dengan aturan tetap, jadi skor validasi model yang tinggi tidak membuktikan kemampuan memprediksi."
