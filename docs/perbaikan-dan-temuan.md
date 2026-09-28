# Laporan Perbaikan dan Temuan — QUIC27

Ringkasan semua perubahan sejak kode diterima dari dosen (tag git `dosen-snapshot`, commit
`8b7d621`) sampai 13/09/2026: apa yang diperbaiki, apa efeknya, buktinya, dan masalah yang masih
menunggu keputusan desain. Semua angka di bawah diukur langsung di VM Ubuntu 24.04 (VirtualBox,
2 vCPU, 4 GB RAM, Docker 29.8), bukan perkiraan.

Isi repo asli dari dosen tetap bisa dilihat atau dipulihkan kapan saja:
`git show dosen-snapshot:<path>` atau `git checkout dosen-snapshot -- <path>`.

## Ringkasan

| # | Perbaikan | Efek utama | Commit |
|---|---|---|---|
| 1 | Web panel tidak lagi membeku saat memanggil Docker | Request lain saat 4 tab polling: p95 411 ms → 8 ms; log sampai ke browser ±3 ms | [`7058ac1`](https://github.com/Devancchi/quic27-dynamic/commit/7058ac1) |
| 2 | Log live di panel tampil per baris, bukan per huruf | Log di panel terbaca kembali | [`e9fd762`](https://github.com/Devancchi/quic27-dynamic/commit/e9fd762) |
| 3 | Container `client`/`server` berhenti seketika saat di-stop | `docker stop` 11 s → 0,8 s; tombol Stop panel 15 s → 5 s | [`bd0d33c`](https://github.com/Devancchi/quic27-dynamic/commit/bd0d33c) |
| 4 | Urutan interface Docker di `sim`/`sim-1` dipatok | Run yang dulu kadang menerima 0 record kini selalu benar (8/8) | [`369d4b9`](https://github.com/Devancchi/quic27-dynamic/commit/369d4b9) |
| 5 | Scenario `wifi-outage` ditambahkan ke `sim-1` | `run-comparison.sh` bisa menjalankan model aktivasi 4G di `sim-1` | [`369d4b9`](https://github.com/Devancchi/quic27-dynamic/commit/369d4b9) |
| 6 | File CRLF dikonversi ke LF | Container tidak lagi gagal start (`exec ./run.sh: no such file or directory`) | `.gitattributes` |
| 7 | Izin eksekusi script dipulihkan | Clone di Linux bisa langsung menjalankan `./run-comparison.sh` dkk. | [`2688a81`](https://github.com/Devancchi/quic27-dynamic/commit/2688a81) |
| 8 | Model LSTM **sementara** + script training | Mode `predictive` punya model untuk diuji end-to-end | [`37e9185`](https://github.com/Devancchi/quic27-dynamic/commit/37e9185) |
| 9 | Repo dirampingkan | 274 → 147 file, ±41 MB → 3,1 MB | [`52b93f5`](https://github.com/Devancchi/quic27-dynamic/commit/52b93f5), [`50e3098`](https://github.com/Devancchi/quic27-dynamic/commit/50e3098) |
| 10 | Script uji diagnostik `diag/` | 7 masalah desain eksperimen bisa dibuktikan ulang dengan satu perintah | [`be0013a`](https://github.com/Devancchi/quic27-dynamic/commit/be0013a) |

---

## 1. Web panel membeku / terasa delay

- **Keluhan awal:** panel terasa lambat, dan dugaan awalnya karena Python.
- **Penyebab sebenarnya:** bukan bahasanya. Endpoint FastAPI ditulis sebagai `async def` tetapi memanggil
  Docker SDK yang sifatnya *blocking*. Selama satu panggilan Docker berjalan, event loop berhenti dan
  **seluruh panel ikut membeku**, termasuk request dari tab lain. Stream log juga dibaca langsung di
  event loop, sehingga membuka tab log membekukan panel sampai container berhenti.
- **Perbaikan:**
  - Endpoint yang berat di Docker/file diubah menjadi `def` biasa, sehingga FastAPI menjalankannya di thread pool.
  - Status semua container diambil dengan satu panggilan Docker, bukan satu per container.
  - Log live dikirim lewat WebSocket: satu thread membaca stream Docker, lalu event loop hanya meneruskan
    baris lewat `asyncio.Queue`. Polling 2 detik di frontend tinggal jadi cadangan.
  - `/api/start` tidak lagi menjalankan `sudo service docker restart`, `network prune`, dan scan image
    di setiap klik.
- **Efek (diukur dengan `web-panel/bench_latency.py`):**

  | Skenario | Sebelum | Sesudah |
  |---|---|---|
  | Request lain saat 4 tab polling status (p95 / maks) | 411 / 1154 ms | 8 / 27 ms |
  | `/api/status` (median) | 338 ms | 92 ms |
  | Log sampai ke browser | 1–2 s (polling) | ±3 ms (WebSocket) |
  | Panel saat WebSocket log terbuka | membeku total | normal |

## 2. Log live tampil satu huruf per baris

- **Gejala:** setelah perbaikan no. 1, panel log menampilkan `( p a t h c o n d i t i o n )` ke bawah,
  satu huruf per baris. Ditemukan saat mencoba panel langsung di browser.
- **Penyebab:** container simulasi berjalan dengan `tty: true`, dan untuk container seperti ini
  docker-py mengirim log **byte per byte**. Kode WebSocket meneruskan setiap potongan sebagai satu baris.
  Benchmark no. 1 memakai container tanpa tty, jadi masalah ini tidak terlihat saat itu.
- **Perbaikan:** `web-panel/log_lines.py` menyusun ulang potongan byte menjadi baris utuh, dengan decode
  UTF-8 bertahap supaya karakter multi-byte tidak rusak. Self-check: `python web-panel/log_lines.py`.
- **Efek:** log kembali terbaca, lengkap dengan jam lokal, misalnya
  `19:34:48.625 [sensor] DATA seq=73 -> server (dist=274 rssi=-88 path=WiFi)`.

## 3. Delay saat simulasi di-stop

- **Keluhan awal:** setelah container di-stop, prosesnya seperti masih berjalan beberapa detik.
- **Penyebab:** `agri_sensor` dan `agri_gateway` dijalankan lewat `exec` sehingga menjadi proses PID 1 di
  container, dan keduanya tidak punya handler sinyal. Di Linux, PID 1 tanpa handler **mengabaikan
  SIGTERM**. Docker lalu menunggu batas 10 detik sebelum mematikannya paksa dengan SIGKILL. Selama itu
  klien masih terus mengirim data. `sim`/`sim-1` tidak kena karena `run.sh` sudah menangani sinyal.
- **Perbaikan:** kedua program memasang handler SIGTERM/SIGINT yang mengisi sebuah flag. Flag itu dicek
  di **setiap** callback packet loop picoquic, sehingga loop berakhir dan program keluar bersih (exit
  code 0, log `stopped by signal`).
- **Efek:**

  | Aksi | Sebelum | Sesudah |
  |---|---|---|
  | `docker stop client` | 11,3 s | 0,84 s |
  | `docker stop server` | 11,1 s | 0,86 s |
  | `docker compose down` (= tombol Stop di panel) | 15,0 s | 5,0 s |

  Diuji juga dalam beban penuh (`BULK=1`, 31,7 Mbps di dua jalur), 6 kali di momen berbeda: client
  berhenti dalam 0,98–2,42 s, server 0,79–1,14 s, dan keenamnya keluar bersih. Sisa ±5 s di tombol
  Stop adalah waktu Docker menghapus container dan jaringan.

## 4. Urutan interface Docker acak

- **Gejala:** sebagian run tidak menerima data sama sekali (gateway 0 record), dan runner punya logika
  "retry karena dual-path racy".
- **Penyebab:** helper ns-3 dan `run.sh` meng-hard-code `eth0` = jaringan kiri dan `eth1` = jaringan
  kanan. Docker tidak menjamin urutan interface, dan dari 6 kali start `sim`, 1 kali tertukar
  (`eth0=193.167.100.2`). Akibatnya ns-3 memasang IP kiri di kabel kanan dan semua paket terbuang.
- **Perbaikan:** `docker-compose.yml` mematok nama interface dengan `interface_name` (butuh Compose ≥ 2.36).
- **Efek:** 8 dari 8 start mendapat urutan yang benar. Run `reactive`/`threshold` berhasil di percobaan
  pertama tanpa retry. Hasil lama yang didapat lewat retry perlu dicurigai, karena run yang "berhasil"
  bisa jadi hanya run yang kebetulan urutannya benar.

## 5. Scenario `wifi-outage` tidak ada di `sim-1`

- **Penyebab:** scenario hanya ada di `sim/scenarios/`, padahal `run-comparison.sh` dengan
  `CELL_WARMUP=4` menjalankannya juga di `sim-1` (jalur 4G).
- **Perbaikan:** disalin ke `sim-1/scenarios/wifi-outage/`. Isinya identik, karena scenario memilih
  rute WiFi atau 4G dari IP kirinya sendiri.

## 6. File berformat CRLF

- **Gejala:** container gagal start dengan `exec ./run.sh: no such file or directory`.
- **Penyebab:** 261 file teks yang diterima berformat Windows (CRLF). Kernel Linux lalu mencari
  interpreter `bash\r` yang tidak ada.
- **Perbaikan:** dikonversi ke LF, dan `.gitattributes` (`* text=auto eol=lf`) menjaganya tetap LF.

## 7. Izin eksekusi script hilang

- **Gejala:** clone repo di Linux gagal menjalankan script (`Permission denied`).
- **Penyebab:** repo git dibuat di Windows (`core.filemode=false`), sehingga semua file tersimpan tanpa bit eksekusi.
- **Perbaikan:** bit eksekusi dipasang untuk 42 script ber-shebang (dan 9 script `diag/`). Image Docker
  tidak terpengaruh karena Dockerfile sudah menjalankan `chmod +x` sendiri.

## 8. Model LSTM sementara

- **Kondisi awal:** `model/model.onnx` dan script training tidak ada di repo, padahal compose me-mount
  `./model`. Tanpa model, mode `predictive` berjalan tanpa prediksi.
- **Yang dibuat:** `picoquic-lstm/train.py` melatih LSTM kecil (1 layer, hidden 32) dari `vm4-csv1..4`
  (26.149 window), validasi di `vm4-csv5`, lalu mengekspor `model/model.onnx` (25 KB) dengan kontrak
  yang diharapkan kode C: input `window` `[N,10,10]` fitur mentah (standardisasi di dalam graph),
  output `probability`. Output ONNX Runtime dicek sama dengan PyTorch.
- **Hasil validasi** (threshold 0,75): precision 0,993, recall 0,990, F1 0,992. Pada skenario
  `test_predictor` model memberi `imminent=1` di RSSI -76/-80/-84 dan `0` di -88/-92.
- **Catatan penting:**
  - Ini **bukan model asli**, jadi hasilnya belum boleh dipakai untuk klaim paper.
  - Skor setinggi itu wajar karena label bisa dihitung dari satu baris data (lihat temuan 07).
  - Fitur `time_since_last_handover` dilatih konstan 999, karena `agri_sensor.c` selalu mengirim
    `handover_now=0` sehingga di runtime nilainya memang selalu 999.

## 9. Perampingan repo

- **Dihapus:** endpoint Go lama (`my-quic-client/`, `my-quic-server/`, `client0/`, 33,7 MB binary),
  jalur `sim2`/`client0` yang rusak beserta service dan network-nya di compose, 18 script lama,
  17 dari 19 dokumen di `docs/`, 9 file `.md` di root, data Go lama `csv/`, duplikat
  `lstm_training_ready.csv`, `analysis/`, `endpoint/`, `interop/`, `scheduler_hook.c`, `build_local.sh`.
- **Dipertahankan:** `sim/`, `sim-1/` (tidak disentuh supaya ns-3 tidak perlu di-compile ulang ±3 jam),
  `picoquic-app/`, `picoquic-lstm/`, `model/`, `vm4-csv1..5/`, `predictor/` (referensi Python
  derivasi fitur), `web-panel/`, dua ringkasan riset paper di `docs/`.
- **Efek:** 274 → 147 file, ±41 MB → 3,1 MB. Runner `test-agriculture-dualpath.sh` diuji ulang setelah
  perampingan dan lolos di percobaan pertama.

## 10. Script uji diagnostik (`diag/`)

Satu script per masalah desain eksperimen. Tiap script menjalankan simulasi sungguhan (seed 42,
setting default `run-comparison.sh`) dan mencetak `MASALAH TERBUKTI` / `TIDAK TERBUKTI` beserta angkanya.

```bash
./diag/run-all.sh      # semua tes (±25 menit), laporan di diag/out/report.txt
./diag/01-cell-warmup.sh  # atau satu per satu: 01 sampai 07
```

---

## Temuan yang menunggu keputusan desain

Semua temuan di bawah **terbukti** di VM dan bisa diulang dengan script `diag/`. Kode yang
berkaitan belum diubah, karena perbaikannya menyangkut desain eksperimen.

| # | Temuan | Bukti | Dampak |
|---|---|---|---|
| 01 | `CELL_WARMUP=4` (membuang semua paket 4G selama 4 s setelah probe) membuat picoquic **meninggalkan jalur 4G permanen** | Dengan warmup: 31 dari 65 record sampai, byte jalur 4G kembali ke 0 (sempat 3.756 B). Tanpa warmup: 66/66, 4G 14.930 B | Perbandingan predictive vs reactive dengan setting default tidak valid |
| 02 | Idle timeout picoquic 30 s lebih pendek dari outage WiFi 37 s, dan klien tidak menyambung ulang | Gateway `connection closed (records=32)`, 0 record setelah WiFi pulih, klien tetap mengirim sampai seq 65 | Metrik mengukur "koneksi mati", bukan "data hilang saat handover" |
| 03 | Metrik `lost` di `analyze_runs.py` hanya dihitung dari seq yang **diterima** | `lost=0`, padahal 34 dari 66 record tidak pernah sampai | Tabel hasil bisa terlihat sempurna padahal separuh data hilang |
| 04 | Jendela outage `98:135` tidak selaras dengan lintasan traktor | Outage mulai ±seq 33 saat traktor di 243 m; traktor baru > 330 m di seq 41–58 | WiFi mati bukan saat traktor keluar jangkauan |
| 05 | Deep fade (RSSI anjlok sesaat) memicu semua mode sekaligus | `reactive`, `threshold`, `predictive` pindah ke 4G di seq 28 (184 m, RSSI -92, normalnya -66 → fade 26 dB). Model memberi p=0,87 di titik itu | Ketiga mode menghasilkan angka yang sama |
| 06 | Waktu di VM tidak stabil (jitter) | Ping lewat bridge Docker p99 < 1 ms, tetapi lewat ns-3: WiFi p99 41–74 ms (ideal ±4), 4G p99 204–601 ms (ideal ±100). VM telat bangun dari `sleep` 50 ms (p99 +124 ms). Log VirtualBox: `fall back to NEM: VT-x is not available` (Hyper-V aktif di host) | Metrik berbasis waktu (stall, RTT, lead time) dari VM ini belum bisa dipercaya |
| 07 | Label `handover_imminent` bisa dihitung dari satu baris data | Aturan tetap (RSSI ≤ -75, turun > 0,3 dB/s dan menyentuh -85 dalam ≤ 12 s, atau -85 < RSSI ≤ -82) cocok dengan 32.714 dari 32.731 baris (99,95%) | Skor model tinggi tidak membuktikan kemampuan memprediksi |
| — | `SIM_TIME` di `agri_sensor` tidak menghentikan klien | Dengan `SIM_TIME=20`, klien masih mengirim data di detik ke-70. Picoquic menimpa nilai berhenti dari callback `time_check` di putaran yang sama | Durasi run selama ini diatur runner. Kalau diperbaiki, jumlah record per run berubah |

**Ilustrasi temuan 01** (satu run `predictive`, seed 42, outage `98:135`):

| | Tanpa `CELL_WARMUP` | Dengan `CELL_WARMUP=4` |
|---|---|---|
| Record sampai | 63 / 63 | 32 (tercatat `32/32, lost 0`) |
| Byte jalur 4G di akhir | 15.329 B | 0 B (jalur ditinggalkan) |
| Koneksi | bertahan melewati outage lewat 4G | ditutup saat outage |

Di kedua run, LSTM memberi prediksi di titik yang sama (seq 28, p=0,87) dan sistem berpindah ke 4G di
titik yang sama. Perbedaannya murni dari cara biaya aktivasi 4G disimulasikan.

**Pertanyaan untuk dosen:**
1. Bagaimana biaya aktivasi 4G sebaiknya dimodelkan: delay tambahan, bukan membuang semua paket?
2. Koneksi harus bertahan saat outage (idle timeout lebih besar dari outage), atau aplikasi harus reconnect?
3. Boleh metrik `lost` dihitung dari jumlah record yang dikirim klien?
4. Jendela outage mau diturunkan dari lintasan traktor per seed?
5. Deep fade perlu ada di data latih, atau diredam di fitur?
6. Apakah model asli (`model.onnx`, `train.py`, `model_meta.json`) tersedia? Dan apakah label
   berbasis aturan ini memang disengaja?
7. Eksperimen final sebaiknya dijalankan di host tanpa Hyper-V, atau di Linux native/cloud, supaya waktunya akurat?

## Web panel: yang masih dikerjakan

- Tombol Start masih memakai default endpoint Go lama (`my-quic-client`/`my-quic-server`) dan belum
  meneruskan `STEER_MODE`/`ENABLE_4G`/`SEED`.
- Tampilan masih menampilkan `sim2`/`client0` yang sudah dihapus.
- `/api/lstm/*` membaca path dan kolom yang salah.
- Keamanan: `/api/debug` tanpa login, CORS `*`, password bawaan.

## Cara memverifikasi sendiri

Di host Ubuntu dengan Docker Engine native (bukan Docker Desktop/WSL2), dari root repo:

```bash
./diag/run-all.sh                       # temuan 01–07
python3 web-panel/log_lines.py          # perbaikan no. 2
python3 web-panel/bench_latency.py --base http://127.0.0.1:<port> --password <pw>   # perbaikan no. 1
time docker stop client                 # perbaikan no. 3 (saat simulasi berjalan)
```


---

## Pembaruan 22 September 2026 — revisi web panel dari dosen

Bagian ini mencatat pekerjaan terbaru di branch `web/test` (commit lokal `4bdb84d`).
Hasil pengukuran VM pada bagian sebelumnya berasal dari pekerjaan sampai 13 September 2026;
angka-angka tersebut **belum diukur ulang** setelah revisi ini. Bagian “Web panel: yang masih
dikerjakan” di atas adalah catatan historis dari tanggal tersebut.

### Rekap perbaikan

1. **Dynamic sim node:** Network Topology sekarang dapat menambah, menghapus, dan mengurutkan
   simulator pada jalur WiFi atau 4G. Konfigurasi disimpan di `logs/topology.json`; saat Start,
   panel membuat `.active-compose.yml` dan membangun ulang image. Node tambahan berupa container
   ns-3 yang disusun seri, dengan jaringan dan rute IPv4 untuk meneruskan trafik QUIC.
2. **Manual node setting:** Setiap node, termasuk `sim` dan `sim-1`, mempunyai pilihan skenario
   serta parameter sendiri di web. Parameter divalidasi sebelum konfigurasi disimpan.
3. **Tampilan panel:** bagian Management dihapus. Activity Log dipindah ke dekat Network
   Topology. Pilihan Scenario Type dan pengaturan tiap node menampilkan path folder skenario
   di `sim/scenarios/` atau `sim-1/scenarios/`.
4. **IPv4:** Docker Compose dan rute endpoint menggunakan IPv4. Kode endpoint memakai `AF_INET`
   dan script setup hanya memasang rute IPv4, sehingga IPv6 belum dapat dinyatakan berfungsi
   untuk trafik aplikasi. Rute statis lama pada skenario `simple-p2p` dan `wifi-outage` dibuang
   agar tidak bertentangan dengan subnet node tambahan.
5. **Dokumentasi dan pemeriksaan:** `WEB_PANEL_GUIDE.md` diperbarui dengan cara memakai editor
   topologi serta perintah untuk memeriksa container dan rute saat simulasi berjalan.

### Yang sudah diuji pada revisi ini

- Empat tes di `web-panel/test_topology.py` lulus: folder source skenario tersedia pada kedua
  simulator, susunan jaringan dan alamat untuk contoh dua node WiFi serta satu node 4G sesuai
  rancangan, perintah skenario berbahaya ditolak, dan konfigurasi tersimpan dapat dimuat ulang.
- `python3 -m py_compile` lulus untuk `app.py`, `topology.py`, dan `test_topology.py`.
- `bash -n` lulus untuk `picoquic-app/setup.sh`, `sim/run.sh`, dan `sim-1/run.sh`.
- Parser JavaScript memeriksa `app.js`, `topology-editor.js`, dan `html-topology.js` tanpa
  kesalahan sintaks. `git diff --check` juga lulus.

### Yang masih kurang diuji

Lingkungan kerja saat revisi ini dibuat tidak memiliki Docker CLI/daemon, browser, atau toolchain
ns-3. Karena itu hasil tes di atas baru membuktikan pembentukan konfigurasi dan sintaks; **belum
membuktikan bahwa paket QUIC benar-benar melewati setiap node tambahan**. Pemeriksaan berikut
perlu dijalankan di host yang memiliki Docker Engine dan Compose ≥ 2.36:

1. Jalankan panel, tambah satu atau lebih node pada WiFi dan 4G, simpan, lalu tekan Start.
   Pastikan image ns-3 berhasil dibangun dan `docker compose -f .active-compose.yml config`
   serta `ps` berhasil.
2. Periksa `ip -4 route` pada client/server, alamat `eth0`/`eth1` pada setiap simulator, serta
   log dan file pcap setiap node. Pastikan trafik QUIC diterima server dan benar-benar terlihat
   pada **semua** node yang ditambahkan, termasuk jalur 4G saat probe aktif.
3. Uji tambah, ubah parameter, urutkan, hapus, simpan, Start, dan Stop lewat browser;
   periksa juga tampilan Activity Log, path skenario, status, log, dan shell node tambahan.
4. Uji beberapa jumlah dan urutan node serta skenario selain `simple-p2p`, lalu bandingkan
   hasilnya dengan jalur dasar tanpa node tambahan. Uji IPv6 secara langsung jika kelak hendak
   diaktifkan; revisi ini sengaja memakai IPv4 berdasarkan pemeriksaan kode, bukan hasil uji
   koneksi IPv6 di Docker.

Sampai pemeriksaan langsung tersebut lulus, perilaku trafik pada topologi dinamis dan
kompatibilitas runtime dengan seluruh skenario tetap berstatus **belum terverifikasi**.


---

## Pembaruan 28 September 2026 — rombak tampilan panel dan uji topologi dinamis

Bagian ini mencatat pekerjaan di branch `web/topology-ui`, yang bercabang dari `main` setelah
PR #1 (topologi dinamis) di-merge (`f646c93`). Semua fitur di bawah diuji langsung di VM dengan
Docker Engine dan browser, termasuk saat simulasi berjalan.

### Rekap pekerjaan

1. **Tampilan topologi dikembalikan ke bentuk graph.** Satu Client di kiri bercabang ke jalur
   WiFi dan 4G, lalu bertemu lagi di satu Server di kanan. Sebelumnya Client dan Server digambar
   dua kali (satu baris per jalur) sehingga bentuk multipath tidak terlihat.
   - Garis antar node digambar dengan SVG: hijau bergerak jika kedua ujung *running*, merah jika
     *stopped*, abu-abu putus-putus jika container belum dibuat.
   - Setiap garis diberi label nama network Docker dan subnet-nya (mis. `leftnet0 193.167.0.0/24`).
   - Setiap kartu menampilkan alamat IP sesuai jalurnya. Ini sekaligus memperbaiki bug lama: jalur
     4G dulu menampilkan IP WiFi karena tampilan selalu mengambil IPv4 pertama.
   - Tombol **Tambah node** ada di masing-masing jalur dan nonaktif jika jalur sudah berisi 6 node
     tambahan. Jika jalur panjang, topologi menggulung ke samping tanpa melebarkan halaman.
2. **Panel konfigurasi node dirombak.** Hanya node yang dipilih yang ditampilkan (pilih lewat kartu
   topologi atau tombol pill di atas editor). Isinya: nama tampilan, scenario, path file sumber
   scenario, parameter yang dikelompokkan menjadi *Link* (delay, bandwidth, queue) dan parameter
   khusus scenario, serta pratinjau perintah ns-3. Tanda **Belum disimpan** muncul bila ada
   perubahan. Node tambahan dapat digeser urutannya dan dihapus; `sim`/`sim-1` tetap menjadi hop
   terakhir sebelum Server karena memegang jaringan `rightnet0`/`rightnet1` ke server.
3. **Path scenario menunjuk ke file**, misalnya `sim/scenarios/simple-p2p/simple-p2p.cc`, bukan
   hanya foldernya.
4. **Rename node.** Setiap sim node dapat diberi nama tampilan (maks. 40 karakter), misalnya
   "Tower 3G sawah". ID container tetap `sim-node-N` karena dipakai Docker, log, dan compose.
   Backend menolak nama yang terlalu panjang atau berisi karakter kontrol.
5. **Switch 4G (ON/OFF).** Nilai `ENABLE_4G` untuk client kini diatur eksplisit oleh switch di
   jalur 4G dan disimpan sebagai `enable_4g` di `logs/topology.json` (default ON).
   - *Temuan:* sebelumnya panel tidak mengatur `ENABLE_4G`, sehingga run tanpa node 4G tambahan
     berjalan dengan 4G **mati**, sedangkan run dengan node 4G tambahan berjalan dengan 4G
     **menyala**. Akibatnya kedua jenis run tidak dapat dibandingkan secara adil.
   - Saat OFF, container 4G tetap berjalan; hanya client QUIC yang tidak memakai jalur 4G.
6. **Container Logs.**
   - Dropdown filter berisi kategori yang relevan untuk analisis handover, lengkap dengan jumlah
     barisnya. Client: prediksi LSTM, keputusan pindah jalur (steering), aktivasi jalur 4G, latensi
     per record (RTT), record terkirim, sinyal WiFi dan posisi traktor, byte per jalur, konfigurasi
     awal, serta error. Server: record diterima, balasan ke client, throughput, koneksi ditutup,
     serta error. Pola tiap kategori mengikuti format `printf` di `agri_sensor.c`/`agri_gateway.c`.
   - Tombol **Jeda/Lanjutkan**: tampilan berhenti tetapi stream live tetap berjalan; baris baru
     ditampung dan muncul saat dilanjutkan.
   - Tampilan hanya ikut bergulir ke bawah jika pengguna sedang berada di posisi paling bawah.
   - Tab ns-3 (`sim`, `sim-1`, `sim-node-N`) memberi keterangan bahwa ns-3 hanya mencetak
     scenario yang dipakai; paket direkam ke file pcap di `logs/<node>/`.
7. **Tab File Logs dan Shell dihapus**, beserta endpoint `/api/file-logs` dan WebSocket shell.
   File Logs mencari `client.log`/`server.log` yang hanya ditulis endpoint Go lama, sehingga selalu
   kosong; isi yang sama sudah ada di Container Logs. Shell memberi akses shell ke container lewat
   web dan tidak lagi dibutuhkan.
8. **Counter paket per sim node.** Kartu setiap sim node yang berjalan menampilkan jumlah paket yang
   masuk dari arah client (→, menuju server) dan dari arah server (←), beserta kecepatan per detik.
   Nilai dibaca dari `/proc/<pid>/net/dev` container di host (`web-panel/net_counters.py`), bukan
   lewat `docker exec`, sehingga `/api/status` tetap ringan.
9. **Perbaikan lain:** header menempel di atas dengan ringkasan status simulasi dan tombol
   Start/Stop; klik node hanya memilih node tanpa menggulung halaman; Activity Log memakai
   `textContent` (sebelumnya `innerHTML`, rawan XSS dari pesan error).
10. **Uji end-to-end `diag/08-topology-chain.sh`.** Script menjalankan compose yang dibuat panel
    untuk beberapa topologi. Setiap node diberi delay berbeda, sehingga RTT ping satu jalur harus
    sama dengan 2 × total delay node di jalur itu. Script juga membaca counter paket setiap node,
    menghitung record QUIC yang sampai ke server, dan memeriksa switch 4G.

### Hasil verifikasi

Hasil `diag/08-topology-chain.sh` (seed 42, 60 ping per jalur, jendela QUIC 60 detik):

| Topologi | Jalur yang dites | RTT ping (median) | Minimal seharusnya | Paket per node | Record QUIC | 4G di client |
|---|---|---|---|---|---|---|
| Tanpa node tambahan | WiFi: sim | 16,6 ms | 10 ms | sim 66 | 19 dari 20 | ON, 8.553 B |
| | 4G: sim-1 | 59,8 ms | 50 ms | sim-1 63 | | |
| Tanpa node, switch 4G OFF | WiFi: sim | 13,4 ms | 10 ms | sim 65 | 19/19 | OFF, 0 B |
| +1 node WiFi | WiFi: sim-node-1 → sim | 60,3 ms | 50 ms | 66 / 67 | 19/19 | ON, 8.412 B |
| +1 node 4G | 4G: sim-node-1 → sim-1 | 105,5 ms | 80 ms | 63 / 63 | 20/20 | ON, 9.577 B |
| 2 WiFi + 1 4G (satu node diberi nama) | WiFi: sim-node-1 → sim-node-2 → sim | 99,8 ms | 90 ms | 62 / 62 / 63 | 19/19 | ON, 8.355 B |
| | 4G: sim-node-3 → sim-1 | 90,0 ms | 80 ms | 63 / 63 | | |

- Paket benar-benar melewati **setiap** node pada jalurnya: node di jalur yang di-ping meneruskan
  seluruh ±60 paket, sedangkan node di jalur lain hanya menerima 0–5 paket (sisa trafik QUIC biasa).
- Delay yang diatur pada tiap node benar-benar berlaku. Selisih +3 sampai +25 ms di atas angka
  minimal berasal dari jitter VM (temuan 06).
- Alamat IP yang digambar panel sama persis dengan hasil `build_compose` di backend.
- Satu record yang tidak sampai pada kasus pertama kemungkinan masih di jalan saat jendela
  pengamatan ditutup; pada topologi 3 hop WiFi, 3 dari 60 ping tidak dibalas.
- Counter paket di kartu sama persis dengan nilai yang dibaca lewat `docker exec`; `/api/status`
  34–64 ms dengan 5 container.
- Delapan tes di `web-panel/test_topology.py` lulus, termasuk tes baru untuk nama node dan switch 4G;
  self-check `log_lines.py` dan `net_counters.py` lulus.
- Di browser (desktop dan lebar 400 px) sudah dicoba: tambah, geser, hapus, rename, simpan, switch
  4G, Start dari panel, filter dan jeda log. Tidak ada error di console.
- Latensi panel diukur ulang dengan `web-panel/bench_latency.py` (20 detik per skenario): log sampai
  ke browser lewat WebSocket dalam **1,9 ms** (p50; p95 4,5 ms); request lain saat 4 tab polling
  status p95 3,8 ms (dulu 411 ms); `/api/status` p50 28,7 ms.

Dengan hasil ini, butir 1–3 pada bagian "Yang masih kurang diuji" di atas sudah terverifikasi untuk
scenario `simple-p2p`.

### Temuan baru

- **ns-3 tidak mencetak log per paket.** Image dibangun dengan `--build-profile=release`, sehingga
  makro `NS_LOG` terbuang saat kompilasi, dan `simple-p2p` tidak memakai `std::cout`. Scenario lain
  seperti `wifi-outage` mencetak event-nya sendiri. Karena itu trafik node ditampilkan lewat counter
  paket, bukan log.
- **Membuat ulang container `client` saja saat `sim` masih berjalan memutus koneksi.** Server menerima
  koneksi baru tetapi tidak pernah mendapat data (`records=0`), kemungkinan karena ns-3 masih memakai
  alamat MAC container client yang lama. Tombol Start di panel aman karena selalu menghentikan
  semua container dulu; masalah ini hanya muncul bila menjalankan `docker compose up` sebagian.

### Yang masih belum diuji

- Topologi berantai dengan scenario selain `simple-p2p` (mis. `wifi-outage`, `drop-rate`).
- IPv6 (sengaja tidak dipakai).
- Urutan node belum bisa diatur dengan drag & drop; urutan diubah lewat tombol Geser di panel
  Konfigurasi.
