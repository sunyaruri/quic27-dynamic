#!/bin/bash
# 02 — Does a 37 s WiFi outage outlive picoquic's 30 s idle timeout and kill the connection for
# good (no reconnect)? Mode off = WiFi only, so nothing can take over during the outage.
source "$(dirname "$0")/lib.sh"
header "02 · Idle timeout 30 s < outage 37 s: koneksi mati permanen?"
run_case off-outage STEER_MODE=off
d="$OUT/off-outage"
sent=$(sent_count "$d"); rmax=$(recv_max "$d"); cl=$(closed_line "$d")
after=$(recv_seqs "$d" | awk '$1>45' | wc -l)

echo
echo "Outage WiFi (WIFI_OUTAGES=98:135)    : 37 s, kira-kira seq 33–45"
echo "Idle timeout picoquic (bawaan)       : 30 s (aplikasi tidak mengubahnya)"
echo "Record dikirim klien                 : $sent"
echo "Record terakhir diterima gateway     : seq $rmax"
echo "Record diterima setelah WiFi pulih   : $after"
echo "Gateway                              : ${cl:-(tidak ada 'connection closed')}"

[ -n "$cl" ] && [ "$after" -eq 0 ]
verdict $? "koneksi ditutup saat outage dan tidak tersambung lagi, padahal klien terus mengirim sampai seq $((sent - 1))."
