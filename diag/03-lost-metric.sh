#!/bin/bash
# 03 — Is analyze_runs.py's "lost" blind to a dead connection? It derives the expected count from
# the seqs the gateway received, so every record after the last received one silently vanishes.
source "$(dirname "$0")/lib.sh"
header "03 · Metrik lost tidak melihat koneksi yang mati?"
run_case off-outage STEER_MODE=off
d="$OUT/off-outage"
tmp="$OUT/_analyze"; rm -rf "$tmp"; mkdir -p "$tmp/seed42_off"
cp "$d/server.log" "$d/client.log" "$tmp/seed42_off/"
row=$("$PY" analyze_runs.py "$tmp" | awk '$1=="42" && $2=="off"{print; exit}')
ar_lost=$(echo "$row" | awk '{print $4}')
sent=$(sent_count "$d"); recv=$(recv_count "$d"); real=$((sent - recv))

echo
echo "analyze_runs.py (seed mode recv lost stall_s ...): $row"
echo "Record dikirim klien    : $sent"
echo "Record diterima gateway : $recv"
echo "Hilang sebenarnya       : $real"
echo "lost menurut analyze    : ${ar_lost:-?}"

[ -n "$ar_lost" ] && [ "$ar_lost" -lt "$real" ]
verdict $? "analyze_runs.py menulis lost=${ar_lost:-?}, padahal $real dari $sent record tidak pernah sampai."
