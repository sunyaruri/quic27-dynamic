# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Narrative overview: `PROJECT_OVERVIEW.md`. Full audit (what is core vs bloat, per file): Obsidian vault
folder `QUIC27/` (`00 - QUIC27 MOC`, `02`–`05` audit notes).

## Project Overview

Riset **AI-driven Multipath QUIC (MP-QUIC) handover** untuk tugas kuliah — simulasi WiFi↔4G untuk
sensor agrikultur bergerak (traktor) di network simulator ns-3 + Docker. Inti riset: **LSTM
predictor** (ONNX, native C) memprediksi handover 3–12 detik sebelum RSSI drop, lalu scheduler
MP-QUIC memindah bobot ke jalur 4G **proaktif** (dibanding baseline reactive/minRTT).

Basis framework: QUIC Network Simulator (Interop Runner) — traffic client↔server dipaksa lewat
container ns-3 yang menerapkan delay/bandwidth/loss.

### ⚠️ Environment wajib: Ubuntu Linux murni (VirtualBox), bukan Docker Desktop/WSL2

ns-3 `EmuFdNetDevice` butuh **raw socket promiscuous mode** langsung ke interface Linux
(`CAP_NET_RAW`/`CAP_NET_ADMIN`). Docker Desktop (Windows/Mac) dan WSL2 menjalankan Docker di balik
lapisan VM/translasi yang tidak meneruskan raw socket L2 ke container. Jalankan di Ubuntu native
atau VM VirtualBox dengan Docker Engine native.

### Architecture

```
client (agri_sensor, picoquic)                          server (agri_gateway, picoquic)
193.167.0.100 ── leftnet0 ── sim   (WiFi, ns-3) ── rightnet0 ── 193.167.100.100
193.167.4.100 ── leftnet1 ── sim-1 (4G,  ns-3) ── rightnet1 ── 193.167.6.100
193.167.8.100 ── leftnet2 ── sim2 (router polos, TANPA ns-3) ── rightnet2 ── 193.167.12.100 (client)
                (client0, Go)
```

- 6 network Docker, `enable_ip_masquerade: false` (tanpa NAT), dual-stack IPv4/IPv6.
- Client pakai source-based routing: table 100 (WiFi, src 193.167.0.100), table 101 (4G, src
  193.167.4.100), dipilih `ip rule`.
- `sim` dan `sim-1` identik kecuali 2 file helper (IP/subnet p2p `193.167.50` vs `193.167.5`,
  port `57832` vs `57833`). `sim2` build `Dockerfile.simple` = Ubuntu + `ip_forward` saja.

## Commands

Jalankan di host Ubuntu Linux (lihat catatan environment).

```bash
# Build image (ns-3, picotls, picoquic+patch, ONNX Runtime semua dibuild di dalam Dockerfile)
docker compose build

# Runner utama: sim + sim-1 → picoquic server/client, metrik continuity & path split
./test-agriculture-dualpath.sh

# Eksperimen perbandingan: loop SEED × STEER_MODE (predictive/threshold/reactive/off) → results/
./run-comparison.sh
python3 analyze_runs.py          # agregasi results/seed*_mode/ → summary.csv + mean±std

# Live view PING/PONG client↔server
./pingpong.sh

# Scenario single-sim dual-link (alternatif)
SCENARIO0="agriculture-handover --bandwidth=50Mbps --delay=2ms --cellular-bw=10Mbps \
  --cellular-delay=50ms --signal-based=true --rssi-threshold=-85 --speed=5 --sim-time=120" \
docker compose up sim server client

# Clean up
docker compose down && docker network prune -f

# Debug
docker logs -f client            # cari: PREDICT imminent, STEER ->, THROUGHPUT, rt=
docker exec client ip rule list
docker exec client ip route show table 100
```

⚠️ Script legacy — masih mengacu ke endpoint Go (`my-quic-*`), jangan dipakai sebagai referensi:
`build.sh`, `build-local.sh` (build Go, BUKAN picoquic), `run.sh` (juga `service docker restart`
tiap run), `collect-lstm-data.sh` (rusak: folder `agri-sensor/` tidak ada), `test-agriculture.sh`,
`test-agriculture-{interactive,fast,single-sim}.sh`, `test-loop.sh`. ❌ Jangan jalankan
`test-routing-fix.sh` — ia menimpa `sim/scenarios/simple-p2p/simple-p2p.cc`.

## Key Components

### Simulator (`sim/`, `sim-1/`)
- ns-3 3.46.1, `EmuFdNetDevice`; scenario C++ di `scenarios/` dicompile saat `docker build`.
- `run.sh`: promiscuous mode + iptables DROP (paksa traffic lewat ns-3), lalu jalankan scenario.
- Butuh `NET_ADMIN` + `NET_RAW`. PCAP ke `/logs/`.
- `wifi-outage` ada di `sim/` dan `sim-1/` (salinan identik; rute WiFi/4G dipilih dari IP kiri).
  Kalau ubah scenario, sinkronkan kedua folder.
- Helper ns-3 dan `run.sh` meng-hard-code `eth0` = kiri, `eth1` = kanan. Docker tidak menjamin urutan
  interface, jadi compose mem-pin `interface_name` (butuh Compose ≥ 2.36). Jangan dihapus.
- Dockerfile `COPY scenarios` sebelum `./ns3 build`: mengubah file apa pun di `scenarios/`
  (termasuk CRLF→LF) = compile ns-3 penuh, ±1–1,5 jam per image di VM. Image di VM sudah jadi,
  jadi jalankan runner dengan `SKIP_BUILD=true` (`run-comparison.sh` sudah otomatis).

### Endpoint — `picoquic-app/` (dipakai compose `client` & `server`, image `picoquic-agri:local`)
- `agri_sensor.c` (client): model mobilitas + RSSI, LSTM tiap 3 s, probe jalur 4G via
  `picoquic_probe_new_path`, push record JSON.
- `agri_gateway.c` (server): sink data, multipath enabled, tanpa ML.
- **Scheduler LSTM sebenarnya ada di `picoquic-patch/`**: override file utuh `paths.c`,
  `picoquic.h`, `picoquic_internal.h` dari picoquic commit `c6ae40c` (API
  `picoquic_enable_lstm_scheduler()`, `picoquic_set_path_lstm_weight()`, weighted-fair by vtime).
  Kalau ganti versi picoquic, patch ini harus di-port ulang.
- ⚠️ `picoquic-app/build_local.sh` clone picoquic HEAD tanpa pin/patch → link gagal. Build hanya
  lewat `picoquic-app/Dockerfile` (build context = root repo, karena ikut `COPY picoquic-lstm`).

### LSTM predictor — `picoquic-lstm/`
- `lstm_predictor.c/.h`: 10 fitur dari RSSI/jarak mentah + rolling window 10 langkah + inferensi
  ONNX Runtime C API (input `window`, output `probability`, threshold 0.75). Standardisasi fitur
  sudah di dalam `model.onnx`.
- `test_predictor.c`: cek paritas dengan referensi Python.
- `scheduler_hook.c`: desain lama, **tidak dicompile** di mana pun (digantikan `picoquic-patch/`).

### Model LSTM sementara (bukan model asli dosen)
Compose me-mount `./model:/model:ro` untuk `MODEL=/model/model.onnx`. Model asli dan `train.py`
dosen tidak ada, jadi `picoquic-lstm/train.py` melatih pengganti: LSTM hidden 32 dari
`vm4-csv1..4`, validasi di `vm4-csv5`, ekspor ONNX (opset 17) dan cek hasil ORT = torch.
- `time_since_last_handover` dilatih konstan 999 karena `agri_sensor.c` selalu mengirim
  `handover_now=0`. Latih ulang kalau client mulai melaporkan handover.
- Label `handover_imminent` deterministik dari baris sekarang (RSSI, trend, arah), jadi skor
  validasi yang tinggi tidak membuktikan kemampuan prediksi. Pakai untuk menjalankan pipeline,
  bukan untuk klaim paper.

### Web panel — `web-panel/`
- **FastAPI + uvicorn** (`app.py`) + Docker SDK + `docker compose -p quic27` via subprocess; UI di
  `static/` (`app.js`). Port dari `.env` (`WEB_PANEL_PORT`).
- Jangan panggil Docker SDK (sync) langsung di `async def`: itu memblokir event loop dan
  membekukan seluruh panel. Endpoint yang berat di Docker/file ditulis sebagai `def` (FastAPI
  threadpool). Log live di-push via `/api/ws/logs/*` (thread pembaca + `asyncio.Queue`); polling
  2 s di frontend hanya cadangan. Ukur ulang dengan `web-panel/bench_latency.py`.
- Belum sinkron dengan compose: default masih `my-quic-client/server`, `/api/start` masih
  `compose up` semua service, env `STEER_MODE/ENABLE_4G/SEED` tidak diteruskan, `/api/lstm/*`
  baca path/kolom yang salah.
- Keamanan: `.env` ikut di repo (identik `.env.example`), `/api/debug` tanpa auth dan
  mengembalikan header Authorization, CORS `*` + credentials.
- Akan dikerjakan lebih lanjut — cek ulang kode sebelum mengasumsikan fitur.

### Analisis & data
- `analyze_runs.py`: aktif, parsing log picoquic dari `results/`.
- `analysis/analyze_training_data.py`: rusak untuk data di repo (parsing timestamp & nama kolom).
- `vm4-csv1..5/`: 5 run training (13 kolom); `lstm_enhanced.csv` = `lstm_training_ready.csv`
  (byte-identik). `csv/`: data endpoint Go lama.

### Legacy / yatim (bukan jalur aktif)
- `my-quic-client/`, `my-quic-server/`, `client0/`: Go (quic-go). Dockerfile hanya `COPY` binary
  ELF yang ter-commit (~34 MB total), tidak compile. `client0` di compose rusak (target
  `client:4343` tidak ada listener; menunggu `sim2:57834` yang tidak ada).
- `predictor/`: server Python (:8088), sudah digantikan `picoquic-lstm`.
- `endpoint/`, `interop/`: template/stub upstream, tidak dipakai.
- `docs/`: ~25 ribu baris riset/rencana paper; mayoritas tidak sesuai implementasi aktual.

## Available Scenarios

| Scenario | Parameters | Keterangan |
|---|---|---|
| `agriculture-handover` | `--bandwidth`, `--delay`, `--cellular-bw`, `--cellular-delay`, `--signal-based`, `--rssi-threshold`, `--speed`, `--sim-time`, `--path-loss` | Utama: WiFi+4G di satu ns-3, handover RSSI/time-based, ekspor data LSTM |
| `wifi-outage` | lihat source | Di `sim/` dan `sim-1/`; dipakai `test-agriculture-dualpath.sh` |
| `simple-p2p` | `--delay`, `--bandwidth`, `--queue` | Point-to-point (sudah ada fix static route) |
| `drop-rate`, `corrupt-rate`, `blackhole` | `--rate` | Drop/korupsi paket |
| `tcp-cross-traffic`, `udp-cross-traffic` | `--delay`, `--bandwidth`, `--queue` | Background traffic |

## Environment Variables (docker-compose)

| Variable | Default | Keterangan |
|---|---|---|
| `SCENARIO0` / `SCENARIO1` | — | Scenario untuk `sim` / `sim-1` |
| `MODEL` | `/model/model.onnx` | Path model LSTM (mount `./model`) |
| `ENABLE_4G` | `false` | Aktifkan jalur 4G di client |
| `STEER_MODE` | `predictive` | `predictive` / `threshold` / `reactive` / `off` |
| `SIM_TIME` | `300` | Durasi (detik) |
| `SEED`, `MAX_SPEED`, `BULK` | — | Mobility/traffic |
| `SERVER_WIFI_IP`, `SERVER_4G_IP`, `LOCAL_4G_IP` | set di compose | Alamat jalur multipath |
| `ROLE` | — | `client` / `server` di container |

## Adding a New Endpoint

1. Folder berisi `Dockerfile` + `run_endpoint.sh` (+ `setup.sh` untuk routing multi-ISP).
2. `run_endpoint.sh`: jalankan `/setup.sh`, cek `ROLE`, client tunggu simulator
   (`sim:57832`, `sim-1:57833`), lalu jalankan binary.
3. Multipath: handshake di jalur WiFi, lalu probe jalur kedua (`picoquic_probe_new_path`).
