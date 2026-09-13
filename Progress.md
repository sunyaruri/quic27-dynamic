# Progres Proyek QUIC27

Log progres pengerjaan tugas analisis jaringan (simulator MP-QUIC handover WiFi↔4G).
Entri terbaru di atas. Detail tiap topik ada di Obsidian vault folder `QUIC27/`.

## Status saat ini

| Area | Status |
|---|---|
| VM Ubuntu 24.04 (VirtualBox, `192.168.1.10`) | ✅ 2 core, ~3.9 GB RAM, disk 23 GB, Docker 29.8 + Compose v5.5 |
| Repo di VM | ✅ `/root/quic27-dynamic` = git clone dari GitHub (deploy key read-only); tarball lama di `/root/quic27-dynamic.tarball-bak` |
| Repo GitHub | ✅ Private `Devancchi/quic27-dynamic`; `main` = snapshot dosen + semua fix |
| Web panel | ✅ Fix latency sudah masuk `main`, jalan di `:8989` |
| Build image simulator (ns-3, picoquic) | ✅ Semua selesai 12:44 · picoquic (4 menit, 204 MB) · `sim` (90 menit, 466 MB) · `sim-1` (77 menit, 466 MB) · `sim2` (1 menit, 132 MB) · `client0` (2 menit, 293 MB) |
| Engine WiFi + 4G (dual-path) | ✅ Terbukti jalan di VM: kedua path multipath membawa data (smoke test 12/09) |
| Pipeline eksperimen (`run-comparison` → `analyze_runs`) | ✅ Jalan end-to-end (validasi 3 mode tanpa model, 12/09) |
| Eksperimen predictive vs reactive | ⛔ Model sementara sudah jalan di testbed (13/09), tapi hasilnya belum bermakna: `CELL_WARMUP` membuat path 4G gagal; deep fade memicu semua mode di tick yang sama; metrik `lost` tidak melihat koneksi mati; outage tidak selaras dengan lintasan |

### Blocker
- [x] `model/model.onnx` + script training tidak ada → model sementara dilatih sendiri (`picoquic-lstm/train.py`, log 13/09). Model asli dosen tetap perlu ditanyakan.
- [x] Scenario `wifi-outage` tidak ada di `sim-1` → sudah disalin (lihat log 12/09 engine).
- [ ] `client0` + `sim2` rusak (lihat `CLAUDE.md`).

### Berikutnya
- [x] `docker compose build` di VM (`sim`, `sim-1`, picoquic selesai)
- [ ] Invite teman web sebagai collaborator di repo GitHub
- [ ] **Keputusan dengan dosen** (lihat Obsidian `15`, bagian 11):
  - cara memodelkan biaya aktivasi 4G (`CELL_WARMUP`)
  - idle timeout vs reconnect
  - metrik `lost` dihitung dari record yang dikirim
  - jendela outage per seed
- [x] Model LSTM sementara dari `vm4-csv` (13/09). Ganti kalau model dosen datang.
- [ ] Ulangi uji A/B `CELL_WARMUP` dengan beberapa seed (sekarang baru n=1)
- [ ] Coba tombol Start web panel dengan simulasi sungguhan
- [ ] Selaraskan web panel dengan `docker-compose.yml` (default endpoint Go → picoquic, teruskan `STEER_MODE`/`ENABLE_4G`/`SEED`)
- [ ] Tutup celah keamanan web panel (`.env` di repo, `/api/debug` tanpa auth, CORS `*`)
- [ ] Rampingkan repo setelah disetujui dosen (pindah ke `_archive/`, jangan hapus)

---

## 13/09/2026

### Pembagian tim & akses VM
- Tim 3 orang dibagi per lapisan:
  - teman yang bisa web → **web panel**
  - kamu → **engine & eksperimen**, sekaligus penghubung ke dosen
  - teman ketiga → **model LSTM, data, laporan**
- Akses VM untuk teman web:
  - Akun Linux `webdev` (bukan root, anggota grup `docker`, tanpa sudo), login SSH pakai password sesuai permintaan. Password diserahkan langsung, tidak dicatat di sini.
  - Tailscale dipasang di VM (hostname `quic27-vm`) supaya teman bisa akses dari luar jaringan rumah, lewat fitur share machine.
  - Teman menjalankan panelnya di port 8990; port 8989 dipakai panel utama.
  - ✅ Tailscale login selesai dan VM sudah di-share ke teman. IP Tailscale VM `100.107.45.32` (MagicDNS `quic27-vm.tail54c16d.ts.net`).
- ✅ Repo di-push ke GitHub **private** `Devancchi/quic27-dynamic` supaya teman bisa `git clone`.
  - `main` di-fast-forward ke `fix/web-panel-latency`, jadi `main` = snapshot dosen + fix web panel + pin `interface_name` + `wifi-outage` di `sim-1`.
  - Clone di Linux otomatis LF (`.gitattributes`), jadi bug CRLF 12/09 tidak terulang.
- ✅ Repo di VM diganti jadi **git clone** (`/root/quic27-dynamic`).
  - Akses GitHub dari VM pakai **deploy key read-only** khusus repo ini (`/root/.ssh/quic27_deploy`), bukan token akun. Fingerprint host GitHub dicocokkan dulu dengan `gh api meta`.
  - Sebelum ditukar, isi tarball lama dibandingkan dengan clone (CRLF diabaikan). Tidak ada perubahan khusus-VM yang hilang. Yang dipindah ke clone: `web-panel/.env`, `web-panel/.venv`, `logs/`, `results/`.
  - Tarball lama disimpan di `/root/quic27-dynamic.tarball-bak` (belum dihapus). Web panel di-restart dari clone baru dan `/api/health` menjawab 200.
  - ⚠️ File scenario di clone sekarang LF, sedangkan image dibuild dari versi CRLF. Jadi `docker compose build sim sim-1` akan compile ns-3 penuh. Jalankan runner dengan `SKIP_BUILD=true`.
  - Sinkron ke depan cukup `git -C /root/quic27-dynamic pull`.
- ✅ **Model LSTM sementara**: `picoquic-lstm/train.py` → `model/model.onnx` (25 KB). Detail di Obsidian `12` §13.
  - Latih `vm4-csv1..4`, validasi `vm4-csv5`: precision 0,993, recall 0,990 (threshold 0,75). Skornya tinggi karena label deterministik, jadi bukan bukti kemampuan prediksi.
  - `time_since_last_handover` dilatih konstan 999, sama dengan kondisi runtime (`handover_now=0`).
  - Cek: output ONNX Runtime = PyTorch. Replay skenario `test_predictor` sesuai kriteria: imminent di -76/-80/-84, tidak di -88/-92, dan tidak pernah saat traktor mendekat.
- ⚠️ **Uji testbed mode `predictive` dengan model sementara.** Setting default `run-comparison.sh`: seed 42, outage `98:135`, `CELL_WARMUP=4`, 180 s.
  - Model termuat (`Model: ./model/model.onnx`). `PREDICT imminent` muncul 2 kali: `dist=184 rssi=-92 p=0.87`, lalu `dist=255 rssi=-84 p=0.95`.
  - Pemicu pertama adalah **deep fade** di tick 28 (RSSI -92 di 184 m), tick yang sama yang memicu `reactive`/`threshold`. Data latih tidak punya deep fade dan labelnya selalu 0 di bawah -85. Jadi p=0,87 di sini adalah perilaku di luar distribusi data latih (train/serve skew, Obsidian `12` §12.2), bukan prediksi yang benar.
  - Setelah itu kejadiannya sama persis dengan `reactive`: probe 4G → `STEER -> 4G` → `4g(1)` sempat 3756 B lalu kembali 0 (efek warmup) → koneksi mati di awal outage, gateway mencatat `connection closed (records=32)`.
  - Tabel `analyze_runs.py` (seed 42): `predictive` recv 32, lost 0, stall 7,2 s, switch 1, `lead_s` 0. Hampir identik dengan `reactive` (7,3 s) dan `threshold` (7,0 s).
  - Kesimpulan: dengan setting default, perbandingan predictive vs reactive **belum bermakna**. Penyebabnya bukan model, melainkan masalah desain eksperimen yang sudah tercatat: warmup 4G yang mematikan path, deep fade yang memicu semua mode di tick yang sama, dan metrik `lost` yang tidak melihat koneksi mati.
- 🐛 **Clone di VM tidak bisa menjalankan script**: `nohup: failed to run command './run-comparison.sh': Permission denied`.
  - Penyebab: repo di-`git init` di Windows (`core.filemode=false`), jadi ke-273 file masuk sebagai `100644`. Tarball lama masih punya bit +x, clone tidak.
  - Fix: bit +x di git index untuk 42 file ber-shebang. Image Docker tidak terpengaruh karena Dockerfile sudah `chmod +x` sendiri.
- ⚠️ Karena container simulasi bernama tetap (`sim`, `sim-1`, `server`, `client`), hanya satu orang yang boleh menjalankan simulasi pada satu waktu.

## 12/09/2026

### Engine/core (sedang berjalan)
- Build image di VM dijalankan **berurutan**, bukan paralel, lewat `/root/build-all.sh` dengan log di `/tmp/build-all.log`. Tujuannya supaya dua build ns-3 tidak jalan bersamaan dan menghabiskan RAM 4 GB.
- `server`/`client` (picoquic + picotls + ONNX Runtime): ✅ selesai dalam 4 menit.
- `sim` (ns-3 3.46.1): sedang build.
  - Download source ns-3 dari `nsnam.org` makan **15,4 menit** (±50–150 KB/s untuk 42,6 MB). Jaringan VM sendiri normal: mirror Ubuntu bisa 7 MB/s, jadi yang lambat server ns-3.
  - Untuk `sim-1` download ini tidak terulang, karena `ADD --checksum` di-cache BuildKit.
  - Compile ns-3 cuma pakai **1 job** dari 2 core (terlihat 1 proses `cc1plus`), karena `./ns3 build` menyisakan satu core. Kecepatannya ±16 langkah per menit dari total 1052 langkah, jadi sekitar 60 menit per image. `sim-1` compile ulang dari awal karena helper-nya beda.
  - Dibiarkan apa adanya. Menambah `-j2` di Dockerfile bisa menghemat waktu, tapi bikin `sim` di-rebuild ulang di build berikutnya.
- **Fix `wifi-outage` di `sim-1`**: scenario ini ternyata memang dirancang untuk kedua sim. Di `wifi-outage.cc:244-262`, kalau IP kiri `193.167.0.2` dia pasang rute WiFi, selain itu rute 4G. Tapi scenario-nya cuma ada di `sim/`, jadi `run-comparison.sh` (default `CELL_WARMUP=4`) pasti gagal di `sim-1`. Sudah disalin ke `sim-1/scenarios/wifi-outage`, baik di repo maupun di VM, sebelum build `sim-1` dimulai.
- Model LSTM: data latih ada di `vm4-csv*` (10 fitur yang sama dengan `lstm_predictor.c` + label `handover_imminent`). Latih ulang cukup pakai CPU, tidak perlu GPU/Colab. Menunggu keputusan: latih sementara atau tunggu model dari dosen.
- **Temuan dari verifikasi kode.** Agen mengemulasi RNG dan lintasan; semua masih perlu dibuktikan saat runtime:
  - Jendela outage default `98:135` di `run-comparison.sh` tampaknya **tidak selaras** dengan lintasan seed 42 di kode sekarang. Menurut emulasi, jarak > 330 m terjadi di tick 41–58 (±123–177 s), bukan seq 33–45. Kalau terbukti, outage dan "keluar jangkauan" terjadi di waktu berbeda, sehingga perbandingan mode bias.
  - Deep fade di tick 28 (RSSI ±-92) sudah memicu mode reactive dan threshold **sebelum** outage.
  - Idle timeout picoquic default 30 s, sedangkan outage WiFi 37 s. Di mode `off` koneksi bisa putus total.
  - `RSSI_THRESHOLD` di runner cuma dicetak, tidak pernah sampai ke client. Nilai -85 di-hard-code di `agri_sensor.c`.
  - Label `handover_imminent` adalah fungsi deterministik dari baris sekarang (rssi, trend, direction). Perlu dipertanyakan apa yang benar-benar dipelajari model.
  - Paritas fitur C/Python terhadap `vm4-csv1..5` direplikasi **100%** (32.731 baris).
- **Bug CRLF: container gagal start.** Smoke test pertama gagal dengan `exec ./run.sh: no such file or directory` di `sim` dan `exec /run_endpoint.sh: no such file or directory` di client/server.
  - Penyebab: 261 file teks di working tree lokal masih ber-CRLF, persis seperti diterima dari dosen. Git index sendiri sudah LF karena `.gitattributes eol=lf`, tapi git tidak menulis ulang file yang sudah ada.
  - Tarball ke VM diambil dari working tree, jadi `#!/bin/bash\r` ikut masuk image. Kernel lalu mencari interpreter `bash\r`, yang tidak ada.
  - Pengecekan CRLF tadi pagi (`grep`) salah karena tidak menampilkan hasil. `file` menunjukkan kondisi yang sebenarnya.
  - Fix lokal: file tracked diubah ke LF, isinya sama persis dengan git index.
  - Fix VM: 139 file dikonversi. Input build ns-3/picoquic (`scenarios/`, `CMakeLists.patch`, `wait-for-it-quic/`, `picoquic-patch/`) sengaja tidak disentuh supaya cache compile tetap terpakai.
  - Rebuild `sim` cuma 2,8 detik (layer akhir) dan `picoquic-agri` ±20 detik.
  - `sim-1` yang sedang build masih memakai snapshot ber-CRLF. Setelah selesai perlu rebuild cepat.
- ✅ **Smoke test jalur WiFi berhasil.** Konfigurasi: `sim` + server + client, `simple-p2p` 50 Mbps/2 ms, `--no-deps` tanpa `sim-1`.
  - ns-3 memasang rute WiFi, dan gateway menerima **14 record** (seq 0–13) dalam ±45 s, sesuai tick 3 s.
  - Ping client→server lewat ns-3: 5,7–11,7 ms.
  - Artinya inti engine sudah terbukti jalan di VM: raw socket `EmuFdNetDevice`, iptables DROP, dan koneksi picoquic.
  - Catatan: RTT level aplikasi (`<- RESP ... RTT=`) melonjak 39–1547 ms. Dugaan penyebabnya jitter CPU karena ns-3 realtime berebut core dengan compile `sim-1`. Perlu diulang saat VM tidak sibuk.
- ⚠️ **Uji outage WiFi (`98:135`, seed 42, mode `off`)**:
  - ✅ **Temuan lintasan terbukti di runtime.** Traktor baru melewati 330 m di **seq 41** (337 m). Jendela `98:135` (±seq 33–45) memang tidak selaras dengan kapan traktor keluar jangkauan.
  - ❌ Gateway menerima **0 record** sepanjang run. Pcap sim cuma berisi 40/80 paket dan anchor QUIC tidak pernah muncul.
- 🐛 **Akar masalah: urutan interface Docker acak.**
  - Docker 29 tidak menjamin `eth0`/`eth1` sesuai urutan network. Dari 6 kali start `sim`, 1 kali tertukar (`eth0=193.167.100.2`). Di client juga terlihat `leftnet0` jadi `eth2`.
  - Helper ns-3 meng-hard-code `eth0` = kiri `193.167.0.2` dan `eth1` = kanan (`quic-network-simulator-helper.cc:77-78`), begitu juga `sim/run.sh`. Kalau tertukar, ns-3 memasang IP kiri di kabel kanan, sehingga semua paket terbuang.
  - Kemungkinan besar inilah alasan runner punya retry "dual-path bring-up is racy" (MAX_RUNS=5).
  - Client/server tidak terpengaruh karena `setup.sh` mendeteksi interface lewat IP.
  - ✅ **Fix**: tambah `interface_name: eth0/eth1` di `docker-compose.yml` untuk `sim` dan `sim-1`. Sesuai dokumen resmi Docker, fitur ini butuh Compose ≥ 2.36; VM memakai v5.5.1.
    - Terverifikasi: 8 dari 8 kali start, `eth0=193.167.0.2`.
    - `docker compose config` valid.
    - Formatter prettier ikut mengganti `'false'` menjadi `"false"` di 6 baris `enable_ip_masquerade`. Nilai YAML-nya sama.
    - Helper `sim-1` meng-hard-code hal yang sama: `eth0` = kiri `193.167.4.2`, `eth1` = kanan `193.167.6.2` (`sim-1/.../quic-network-simulator-helper.cc:77-78`). Jadi `interface_name` untuk `sim-1` (`leftnet1`→`eth0`, `rightnet1`→`eth1`) sudah benar.
    - Skrip uji dual-path ada di VM: `/root/dualpath-smoke.sh` (`MODE=multipath`, tanpa outage).
- ✅ **`sim-1` selesai** pukul 12:42 (77 menit).
  - Rebuild cepat untuk `run.sh` LF berhasil tanpa compile ulang ns-3.
  - Di image sudah ada scenario `wifi-outage`.
- ✅ **Smoke test dual-path (multipath) berhasil**:
  - Urutan interface benar di kedua sim: `sim` `eth0=193.167.0.2`, `sim-1` `eth0=193.167.4.2`.
  - Gateway menerima **23 record** dalam ±60 s.
  - Client log `multipath: 4G path added`, dan `path-bytes: wifi(0)=9663  4g(1)=9331  [both active]`. Artinya **jalur 4G lewat `sim-1` benar-benar membawa data**.
  - RTT aplikasi masih melonjak (216–1294 ms) saat VM sibuk build `sim2`; perlu diukur ulang saat VM idle.
- ⏳ **Validasi pipeline eksperimen** (13:18, TANPA model): `MODES="reactive threshold off" SEEDS=42`, default outage `98:135` dan `CELL_WARMUP=4`.
  - `reactive` dan `threshold` **berhasil di percobaan pertama** tanpa retry. Tanda fix `interface_name` bekerja, karena dulu runner butuh retry.
  - Hasil keduanya **identik**. Deep fade di seq 28 (RSSI -92) memicu keduanya pada tick yang sama. ✅ Prediksi verifikator (tick 28) terbukti.
  - ❌ **Metrik `lost` tidak melihat kehilangan di ekor run.**
    - Runner melaporkan `records received/expected 32/32, lost 0`.
    - Faktanya client mengirim sampai **seq 65**, sedangkan gateway hanya menerima seq 0–31 lalu mencatat `connection closed (records=32)`. Jadi **34 record hilang tanpa terhitung**.
    - Penyebab di kode: `analyze_runs.py:66-70` menghitung `exp = seqs[-1] - seqs[0] + 1` hanya dari seq yang **diterima**. Runner memakai logika yang sama (`test-agriculture-dualpath.sh:151-156`).
    - `max_stall` (`analyze_runs.py:82`) juga hanya diukur di antara record yang diterima.
    - Jadi **koneksi yang mati tidak terlihat sama sekali** di metrik kontinuitas. Perbaikan yang masuk akal: `exp` dihitung dari jumlah `DATA seq` yang dikirim client. Tapi ini keputusan metrik riset, jadi didiskusikan dengan dosen dulu.
  - ❌ **Jalur 4G ditinggalkan satu tick setelah dipakai.**
    - Kronologi: probe 4G di seq 28 → `STEER -> 4G`. RESP seq 28 butuh RTT 4478 ms (efek warmup 4 s). `path-bytes 4g(1)` sempat 3756 lalu kembali ke **0** mulai seq 30.
    - Setelah itu byte hanya bertambah di `wifi(0)`, padahal label `[active=4G]`. Saat outage WiFi mulai, tidak ada jalur tersisa, dan koneksi mati.
    - **Hipotesis**: warmup (semua paket 4G dibuang 4 s) membuat validasi path picoquic gagal, sehingga path 4G ditinggalkan. Akan diuji dengan run `CELL_WARMUP=` kosong.
  - ✅ **Pipeline end-to-end terbukti jalan** (13:18–13:31): `run-comparison.sh` → `results/seed42_*` → `analyze_runs.py` → `results/summary.csv` + tabel agregat.
    Hasil (seed 42, tanpa model):

    | mode | recv | lost | max_stall | wifi | 4g | switches |
    |---|---|---|---|---|---|---|
    | off | 32 | 0 | 3,7 s | 32 | 0 | 0 |
    | reactive | 32 | 0 | 7,3 s | 29 | 3 | 1 |
    | threshold | 32 | 0 | 7,0 s | 29 | 3 | 1 |

    - ⚠️ **Tabel ini menyesatkan.** Di **ketiga mode** koneksi mati sekitar seq 32 (awal outage), jadi ±50% data hilang di setiap mode. Tapi `lost` tertulis 0 dan `max_stall` terlihat normal.
    - Selain itu, `reactive`/`threshold` tampak "lebih buruk" (stall 7 s) hanya karena warmup 4G.
    - Kalau dipakai apa adanya di paper, kesimpulannya salah. Sebelum eksperimen sungguhan dijalankan, metrik dan desain outage/idle timeout harus diperbaiki bersama dosen.
- ✅ **Hipotesis terbukti lewat uji A/B (13:31–13:35).** Seed 42, mode `reactive`, dan outage `98:135` sama; yang diubah hanya `CELL_WARMUP` (kosong).
  - Tanpa warmup, path 4G **bertahan**: `4g(1)` naik dari 9836 ke 16072 B, dan `wifi(0)` jadi 0 karena WiFi mati saat outage.
  - Gateway menerima **66/66 record** (seq 0–65), jadi koneksi selamat melewati outage lewat 4G.
  - Dengan `CELL_WARMUP=4`, path 4G ditinggalkan satu tick setelah dipakai, koneksi mati, dan hanya 32 record yang sampai.
  - Kesimpulan: memodelkan "biaya aktivasi 4G" dengan **membuang semua paket 4G selama 4 s** tidak menghasilkan jeda, melainkan path yang gagal permanen. Kemungkinan besar karena validasi path picoquic gagal (event internal picoquic tidak di-log, jadi mekanismenya masih dugaan).
  - Dampaknya, dengan default `run-comparison.sh` perbandingan predictive vs reactive **tidak valid**. Cara memodelkan warmup (misalnya delay tambahan alih-alih drop total) perlu didiskusikan dengan dosen.
  - Catatan: baru n=1 per kondisi. Perlu diulang beberapa kali atau dengan seed lain untuk konfirmasi.
- ✅ **Uji outage WiFi ulang (setelah fix)**: berjalan benar.
  - Anchor dicatat **per arah** (t=31,0 s dan t=35,7 s). `WiFi DOWN` terjadi di rel ±98 s untuk masing-masing arah, sesuai temuan verifikator.
  - Gateway menerima **30 record** (seq 0–29), lalu mencatat `connection closed (records=30, bytes=3274)`.
  - Client terus "mengirim" sampai seq 61 **tanpa pernah tahu koneksinya mati** (tidak ada log close/reconnect) dan tidak menyambung ulang setelah outage selesai di rel 135 s.
  - Artinya di mode `off`, seluruh sisa run hilang, bukan hanya selama outage. Ini akan membesar-besarkan keunggulan mode lain di metrik `lost`. Ini temuan validitas yang harus masuk note 15.
  - **Penyebab terverifikasi di kode:**
    - Aplikasi tidak pernah memanggil `picoquic_set_default_idle_timeout`, jadi berlaku default picoquic **30 s** (`PICOQUIC_MICROSEC_HANDSHAKE_MAX`, `picoquic_internal.h:85`, dijelaskan di `picoquic.h:824-843`). Outage 37 s > 30 s, sehingga koneksi ditutup.
    - Callback close di client (`agri_sensor.c:148-152`) hanya melepas callback, tanpa log dan tanpa reconnect.
    - Mau menaikkan idle timeout atau menambah reconnect adalah **keputusan desain eksperimen**, jadi perlu didiskusikan dengan dosen dulu, jangan diubah sepihak.
  - Keanehan: seq 30–32 terkirim sebelum jendela outage tapi tidak pernah diterima, dan RTT seq 29 = 1751 ms. Dugaan: ns-3 realtime tertinggal karena CPU dipakai compile `sim-1`. Ulangi saat VM tidak sibuk.

### Seri penjelasan proyek di Obsidian (08–15)
- Dibuat lewat dua workflow.
  - **Workflow 1**: 5 agen membaca tiap lapisan proyek (riset, jaringan, protokol, ML, eksperimen), lalu 5 verifikator independen membaca ulang kodenya. Hasilnya 222 klaim: 190 terbukti, 32 dikoreksi.
  - **Workflow 2**: 8 penulis, 8 reviewer, dan 1 kritikus konsistensi. 34 perbaikan konsistensi diterapkan.
- Note yang dihasilkan:
  - `08` Tujuan Riset dan Hasil Akhir
  - `09` Cara Kerja End-to-End
  - `10` Simulasi Jaringan
  - `11` Protokol QUIC/picoquic
  - `12` ML LSTM/ONNX
  - `13` Eksperimen & Metrik
  - `14` Glosarium
  - `15` Isu Validitas & Pertanyaan untuk Dosen, ditambah bagian 11 berisi hasil uji runtime hari ini
- MOC diberi bagian "Memahami Proyek (baca urut)", dan daftar blocker diperbarui.

### Pemahaman & dokumentasi
- Audit seluruh repo: docs, kode, script, data. Hasilnya ada di Obsidian `QUIC27/00–05`.
- Temuan utama:
  - Sekitar 82% ukuran repo (±33 MB) adalah binary Go legacy.
  - Sekitar 80% dokumentasi (±25 ribu baris) tumpang tindih atau tidak sesuai implementasi.
  - Inti yang benar-benar dipakai kurang dari 1 MB.
- `CLAUDE.md` dan `PROJECT_OVERVIEW.md` ditulis ulang supaya sesuai repo aktual.

### Setup VM
- Resource VM dinaikkan: CPU 1→2 core, RAM 2→4 GB, disk 12→25 GB.
- LVM di-extend supaya disk `/` benar-benar 23 GB (`lvextend` + `resize2fs`).
- Install Docker Engine dari repo apt resmi (format `docker.sources`), plus Compose plugin dan `python3-venv`.
- Setup web panel: virtualenv, dependency, dan `.env` (port 8989).
- Langkah lengkapnya ada di Obsidian `06 - Setup VM VirtualBox`.

### Git
- `git init` karena sebelumnya repo belum pakai git. Ditambahkan `.gitignore` dan `.gitattributes` (`eol=lf`, supaya `.sh` tidak rusak jadi CRLF di Windows).
- `8b7d621`: snapshot kondisi awal dari dosen, disimpan di `main`.
- Branch kerja: `fix/web-panel-latency`.

### Web panel: fix delay
Dosen merasa panel delay dan menduga penyebabnya Python. Setelah diukur, akar masalahnya ternyata **event loop yang ke-blok**, bukan bahasanya.
- `2a82ffb`: format `app.py` dan `app.js` (ruff + prettier), tanpa perubahan perilaku.
- `7058ac1`: perbaikan utama.
  - `/api/status` sekarang cukup 1 panggilan Docker dan jalan di threadpool.
  - Log di-push lewat WebSocket, dengan polling 2 detik hanya sebagai cadangan.
  - Start tidak lagi me-restart Docker.
  - Ditambah alat ukur `web-panel/bench_latency.py`.

| Skenario | Sebelum | Sesudah |
|---|---|---|
| Request lain saat 4 tab polling status (p95 / maks) | 411 / 1154 ms | 8 / 27 ms |
| `/api/status` (median) | 338 ms | 92 ms |
| Log sampai ke browser | 1–2 detik | ±3 ms |
| Panel saat WebSocket log terbuka | beku total | normal |

- Diuji di browser (Playwright): log live, pindah tab, dan fallback saat container berhenti semuanya jalan.
- Detailnya ada di Obsidian `07 - Latensi Web Panel`.
