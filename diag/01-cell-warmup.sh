#!/bin/bash
# 01 — Does CELL_WARMUP=4 (drop every 4G packet for 4 s after the probe) make picoquic abandon
# the 4G path? A/B: same seed, mode and outage; only CELL_WARMUP differs.
source "$(dirname "$0")/lib.sh"
header "01 · CELL_WARMUP=4 membuat jalur 4G ditinggalkan?"
run_case reactive-warmup4  STEER_MODE=reactive CELL_WARMUP=4
run_case reactive-nowarmup STEER_MODE=reactive CELL_WARMUP=

printf "\n%-18s %8s %9s %10s %11s  %s\n" "kasus" "dikirim" "diterima" "4G maks B" "4G akhir B" "gateway"
for c in reactive-warmup4 reactive-nowarmup; do
    d="$OUT/$c"; b=$(g4_bytes "$d")
    printf "%-18s %8s %9s %10s %11s  %s\n" "$c" "$(sent_count "$d")" "$(recv_count "$d")" \
        "$(echo "$b" | sort -n | tail -1)" "$(echo "$b" | tail -1)" "$(closed_line "$d")"
done
note "\n4G maks = byte terbanyak yang pernah terkirim lewat jalur 4G; 4G akhir = nilainya di akhir run."
note "Kalau 4G akhir kembali 0, picoquic sudah membuang jalur 4G itu."

w=$(recv_count "$OUT/reactive-warmup4"); n=$(recv_count "$OUT/reactive-nowarmup")
last=$(g4_bytes "$OUT/reactive-warmup4" | tail -1)
[ "$w" -lt "$n" ] && [ "${last:-0}" -eq 0 ]
verdict $? "dengan warmup gateway menerima $w record dan jalur 4G berakhir di ${last:-0} B; tanpa warmup $n record."
