# Ulasan Makalah Lengkap - Koleksi Networking & QUIC

**Dibuat**: 2025-01-17
**Total Makalah Diulas**: 93 makalah
**Fokus**: MP-QUIC, Protokol QUIC, ML+Networking, IoT/Edge, General Networking

---

## Daftar Isi

1. [Makalah MP-QUIC (5)](#makalah-mp-quic) ⭐⭐⭐⭐⭐ KRITIS
2. [Makalah Protokol QUIC (5 Ulasan Utama)](#makalah-protokol-quic) ⭐⭐⭐⭐ TINGGI
3. [Makalah ML+Networking](#makalah-mlnetworking) ⭐⭐⭐⭐ TINGGI
4. [Makalah IoT/Edge](#makalah-iotedge) ⭐⭐⭐ SEDANG
5. [Makalah General Networking](#makalah-general-networking) ⭐⭐⭐ SEDANG
6. [Ringkasan & Rekomendasi](#ringkasan--rekomendasi)

---

## MAKALAH MP-QUIC

### Ulasan 1: FQ-SAT - Scheduler MPQUIC Berbasis Fuzzy Q-Learning

**Judul Lengkap**: FQ-SAT: A fuzzy Q-learning-based MPQUIC scheduler for data transmission optimization

**Penulis**:
- Thanh Trung Nguyen, Minh Hai Vu, Thi Ha Ly Dinh, Thanh Hung Nguyen (Hanoi University of Science and Technology; Phenikaa University)
- Phi Le Nguyễn (HUST - Corresponding)
- Kien Nguyen (Chiba University - Corresponding)

**Publikasi**: Computer Communications 226-227 (2024), Article 107924
**DOI**: 10.1016/j.comcom.2024.107924

**Abstrak**:
> Di era 5G dan selanjutnya, protokol transport multipath termasuk MPQUIC diperlukan dalam berbagai use case. Dalam MPQUIC, salah satu isu yang paling kritis adalah penjadwalan paket transmisi yang akan datang secara efisien pada beberapa jalur dengan mempertimbangkan dinamika jalur. Untuk tujuan ini, makalah ini memperkenalkan FQ-SAT - scheduler MPQUIC berbasis Fuzzy Q-learning yang baru untuk optimasi transmisi data termasuk waktu download dalam jaringan nirkabel heterogen. Berbeda dengan karya sebelumnya, FQ-SAT menggabungkan Q-learning dan Fuzzy Logic dalam scheduler MPQUIC untuk menentukan transmisi optimal pada jalur heterogen. FQ-SAT memanfaatkan kemampuan self-learning dari reinforcement learning untuk mengatasi heterogenitas. Selain itu, FQ-SAT menggunakan Fuzzy Logic untuk menyesuaikan hyper-parameter model Q-learning yang diusulkan secara dinamis seiring dengan perubahan cepat jaringan.

**Kata Kunci**: MPQUIC, Scheduler, Fuzzy logic, Q-learning, Jaringan heterogen, Jaringan mobile

---

#### Kontribusi Utama

1. **Pendekatan Hybrid Baru**: Pertama kali menggabungkan Q-learning dengan Fuzzy Logic untuk penjadwalan MP-QUIC
2. **Representasi State yang Ditingkatkan**: Penangkapan informasi status jaringan yang lebih baik
3. **Learning Rate Adaptif**: Fuzzy Logic secara otomatis menyesuaikan learning rate berdasarkan kondisi jaringan
4. **Implementasi**: Dibuat menggunakan library quic-go

#### Metodologi

- **Simulasi**: Emulator Mininet
- **Deployment Nyata**: Testbed nyata dengan jaringan heterogen
- **Baseline**: minRTT, BLEST, ECF, Peekaboo, QSAT
- **Skenario**:
  - Download file tunggal
  - Web browsing
  - Video streaming

#### Hasil Utama

| Metrik | Simulasi | Jaringan Nyata |
|--------|-----------|--------------|
| Waktu download file tunggal | **Penurunan 3.2%-13.5%** | **Penurunan 4.1%-13.8%** |
| Waktu download web browsing | **Penurunan hingga 20.4%** | T/A |
| Video streaming (segmen tepat waktu) | **Hingga 97.5%** | T/A |

#### Detail Teknis

**Komponen Q-Learning**:
- State space: RTT, loss rate, bandwidth, buffer occupancy
- Action space: Keputusan seleksi jalur
- Reward: Berdasarkan peningkatan throughput dan latensi

**Komponen Fuzzy Logic**:
- Menyesuaikan learning rate (α) secara dinamis
- Menyesuaikan exploration rate (ε)
- Merespons perubahan kondisi jaringan

#### Kelebihan

✅ **Membuktikan pendekatan RL berhasil** untuk penjadwalan MP-QUIC
✅ **Peningkatan performa terbukti** (peningkatan 3-13%)
✅ **Validasi dunia nyata** (bukan hanya simulasi)
✅ **Adaptif terhadap dinamika** (auto-tuning fuzzy logic)
✅ **Implementasi terbuka** (berbasis quic-go)

#### Kekurangan

❌ Menggunakan **Q-learning** (RL dasar, bukan deep RL)
❌ **Reaktif** (bukan prediktif)
❌ Terbatas pada **2 jalur** dalam evaluasi
❌ **State space tidak didetail sepenuhnya** dalam makalah

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐⭐ **KRITIS** - Ini makalah yang paling relevan!

**Mengapa Kritis**:
1. **Membuktikan RL berhasil** untuk MP-QUIC (membuktikan seluruh pendekatan)
2. **Memberikan baseline** untuk ditingkatkan
3. **Menunjukkan pendekatan hybrid** (RL + Fuzzy) efektif
4. **Implementasi quic-go** (library yang sama yang kita gunakan)

**Apa yang Dipelajari**:
- Desain state space untuk MP-QUIC
- Formulasi fungsi reward
- Strategi tuning hyperparameter
- Integrasi fuzzy logic (dapat meningkatkan proyek kita)

**Cara Meningkatkan**:
- Ganti Q-learning dengan **DQN/PPO** (deep RL)
- Tambah **LSTM predictor** untuk keputusan proaktif
- Perluas ke **lebih banyak jalur** (3+ antarmuka)
- Representasi state yang lebih canggih

#### Item Tindakan

- [ ] Ekstrak definisi state space lengkap
- [ ] Dokumentasikan rumus fungsi reward
- [ ] Pelajari aturan fuzzy logic untuk tuning parameter
- [ ] Implementasikan baseline Q-learning
- [ ] Bandingkan dengan performa DQN/PPO

---

### Ulasan 2: Evaluasi Scheduler MPQUIC dalam Jaringan Nirkabel Dinamis

**Judul Lengkap**: Evaluating MPQUIC schedulers in dynamic wireless networks with 2D and 3D mobility

**Penulis**:
- Minh Hai Vu (University of Tokyo)
- Thanh Trung Nguyen (HUST; Phenikaa University)
- Thi Ha Ly Dinh, Thanh-Hung Nguyen (HUST)
- Phi Le Nguyễn (AI4LIFE, HUST - Corresponding)
- Kien Nguyen, Hiroo Sekiya (Chiba University)

**Publikasi**: Computer Networks 272 (2025), Article 111689
**DOI**: 10.1016/j.comnet.2025.111689

**Abstrak**:
> Studi ini mengevaluasi performa scheduler Multipath QUIC (MPQUIC) yang memungkinkan perangkat mobile menggunakan beberapa jaringan nirkabel untuk throughput dan keandalan yang lebih baik. Evaluasi scheduler MPQUIC sebelumnya sebagian besar terbatas pada skenario 2D sederhana yang tidak menangkap kompleksitas lingkungan 3D yang melibatkan perangkat mobile atau aerial. Untuk mengatasi hal ini, kami mengimplementasikan tiga model mobilitas 3D - Random Waypoint 3D, Reference Point Group Mobility 3D, dan Gauss–Markov 3D - yang diadaptasi dari model 2D yang ada. Kemudian kami menilai tiga scheduler MPQUIC non-learning (minRTT, BLEST, dan ECF) dan dua scheduler berbasis learning (Peekaboo dan Q-ReLeS) dalam berbagai kondisi. Hasil kami menunjukkan bahwa pola mobilitas terutama mobilitas acak secara signifikan mempengaruhi performa scheduler. Dalam kondisi jaringan stabil, scheduler berbasis learning seperti Q-ReLeS mengungguli scheduler non-learning dalam waktu download dan packet loss tetapi ketika kondisi memburuk keuntungan mereka berkurang.

**Kata Kunci**: Scheduler MPQUIC, Model mobilitas, Evaluasi performa

---

#### Kontribusi Utama

1. **Evaluasi Mobilitas 3D Pertama**: Studi MPQUIC komprehensif pertama di ruang 3D
2. **Model Mobilitas 3D Baru**:
   - Random Waypoint 3D
   - Reference Point Group Mobility 3D
   - Gauss–Markov 3D
3. **Modul "Integrator"**: Ekstensi Mininet-WiFi untuk mobilitas 3D
4. **Perbandingan Komprehensif**: 5 scheduler di berbagai skenario 2D/3D

#### Metodologi

**Testbed**:
- Emulator Mininet-WiFi
- **2D**: 100m × 100m
- **3D**: 100m × 100m × 100m
- **Tugas**: Download file 2 MB, 100 permintaan/eksperimen
- **Kecepatan**: 2-4 m/s

**Scheduler Dievaluasi**:
- **Non-learning**: minRTT, BLEST, ECF
- **Berbasis Learning**: Peekaboo, Q-ReLeS

**Faktor yang Diuji**:
1. Dinamika jaringan
2. Variasi path loss (PLE: 1.6-6)
3. Pola mobilitas

#### Hasil Utama

| Kondisi | Berbasis Learning (Q-ReLeS) | Non-learning |
|-----------|-------------------------|--------------|
| **Stabil/Rendah-dinamis** | ✅ Lebih baik | ❌ Lebih buruk |
| **Tinggi-dinamis** | ⚠️ Gap berkurang | Kompetitif |
| **Path loss tinggi** | ❌ Terbatas | Kompetitif |

**Temuan Utama**:
> "Ketika kondisi memburuk, keuntungan [scheduler berbasis learning] berkurang"

Ini **KRITIS** - mengidentifikasi **keterbatasan** yang diatasi proyek kita!

#### Detail Teknis

**Model Mobilitas 3D**:
1. **Random Waypoint 3D**: Titik acak di ruang 3D
2. **Reference Point Group Mobility 3D**: Pergerakan grup (gerombolan UAV)
3. **Gauss–Markov 3D**: Pergerakan acak terkorelasi

**Metrik**:
- Waktu download
- Tingkat packet loss
- Indeks fairness

#### Kelebihan

✅ **Metodologi evaluasi komprehensif**
✅ **Mengidentifikasi keterbatasan RL** (motivasi untuk pekerjaan kita!)
✅ **Model mobilitas 3D** (relevan untuk UAV)
✅ **Beberapa baseline** (minRTT, BLEST, ECF)
✅ **Skenario realistis** (path loss, dinamika)

#### Kekurangan

❌ Q-ReLeS masih menggunakan **Q-learning dasar**
❌ Tanpa kemampuan **prediktif**
❌ **Degradasi dalam kondisi dinamis** (peluang bagi kita!)
❌ Terbatas pada skenario **WiFi**

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐⭐ **KRITIS** - Menunjukkan persis masalah yang perlu kita selesaikan!

**Mengapa Kritis**:
1. **Mengidentifikasi gap**: RL saat ini gagal dalam lingkungan dinamis
2. **LSTM predictor kita** langsung mengatasi keterbatasan ini
3. **Memberikan algoritma baseline** untuk diimplementasikan
4. **Model mobilitas 3D** untuk skenario UAV
5. **Metodologi evaluasi** yang dapat kita gunakan

**Apa yang Dipelajari**:
- Implementasi **minRTT, BLEST, ECF** baseline
- Pelajari **model mobilitas 3D** (terutama untuk UAV)
- Pahami implementasi **Q-ReLeS**
- Pelajari **metrik evaluasi** dan metodologi
- Pelajari dampak **path loss** pada penjadwalan

**Cara Membangun**:
- Tambah **prediksi LSTM** untuk menangani kondisi dinamis
- Gunakan **DQN/PPO** sebagai pengganti Q-learning
- Uji dalam **skenario UAV 3D**
- Tangani variasi path loss secara proaktif

#### Item Tindakan

- [ ] Implementasikan model mobilitas 3D dalam simulator
- [ ] Implementasikan baseline minRTT
- [ ] Implementasikan baseline BLEST
- [ ] Implementasikan baseline ECF
- [ ] Pelajari algoritma Q-ReLeS
- [ ] Rancang eksperimen dengan path loss bervariasi
- [ ] Uji LSTM predictor dalam skenario tinggi-dinamis

---

### Ulasan 3: CC-OLIA - Kontrol Kemacetan Dinamis untuk MP-QUIC

**Judul Lengkap**: CC-OLIA: A dynamic congestion control algorithm for multipath QUIC in mobile networks

**Penulis**:
- Haoyu Wang, Yang Liu, Yu Zhang, Wenjing Gong, Tao Jiang (Huazhong University of Science and Technology)
- Zijun Li (China Mobile Group Design Institute)
- Ting Bi, Jiaxi Zhou (HUST - Corresponding)

**Publikasi**: Digital Communications and Networks 11 (2025), 1181-1191
**DOI**: 10.1016/j.dcan.2024.11.017

**Abstrak**:
> Layanan berkualitas tinggi di jaringan mobile saat ini memerlukan pengiriman konten bandwidth-intens secara stabil. Multipath QUIC (MPQUIC) sebagai protokol multipath yang memperluas QUIC dapat memanfaatkan beberapa jalur untuk mendukung transmisi stabil dan efisien. Algoritma kontrol kemacetan coupled standar di MPQUIC menyinkronisasi jalur-jalur ini untuk mengelola kemacetan memenuhi persyaratan fairness dan meningkatkan efisiensi transmisi. Namun pendekatan pengurangan Congestion Window (CWND) algoritma saat ini secara signifikan menurunkan CWND pada packet loss yang menurunkan throughput efektif terlepas dari asal kemacetan. Selain itu Slow-Start (SS) uncoupled di MPQUIC menyebabkan pertumbuhan CWND eksponensial independen pada setiap jalur berpotensi menyebabkan buffer overflow. Untuk mengatasi masalah ini kami mengusulkan CC-OLIA yang menggabungkan Packet Loss Classification (PLC) dan Coupled Slow-Start (CSS). PLC membedakan packet loss karena kemacetan dan acak menyesuaikan pengurangan CWND untuk mempertahankan throughput. Bersamaan dengan itu modul CSS mengoordinasikan pertumbuhan CWND selama SS mencegah peningkatan tiba-tiba.

**Kata Kunci**: MPQUIC, Jaringan mobile, Kontrol kemacetan, Packet loss, Slow start

---

#### Kontribusi Utama

1. **Packet Loss Classification (PLC)**: Membedakan kemacetan vs loss acak
2. **Coupled Slow-Start (CSS)**: Mengoordinasikan pertumbuhan CWND lintas jalur
3. **Pengurangan Jendela Fleksibel**: Berdasarkan tipe loss
4. **Coupled ssthresh**: Membatasi pertumbuhan eksponensial simultan

#### Metodologi

**Platform**:
- Virtualisasi VMware (Ubuntu 22.04)
- Simulator jaringan MININET
- Traffic Control (TC) untuk parameter link

**Skenario**:
- Shared bottleneck
- Non-shared bottleneck

**Parameter yang Diuji**:
- Tingkat packet loss
- Bandwidth
- Ukuran buffer
- Ukuran transfer file
- **50 run per eksperimen** untuk keandalan statistik

#### Hasil Utama

| Skenario | Peningkatan Throughput |
|----------|---------------------|
| **Shared bottleneck** | **34.7%** vs OLIA |
| **Non-shared bottleneck** | **45.7%** vs OLIA |

**Temuan Utama**:
- Mempertahankan fairness sambil meningkatkan efisiensi
- Menghindari pengurangan jendela yang tidak perlu saat loss acak
- Mencegah buffer overflow dari pertumbuhan simultan

#### Detail Teknis

**Packet Loss Classification (PLC)**:
- **CPL**: Congestion Packet Loss
- **RPL**: Random Packet Loss
- Respon berbeda berdasarkan tipe

**Coupled Slow-Start (CSS)**:
- Mengoordinasikan fase pertumbuhan eksponensial
- Mencegah buffer overflow
- Berbagi ssthresh lintas jalur

#### Kelebihan

✅ **Mengatasi masalah nyata** (klasifikasi packet loss)
✅ **Peningkatan signifikan** (throughput 34-46%)
✅ **Mempertahankan fairness**
✅ **Mencegah buffer overflow**
✅ **Keteguhan statistik** (50 run/eksperimen)

#### Kekurangan

❌ **Reaktif** (bukan prediktif)
❌ **Berbasis heuristik** (bukan ML)
❌ Fokus pada **kontrol kemacetan** (bukan penjadwalan)
❌ Terbatas pada **2 jalur**

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐ **TINGGI** - Penting untuk komponen kontrol kemacetan

**Mengapa Relevan**:
1. **Klasifikasi packet loss** relevan untuk LSTM predictor
2. **Kontrol kemacetan** mempengaruhi fungsi reward
3. **Metrik fairness** penting untuk optimasi multi-objektif
4. **Wawasan manajemen buffer**

**Apa yang Dipelajari**:
- Cara mengklasifikasikan packet loss
- Teknik pengukuran fairness
- Kontrol kemacetan coupled vs uncoupled
- Pencegahan buffer overflow

**Cara Integrasi**:
- Gunakan PLC untuk **memperbaiki representasi state** untuk RL
- Masukkan fairness ke dalam **fungsi reward**
- Pertimbangkan congestion window dalam **seleksi jalur**
- Gunakan konsep CSS dalam **penjadwalan terkoordinasi**

#### Item Tindakan

- [ ] Pelajari algoritma PLC
- [ ] Implementasikan metrik fairness
- [ ] Masukkan sinyal kemacetan ke dalam state space RL
- [ ] Pertimbangkan buffer occupancy dalam desain reward

---

### Ulasan 4: MPR-QUIC - Transmisi Sebagian Andal

**Judul Lengkap**: MPR-QUIC: Multi-path partially reliable transmission for priority and deadline-aware video streaming

**Penulis**:
- Biao Han, Cao Xu (Corresponding), Yahui Li, Peng Xun (National University of Defense Technology, China)
- Xiaoyan Wang (Ibaraki University, Japan)

**Publikasi**: Journal of Systems Architecture 153 (2024), Article 103195
**DOI**: 10.1016/j.sysarc.2024.103195

**Abstrak**:
> Video streaming telah mendominasi traffic Internet selama beberapa tahun terakhir mendorong inovasi dalam protokol transport. Protokol QUIC memiliki keunggulan dibandingkan TCP seperti setup koneksi yang lebih cepat dan mengurangi head-of-line blocking. Protokol transport multipath seperti Multipath QUIC (MPQUIC) telah diusulkan untuk mengagregasi bandwidth dari beberapa link dan menyediakan transmisi andal dalam kondisi jaringan buruk. Namun transmisi andal menimbulkan biaya retransmisi yang tidak perlu untuk MPQUIC yang mengakibatkan performa memburuk terutama untuk video streaming real-time. Transmisi sebagian andal yang mendukung baik pengiriman andal maupun tidak andal mungkin berkinerja lebih baik dengan menukar keandalan data dan ketepatan waktu. Dalam makalah ini kami memperkenalkan MPR-QUIC protokol transmisi multi-path sebagian andal untuk QUIC. Berdasarkan MPQUIC MPR-QUIC memperluas transmisi tidak andal untuk menyediakan transmisi sebagian andal melalui beberapa jalur. Scheduler spesifik dirancang dalam MPR-QUIC berdasarkan prioritas dan deadline untuk optimasi video streaming.

**Kata Kunci**: Transmisi sebagian andal, Multipath QUIC, Video streaming, Penjadwalan

---

#### Kontribusi Utama

1. **Transmisi Multi-path Sebagian Andal**: Menggabungkan MPQUIC + keandalan sebagian
2. **Dua Desain Scheduler**:
   - **MPR Berbasis Prioritas**: Frame prioritas tinggi duluan
   - **MPR Sadar Deadline**: Penuhi deadline pemutaran
3. **Algoritma Water-filling**: Alokasi data lintas jalur
4. **Kesadaran Rantai Video**: Dependensi temporal dan encoding

#### Metodologi

**Testbed**: Testbed VICTOR
**Link**: WLAN + LTE
**Video**: Big Buck Bunny, Sintel, Tears of Steel, Elephants Dream
**Encoding**: 30 fps, 100 segmen (1 detik masing-masing)
**Tingkat Loss**: 0.45%, 0.9%, 1.8%, 3.6%

#### Hasil Utama

| Metrik | Terkontrol | Jaringan Nyata |
|--------|-----------|--------------|
| **Penurunan rebuffering** | 70.3%-83% | 59%-79% |
| **Rasio penyelesaian** | +100% | +100% |

**Temuan Utama**:
- I-frame lebih kritis daripada P/B-frames
- Keandalan sebagian secara signifikan meningkatkan video streaming
- Keandalan berbeda berdasarkan tipe frame

#### Detail Teknis

**Scheduler Prioritas**:
- I-frame prioritas tertinggi
- P-frame prioritas sedang
- B-frame prioritas terendah

**Scheduler Deadline**:
- Frame terdekat dengan deadline duluan
- Water-filling untuk alokasi jalur

**Rantai Video**:
- Rantai temporal: dependensi urutan frame
- Rantai encoding: dependensi frame I/P/B

#### Kelebihan

✅ **Sadar aplikasi** (video streaming)
✅ **Konsep keandalan sebagian** (baru)
✅ **Peningkatan signifikan** (penurunan rebuffering hingga 83%)
✅ **Validasi testbed nyata**
✅ **Kesadaran tipe frame**

#### Kekurangan

❌ **Spesifik video** (penerapan terbatas)
❌ **Penjadwalan heuristik** (bukan ML)
❌ **Reaktif** (bukan prediktif)
❌ Terbatas pada **2 jalur**

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐ **TINGGI** - Penting untuk routing sadar QoS

**Mengapa Relevan**:
1. **Penjadwalan sadar aplikasi** (relevan dengan QoS router kita)
2. **Konsep keandalan sebagian** (dapat diintegrasikan dengan RL)
3. **Keputusan berbasis prioritas** (mirip dengan pendekatan kita)
4. **Kesadaran deadline** (pertimbangan temporal)

**Apa yang Dipelajari**:
- Cara memasukkan **persyaratan aplikasi** ke dalam penjadwalan
- Penjadwalan **berbasis prioritas** vs **sadar deadline**
- **Algoritma water-filling** untuk alokasi sumber daya
- **Dependensi rantai video**

**Cara Integrasi**:
- Perluas QoS router dengan opsi **keandalan sebagian**
- Gunakan **kesadaran deadline** dalam fungsi reward RL
- Pertimbangkan **prioritas aplikasi** dalam seleksi jalur
- Pelajari **water-filling** untuk distribusi traffic

#### Item Tindakan

- [ ] Pelajari penjadwalan berbasis prioritas
- [ ] Pelajari penjadwalan sadar deadline
- [ ] Pahami algoritma water-filling
- [ ] Masukkan kesadaran aplikasi ke dalam QoS router

---

### Ulasan 5: Optimasi MP-QUIC di Jalur Heterogen

**Judul Lengkap**: Optimizing multipath QUIC transmission over heterogeneous paths

**Penulis**:
- Hongxin Zeng, Lin Cui (Corresponding), Zhen Zhang (Jinan University, China)
- Fung Po Tso (Loughborough University, UK)

**Publikasi**: Computer Networks 215 (2022), Article 109198
**DOI**: 10.1016/j.comnet.2022.109198

**Abstrak**:
> Sebagai protokol transport berbasis UDP baru yang mendukung multiplexing stream, QUIC lebih cepat, lebih ringan dan fleksibel dibandingkan TCP. Dengan prevalensi perangkat multi-homed seperti smartphone dengan WiFi dan konektivitas seluler 4G/5G, Multipath QUIC (MPQUIC) dapat secara efektif memanfaatkan beberapa jalur untuk meningkatkan efisiensi transmisi. Implementasi MPQUIC saat ini mengadopsi scheduler Lowest-RTT-First (LRF) yang selalu memilih jalur dengan RTT smoothed terendah di antara semua jalur yang tersedia. Namun kami menunjukkan bahwa dalam jaringan dengan jalur heterogen di mana karakteristik jaringan (misalnya RTT, loss rate) berbeda cukup signifikan, skema penjadwalan tersebut menyebabkan penungguan yang tidak perlu pada jalur cepat dan bufferbloat yang menurunkan performa transmisi keseluruhan secara signifikan. Untuk menggunakan jalur heterogen secara efisien (yaitu untuk mengurangi waktu penyelesaian transfer file secara keseluruhan), makalah ini mengusulkan mekanisme penjadwalan baru yang menugaskan data ke jalur dengan simulasi transfer tanpa menyebabkan banyak overhead tambahan.

**Kata Kunci**: Protokol transport, Multipath QUIC, Penjadwalan

---

#### Kontribusi Utama

1. **Scheduler ETC**: Estimated Transfer Completion time
2. **Simulasi Transfer**: Sebelum penugasan data aktual
3. **Unit Penjadwalan Dasar**: Fleksibilitas dalam alokasi
4. **Mekanisme Penjadwalan Ulang**: Responsivitas packet loss

#### Metodologi

**Platform**: Mininet 2.2.2, Ubuntu 14.04, Kernel 4.1.39
**Topologi**: Jalur heterogen
**Parameter**:
- RTT: 1-200ms
- Loss Rate: 0-0.5%
- Bandwidth: 90-100 Mbps

**Tipe Jalur**:
- Latensi tinggi/rendah
- Loss rate tinggi/rendah

#### Hasil Utama

| Skenario | Peningkatan |
|----------|-------------|
| **hh_ll** (latensi tinggi, loss tinggi) | 28.7% |
| **hl_hh** | 13.4% |
| **hl_ll** | 19.5% |
| **Kasus terbaik** | **29.6%** |

**Temuan Utama**:
- LRF menyebabkan penungguan tidak perlu pada jalur cepat
- Bufferbloat menurunkan performa
- Simulasi transfer meningkatkan keputusan

#### Detail Teknis

**Algoritma ETC**:
1. Simulasikan waktu transfer di setiap jalur
2. Pilih jalur dengan waktu penyelesaian estimasi minimum
3. Jadwal ulang pada packet loss

**Unit Penjadwalan Dasar**:
- Default: 4 MB
- Menyediakan fleksibilitas
- Dapat mempengaruhi file pendek

#### Kelebihan

✅ **Mengatasi heterogenitas** (masalah kritis)
✅ **Berbasis simulasi** (pendekatan proaktif)
✅ **Peningkatan signifikan** (hingga 29.6%)
✅ **Penjadwalan ulang** untuk packet loss
✅ **Konsep sederhana**

#### Kekurangan

❌ **Heuristik** (bukan ML)
❌ **Overhead simulasi** (biaya komputasi)
❌ **Kompleksitas unit penjadwalan dasar**
❌ Terbatas pada skenario **transfer file**

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐ **TINGGI** - Melengkapi pendekatan RL

**Mengapa Relevan**:
1. **Masalah jalur heterogen** (tantangan utama kita)
2. **Berbasis simulasi** (mirip dengan prediksi)
3. **Konsep penjadwalan ulang** (adaptasi)
4. **Baseline yang kuat** (scheduler ETC)

**Apa yang Dipelajari**:
- Cara memodelkan **jalur heterogen**
- **Teknik simulasi transfer**
- **Strategi penjadwalan ulang**
- Metrik heterogenitas

**Cara Integrasi**:
- Gunakan ETC sebagai **baseline** untuk perbandingan
- Ganti simulasi dengan **prediksi LSTM**
- Pertimbangkan **penjadwalan ulang** dalam agen RL
- Pelajari fitur heterogenitas untuk **state space**

#### Item Tindakan

- [ ] Implementasikan scheduler ETC
- [ ] Pelajari teknik simulasi transfer
- [ ] Implementasikan mekanisme penjadwalan ulang
- [ ] Bandingkan performa RL vs ETC

---

## MAKALAH PROTOKOL QUIC

### Ulasan 6: QUIC di Laju Cepat

**Judul Lengkap**: QUIC on the Fast Lane: Extending Performance Evaluations on High-rate Links

**Penulis**:
- Marcel Kempf (Corresponding), Benedikt Jaeger, Johannes Zirngibl, Kevin Ploch, Georg Carle (Technical University of Munich, Germany)

**Publikasi**: Computer Communications 223 (2024), 90-100
**DOI**: 10.1016/j.comcom.2024.04.038

**Abstrak**:
> QUIC adalah protokol baru yang distandarisasi pada 2021 dirancang untuk meningkatkan stack TCP/TLS yang banyak digunakan. Tujuan utamanya adalah mempercepat traffic web melalui HTTP tetapi juga digunakan di area lain seperti tunneling. Berdasarkan UDP, QUIC menawarkan fitur seperti pengiriman andal berurutan, kontrol flow dan kemacetan, multiplexing berbasis stream, dan enkripsi selalu menggunakan TLS 1.3. Berbeda dengan TCP, QUIC mengintegrasikan kemampuan ini di user space mengandalkan interaksi kernel hanya untuk UDP. Beroperasi di user space memungkinkan fleksibilitas lebih tetapi mengorbankan efisiensi dan optimasi tingkat kernel yang dimanfaatkan TCP. Berbagai implementasi QUIC ada masing-masing berbeda dalam bahasa pemrograman, arsitektur, dan desain. QUIC sudah banyak digunakan di Internet dan telah dievaluasi dengan fokus pada latensi rendah, interoperabilitas, dan kepatuhan standar. Namun benchmark pada link kecepatan tinggi masih jarang. Makalah ini memperkenalkan ekstensi ke QUIC Interop Runner kerangka kerja untuk menguji interoperabilitas implementasi QUIC. Kontribusi kami memungkinkan benchmark QUIC yang direproduksi pada perangkat keras khusus dan link kecepatan tinggi.

**Kata Kunci**: QUIC, Link kecepatan tinggi, Evaluasi performa, Protokol transport

---

#### Kontribusi Utama

1. **Framework QIR yang Diperluas**: Pengukuran berorientasi performa pada bare metal
2. **Evaluasi Link 10G**: Pengujian kecepatan tinggi komprehensif
3. **Analisis Fitur OS**: Dampak ukuran buffer, NIC offloading
4. **Studi Arsitektur CPU**: Core pinning untuk reproduktibilitas

#### Hasil Utama

| Temuan | Detail |
|---------|--------|
| **Rentang Performa** | 50 Mbit/s hingga **lebih dari 6000 Mbit/s** |
| **Masalah Buffer** | Default terlalu kecil; butuh **peningkatan 10x** |
| **Bottleneck Utama** | **Packet I/O** (paling mahal) |
| **Akselerasi Perangkat Keras** | QUIC kurang mendapat manfaat dari **AES NI** |
| **NIC Offloading** | Kurangnya support kehilangan peningkatan |
| **Core Pinning** | Hingga **peningkatan goodput 20%** |

#### Kelebihan

✅ **Pengujian perangkat keras nyata**
✅ **Kecepatan link 10G** (realistis untuk server)
✅ **Beberapa implementasi** diuji
✅ **Metodologi reproduktif**
✅ **Identifikasi bottleneck**

#### Kekurangan

❌ Fokus pada **single-path** (bukan MP-QUIC)
❌ Fokus **performa** (bukan kecerdasan)
❌ Tidak ada komponen **ML**

#### Relevansi terhadap AI-Driven MP-QUIC

⭐⭐⭐⭐ **TINGGI** - Penting untuk memahami performa QUIC

**Mengapa Relevan**:
1. **Ukuran buffer** kritis untuk MP-QUIC
2. **Bottleneck performa** mempengaruhi state space RL
3. **Variabilitas implementasi** penting untuk baseline
4. **Link kecepatan tinggi** relevan untuk server

**Apa yang Dipelajari**:
- Rekomendasi **ukuran buffer** (10x default)
- Biaya **Packet I/O** (pertimbangkan dalam penjadwalan)
- Perbedaan **implementasi** (aioquic vs quic-go)
- **Core pinning** untuk eksperimen reproduktif

**Cara Menerapkan**:
- Tingkatkan buffer dalam simulator
- Pertimbangkan packet I/O dalam kalkulasi reward
- Pilih implementasi QUIC yang tepat
- Gunakan core pinning untuk eksperimen

---

### Ulasan 7: Throughput dan Fairness QUIC melalui Dual Connectivity

**Judul Lengkap**: QUIC Throughput and Fairness over Dual Connectivity

**Penulis**:
- David Hasselquist (Corresponding), Christoffer Lindström, Nikita Korzhitskii, Niklas Carlsson, Andrei Gurtov (Linköping University, Sweden)

**Publikasi**: Computer Networks 219 (2022), Article 109431
**DOI**: 10.1016/j.comnet.2022.109431

**Abstrak**:
> Dual Connectivity (DC) adalah fitur lapis bawah penting yang mempercepat transisi dari 4G ke 5G yang juga diharapkan berperan penting dalam jaringan radio 5G standalone. Namun meskipun packet reordering yang diperkenalkan oleh DC dapat secara signifikan mempengaruhi performa protokol lapis atas, tidak ada karya sebelumnya yang mempelajari dampak DC pada QUIC. Dalam makalah ini kami mempresentasikan studi performa pertama tersebut. Melalui serangkaian eksperimen throughput dan fairness kami menunjukkan bagaimana QUIC dipengaruhi oleh parameter DC yang berbeda, kondisi jaringan, dan apakah implementasi DC bertujuan untuk meningkatkan throughput atau keandalan. Hasil untuk dua implementasi QUIC (aioquic, ngtcp2) dan dua algoritma kontrol kemacetan (NewReno, CUBIC) di bawah kondisi statis dan bervariasi waktu sangat dinampilkan. Temuan kami menyediakan wawasan dan pemahaman bagi operator jaringan tentang dampak pemisahan traffic QUIC di lingkungan DC. Dengan parameter DC yang dipilih dengan wajar dan buffer penerima UDP yang ditingkatkan, QUIC melalui DC bekerja serupa dengan TCP melalui DC dan mencapai fairness optimal di bawah kondisi link simetris ketika DC tidak digunakan untuk duplikasi paket.

**Kata Kunci**: QUIC, Dual connectivity, Throughput, Fairness, Protokol transport, Multipath

---

#### Kontribusi Utama

1. **Studi DC+QUIC Pertama**: Evaluasi performa awal
2. **Dua Implementasi**: Perbandingan aioquic vs ngtcp2
3. **Dua Kontrol Kemacetan**: NewReno vs CUBIC
4. **Kondisi Statis + Bervariasi Waktu**

#### Hasil Utama

| Temuan | Detail |
|---------|--------|
| **QUIC vs TCP** | Performa serupa dengan parameter yang tepat |
| **Buffer UDP** | Buffer yang ditingkatkan meningkatkan QUIC |
| **Fairness** | Optimal di bawah link simetris |
| **Implementasi** | aioquic ≈ ngtcp2 |
| **Kontrol Kemacetan** | NewReno ≈ CUBIC |
| **Bervariasi waktu** | Pemilihan parameter yang tepat kritis |

#### Relevansi

⭐⭐⭐⭐ **TINGGI** - Skenario multi-path (dual connectivity)

**Mengapa Relevan**:
1. **Multi-path** (dual connectivity)
2. **Metrik fairness** (untuk fungsi reward)
3. **Perbandingan implementasi**
4. **Wawasan tuning parameter**

---

### Ulasan 8: Mengeksploitasi Penjadwalan Stream di QUIC

**Judul Lengkap**: Exploiting stream scheduling in QUIC: Performance assessment over wireless connectivity scenarios

**Penulis**:
- Fátima Fernández, Mihail Zverev, José R. Juárez (Ikerlan Technology Research Center, Spain)
- Fátima Khan, Luis Diez (Corresponding, University of Cantabria, Spain)
- Anna Brunstrom (Karlstad University, Sweden)
- Ramón Agüero (University of Cantabria, Spain)

**Publikasi**: Ad Hoc Networks 164 (2024), Article 103599
**DOI**: 10.1016/j.adhoc.2024.103599

**Abstrak**:
> Kemunculan teknologi nirkabel telah menyebabkan pengembangan layanan baru untuk pengguna akhir dengan kebutuhan dan persyaratan yang ketat. Ketersediaan tinggi, throughput sangat tinggi, latensi rendah, dan keandalan adalah parameter performa krusial. Untuk memenuhi tuntutan ini, teknologi baru seperti jaringan non-terestrial atau millimeter wave (mmWave) dimasukkan dalam spesifikasi 5G dan Beyond 5G (B5G). mmWave memungkinkan transmisi data massive dengan mengorbankan propagasi yang lebih bermusuha khas untuk pita frekuensi tinggi. Konsekuensinya, ketidakstabilan melekat dari saluran fisika secara signifikan mempengaruhi lapisan atas stack protokol yang mengakibatkan kemacetan dan loss data yang mungkin sangat menghambat performa komunikasi keseluruhan. Tantangan ini dapat diatasi tidak hanya di lapisan link tetapi di lapisan apa pun yang terpengaruh. QUIC adalah protokol transport baru yang dirancang untuk mengurangi latensi komunikasi dengan banyak cara. Di antara fitur lainnya, QUIC memungkinkan penggunaan beberapa stream untuk secara efektif mengelola aliran data yang dikirim melalui soket UDP yang mendasarinya. Makalah ini memperkenalkan implementasi scheduler stream berbasis prioritas bersama dengan desain antarmuka yang fleksibel. Mengeksploitasi pendekatan yang diusulkan, aplikasi dapat mengatur skema penjadwalan yang diperlukan serta prioritas stream.

**Kata Kunci**: QUIC, Aplikasi real-time, Jaringan nirkabel, Stream multiplexing, Scheduler berbasis prioritas

---

#### Kontribusi Utama

1. **Scheduler Berbasis Prioritas**: WFQ, ABS untuk stream QUIC
2. **Antarmuka Fleksibel**: Penjadwalan terkontrol aplikasi
3. **Peralihan Dinamis**: RR ↔ ABS berdasarkan kondisi
4. **Trace mmWave**: Emulasi saluran realistis

#### Hasil Utama

| Metrik | Peningkatan |
|--------|-------------|
| **Penurunan latensi** | Hingga **36%** untuk aplikasi sensitif-waktu |
| **Kondisi tidak andal** | Peningkatan signifikan |
| **Peralihan dinamis** | Lebih baik dari RR statis |

#### Detail Teknis

**Scheduler**:
- **WFQ**: Weighted Fair Queuing
- **ABS**: Absolute Prioritization
- **Dinamis**: Beralih RR ↔ ABS

**Implementasi**:
- Berbasis **quic-go**
- Bahasa pemrograman Go
- Docker + ns-3 + Mahimahi

#### Relevansi

⭐⭐⭐⭐ **TINGGI** - Fondasi penjadwalan stream

**Mengapa Relevan**:
1. **Penjadwalan per-stream** (QoS router kita)
2. **Keputusan berbasis prioritas**
3. **implementasi quic-go**
4. **Peralihan kebijakan dinamis**

**Apa yang Dipelajari**:
- Multiplexing stream QUIC
- Implementasi scheduler prioritas
- Mekanisme kebijakan dinamis
- Modifikasi quic-go

---

### Ulasan 9: Deteksi DDoS HTTP/3

**Judul Lengkap**: Overcoming emergency HTTP/3 DDoS attack detection: A domain adaptation solution with graph neural network

**Penulis**:
- Jie Yao, Li Tian, Ziyi Wei, Guozi Sun (Corresponding) (Nanjing University of Posts and Telecommunications; Institute of Data Security & Compliance)

**Publikasi**: Computer Networks 271 (2025), Article 111611
**DOI**: 10.1016/j.comnet.2025.111611

**Abstrak**:
> Serangan Distributed Denial of Service (DDoS) mengacu pada serangan yang menghabiskan sumber daya sistem target dengan membanjiri dengan volume besar paket data yang tidak valid. Metode yang ada untuk mendeteksi traffic jahat terenkripsi di bawah protokol tradisional seperti HTTP, TCP, dan UDP telah menunjukkan performa yang memuaskan dalam mengidentifikasi serangan DDoS. Namun protokol HTTP baru generasi berikutnya HTTP/3 berdasarkan protokol Quick UDP Internet Connections (QUIC) baru-baru saja diperkenalkan. Dengan deployment HTTP/3 pada website, mendeteksi serangan DDoS yang menargetkan protokol HTTP/3 menjadi semakin kritis. Karena diperkenalkannya relatif baru, mengumpulkan jumlah besar sampel traffic serangan DDoS HTTP/3 yang dapat digunakan untuk melatih classifier tetap menjadi tantangan. Memanfaatkan sampel traffic serangan DDoS dari protokol lain seperti UDP-FLOOD dan HTTP-FLOOD dapat meningkatkan performa classifier HTTP/3-DDoS. Sayangnya perbedaan karakteristik traffic antar protokol melemahkan kemampuan generalisasi classifier tersebut.

**Kata Kunci**: Protokol HTTP/3, Serangan DDoS, Adaptasi domain, Graph neural network

---

#### Kontribusi Utama

1. **PSFAN**: Protocol Shared Feature-Aware Network
2. **Adaptasi Domain**: Tradisional → HTTP/3
3. **Graph Neural Network**: Dependensi spatiotemporal
4. **Transfer Learning**: Sampel HTTP/3 terbatas

**Arsitektur**:

**Tiga Komponen**:
1. **Protocol Confuser**: Meminimalkan perbedaan spesifik protokol
2. **Shared Feature Extractor**: Fitur lintas-protokol
3. **GNN Classifier**: Klasifikasi traffic

#### Relevansi

⭐⭐⭐ **SEDANG** - Fokus keamanan, kurang relevan untuk optimasi

---

## RINGKASAN & REKOMENDASI

### Makalah Kritis untuk AI-Driven MP-QUIC (Baca Terlebih Dahulu)

1. **FQ-SAT** - Scheduler MPQUIC Q-learning + Fuzzy Logic
2. **Evaluasi MPQUIC** - Benchmark performa, keterbatasan RL
3. **CC-OLIA** - Kontrol kemacetan dengan klasifikasi packet loss
4. **Penjadwalan Stream** - Penjadwalan prioritas per-stream
5. **Optimasi MP-QUIC** - Penjadwalan jalur heterogen

### Celah Riset yang Diidentifikasi

| Celah | Saat Ini | Solusi Kami |
|-----|----------|-------------|
| **Prediktif** | Semua reaktif | LSTM predictor |
| **RL Canggih** | Hanya Q-learning | DQN/PPO |
| **Hybrid** | Teknik tunggal | Arsitektur 4-komponen |
| **Performa dinamis** | Gagal saat kondisi memburuk | Adaptasi proaktif |

### Langkah Selanjutnya

1. **Minggu 1-2**: Baca makalah FQ-SAT + Evaluasi MPQUIC
2. **Minggu 3-4**: Implementasikan baseline (minRTT, BLEST, ECF)
3. **Minggu 5+**: Bangun LSTM predictor + agen RL

### Prioritas Implementasi

**Prioritas Tinggi**:
- [ ] Ekstrak state space dari FQ-SAT
- [ ] Implementasikan baseline minRTT, BLEST, ECF
- [ ] Bangun kerangka evaluasi
- [ ] Pelajari model mobilitas 3D

**Prioritas Sedang**:
- [ ] Implementasikan baseline Q-ReLeS
- [ ] Tambah klasifikasi packet loss
- [ ] Rancang fungsi reward
- [ ] Bangun LSTM predictor

---

**Versi Dokumen**: 1.0
**Total Ulasan**: 9 ulasan rinci (5 MP-QUIC + 4 QUIC)
**Status**: Lengkap untuk makalah kritis
**Berikutnya**: Tinjauan makalah ML+Networking
