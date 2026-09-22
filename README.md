# QUIC27 — AI-Driven Multipath QUIC Handover Simulator

Riset network simulator untuk uji **multipath QUIC (MP-QUIC)** dengan skenario handover WiFi↔4G
pada use case **agrikultur** (sensor traktor bergerak). Basis framework adalah QUIC Network
Simulator (ns-3 + Docker), dikembangkan dengan **LSTM predictor** yang memprediksi handover dari
RSSI/jarak, lalu dipakai scheduler MP-QUIC untuk memindah trafik ke jalur 4G secara proaktif,
dibanding reactive (baseline).

> ⚠️ Wajib dijalankan di Ubuntu Linux murni (misalnya VM VirtualBox) dengan Docker Engine native,
> bukan Docker Desktop/WSL2: ns-3 `EmuFdNetDevice` butuh raw socket langsung ke interface Linux.

## Arsitektur Jaringan

```
client (agri_sensor)                                  server (agri_gateway)
 193.167.0.100 ─ leftnet0 ─ sim   (WiFi, 50Mbps/2ms)  ─ rightnet0 ─ 193.167.100.100
 193.167.4.100 ─ leftnet1 ─ sim-1 (4G,  10Mbps/50ms)  ─ rightnet1 ─ 193.167.6.100
```

- `sim` / `sim-1` = ns-3 `EmuFdNetDevice`, meneruskan paket lewat raw socket dan menerapkan
  delay/bandwidth/loss.
- Runner utama `test-agriculture-dualpath.sh` memakai `sim` + `sim-1`. Alternatif: scenario
  `agriculture-handover` (satu ns-3 menangani WiFi+4G sekaligus).

## Komponen

| Komponen | Peran |
|---|---|
| `sim/`, `sim-1/` | ns-3 network simulator, scenario di `scenarios/` |
| `picoquic-app/` | Endpoint MP-QUIC (C): `agri_sensor.c` (client, mobilitas + RSSI + LSTM tiap 3 s) & `agri_gateway.c` (server) |
| `picoquic-app/picoquic-patch/` | Scheduler LSTM-weighted: override `paths.c`/`picoquic.h`/`picoquic_internal.h` picoquic commit `c6ae40c` |
| `picoquic-lstm/` | LSTM predictor C via ONNX Runtime (10 fitur dari RSSI/jarak, threshold 0.75) + `train.py` |
| `model/` | `model.onnx` sementara, di-mount ke container client |
| `vm4-csv1..5/` | Dataset training LSTM (5 run) |
| `run-comparison.sh`, `analyze_runs.py` | Eksperimen SEED × `STEER_MODE` dan agregasi hasil |
| `web-panel/` | GUI FastAPI + uvicorn untuk mengatur topology sim node per jalur, menjalankan simulasi, dan melihat log |
| `predictor/` | Referensi Python derivasi fitur (server HTTP lamanya tidak dipakai) |
| `docs/` | Ringkasan riset paper |

## Menjalankan

```bash
docker compose build                             # sekali; ns-3 butuh ±1–1,5 jam per image
SKIP_BUILD=true ./test-agriculture-dualpath.sh   # satu run dual-path
./run-comparison.sh                              # SEED × STEER_MODE → results/summary.csv
```

Detail perintah, env var, dan catatan teknis ada di `CLAUDE.md`.

## Alur Kerja (Proactive Handover)

1. `agri_sensor` tiap 3 detik menghitung posisi/RSSI dari model mobilitas, lalu `lstm_predictor`
   (ONNX) menghasilkan probabilitas handover.
2. Kalau `imminent=1` (prob > 0.75, RSSI mendekati −85 dBm), trafik dipindah ke 4G **sebelum**
   WiFi drop.
3. Pembanding: `STEER_MODE=reactive` / `threshold` / `off`.
4. Metrik: latensi handover, paket hilang, pemulihan throughput, lead-time.

## Status

- `model/model.onnx` adalah model **sementara** (dilatih dari `vm4-csv` dengan
  `picoquic-lstm/train.py`), bukan model asli.
- Desain eksperimen (biaya aktivasi 4G, idle timeout, metrik `lost`, jendela outage) masih perlu
  diputuskan; hasil perbandingan mode dengan setting default belum valid.
- Web panel belum sinkron dengan compose.
- Isi repo asli dari dosen tersimpan di tag git `dosen-snapshot`.

Riwayat perbaikan, efeknya, temuan yang menunggu keputusan, dan cara memverifikasinya:
[`docs/perbaikan-dan-temuan.md`](docs/perbaikan-dan-temuan.md).
