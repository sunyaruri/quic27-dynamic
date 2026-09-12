# Project Overview — AI-Driven Multipath QUIC Handover Simulator

## Ringkasan

Riset network simulator untuk uji **multipath QUIC (MP-QUIC)** dengan skenario handover
WiFi↔4G pada use case **agrikultur** (sensor traktor bergerak). Basis framework adalah
QUIC Network Simulator (ns-3 + Docker), dikembangkan dengan **LSTM predictor** yang memprediksi
handover 3–12 detik sebelum terjadi (dari RSSI/jarak), lalu dipakai scheduler MP-QUIC untuk
memindah bobot ke jalur 4G secara proaktif — dibanding reactive (baseline minRTT).

Audit lengkap per file (inti vs bloat, referensi rusak, rencana perampingan) ada di Obsidian vault,
folder `QUIC27/`.

## Arsitektur Jaringan

```
client (agri_sensor)                                  server (agri_gateway)
 193.167.0.100 ─ leftnet0 ─ sim   (WiFi, 50Mbps/2ms)  ─ rightnet0 ─ 193.167.100.100
 193.167.4.100 ─ leftnet1 ─ sim-1 (4G,  10Mbps/50ms)  ─ rightnet1 ─ 193.167.6.100
 193.167.8.100 ─ leftnet2 ─ sim2  (router polos tanpa ns-3, untuk client0 Go — rusak)
```

- `sim` / `sim-1` = ns-3 `EmuFdNetDevice`, forward paket lewat raw socket, terapkan delay/bandwidth/loss.
- Runner utama `test-agriculture-dualpath.sh` memakai `sim` + `sim-1`. Alternatif: scenario
  `agriculture-handover` (satu ns-3 menangani WiFi+4G sekaligus).
- `client`/`server` di docker-compose build dari `picoquic-app/Dockerfile`; endpoint Go
  (`my-quic-*`, `client0`) adalah versi lama.

## Komponen Utama

| Komponen | Peran |
|---|---|
| `sim/`, `sim-1/` | ns-3 network simulator, scenario di `scenarios/` |
| `picoquic-app/` | Endpoint MP-QUIC (C) — `agri_sensor.c` (client, mobilitas+RSSI+LSTM tiap 3 s) & `agri_gateway.c` (server) |
| `picoquic-app/picoquic-patch/` | Scheduler LSTM-weighted: override `paths.c`/`picoquic.h`/`picoquic_internal.h` picoquic commit `c6ae40c` |
| `picoquic-lstm/` | LSTM predictor C via ONNX Runtime — 10 fitur dari RSSI/jarak, threshold 0.75 |
| `web-panel/` | GUI FastAPI + uvicorn (`app.py`) untuk jalankan simulasi, log, data training — belum sinkron dengan compose |
| `run-comparison.sh`, `analyze_runs.py` | Eksperimen SEED × `STEER_MODE` dan agregasi hasil |
| `vm4-csv*/` | Dataset training LSTM (5 run) |
| `predictor/`, `my-quic-*`, `client0/`, `sim2/` | Legacy — digantikan komponen di atas |
| `docs/` | Riset 93 paper + rencana; mayoritas tidak sesuai implementasi aktual |

## Alur Kerja (Proactive Handover)

1. `agri_sensor` tiap 3 detik: hitung posisi/RSSI dari model mobilitas → `lstm_predictor`
   (ONNX) → probabilitas handover.
2. Kalau `imminent=1` (prob ≥ 0.75, RSSI mendekati −85 dBm), bobot scheduler dipindah ke 4G
   **sebelum** WiFi drop.
3. Pembanding: `STEER_MODE=reactive`/`threshold`/`off`.
4. Metrik: latensi handover, paket hilang, pemulihan throughput, lead-time.

## Environment Variables Kunci

| Var | Default | Fungsi |
|---|---|---|
| `SCENARIO0` / `SCENARIO1` | — | scenario ns-3 untuk `sim` / `sim-1` |
| `MODEL` | `/model/model.onnx` | path model LSTM di container client |
| `ENABLE_4G` | false | aktifkan jalur 4G |
| `STEER_MODE` | predictive | `predictive` / `threshold` / `reactive` / `off` |
| `SIM_TIME` | 300 | durasi simulasi (detik) |
| `SEED`, `MAX_SPEED`, `BULK` | - | parameter mobility/traffic |

## Blocker Saat Ini

- `model/model.onnx` **tidak ada** di repo (compose me-mount `./model`), script training juga
  tidak ada → mode `predictive` jalan tanpa model.
- Scenario `wifi-outage` hanya ada di `sim/`, sedangkan `run-comparison.sh` menjalankannya di
  `sim-1` → perlu diverifikasi di VM.
- `client0` + `sim2` rusak; web panel masih default ke endpoint Go.
- Environment wajib Ubuntu Linux murni (VirtualBox), bukan Docker Desktop/WSL2.
