#!/bin/bash
# 05 — Do reactive, threshold and predictive all switch to 4G on the same deep fade (a short
# RSSI dip, not the real WiFi edge)? If so, the modes cannot produce different results.
source "$(dirname "$0")/lib.sh"
header "05 · Deep fade memicu semua mode di tick yang sama?"
for m in reactive threshold predictive; do run_case "$m-warmup4" STEER_MODE=$m CELL_WARMUP=4; done

printf "\n%-12s %5s %7s %6s %12s %9s\n" "mode" "seq" "jarak" "RSSI" "RSSI normal" "selisih"
seqs=""; deep=1
for m in reactive threshold predictive; do
    line=$(clean "$OUT/$m-warmup4/client.log" | awk '/DATA seq=/{l=$0} /trigger -> ON-DEMAND probe 4G/{print l; exit}')
    seq=$(echo "$line" | sed -nE 's/.*seq=([0-9]+).*/\1/p')
    dist=$(echo "$line" | sed -nE 's/.*dist=([0-9]+).*/\1/p')
    rssi=$(echo "$line" | sed -nE 's/.*rssi=(-?[0-9]+).*/\1/p')
    if [ -z "$seq" ]; then printf "%-12s %s\n" "$m" "(tidak pernah pindah ke 4G)"; deep=0; continue; fi
    base=$(awk -v d="$dist" 'BEGIN{printf "%d", -30 - d/5}')
    printf "%-12s %5s %6sm %6s %12s %6s dB\n" "$m" "$seq" "$dist" "$rssi" "$base" "$((base - rssi))"
    seqs="$seqs $seq"; [ $((base - rssi)) -ge 10 ] || deep=0
done
p=$(clean "$OUT/predictive-warmup4/client.log" | grep -m1 'PREDICT imminent' | sed -E 's/^\[sensor\] //')
note "\nRSSI normal = -30 - jarak/5 (rumus dasar agri_sensor tanpa fading)."
note "Prediksi pertama model: ${p:-(tidak ada)}"

uniq=$(echo $seqs | tr ' ' '\n' | sort -u | wc -l)
[ -n "$seqs" ] && [ "$uniq" -eq 1 ] && [ "$deep" -eq 1 ]
verdict $? "ketiga mode pindah ke 4G di seq:${seqs:- -}, pada RSSI jauh di bawah normal (deep fade)."
