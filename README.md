# Segel

[![Ask ChatGPT](https://img.shields.io/badge/Ask-ChatGPT-10a37f)](https://chatgpt.com/?q=Jelaskan%20repositori%20GitHub%20https%3A%2F%2Fgithub.com%2Fputra10%2Fsegel-uov%20dan%20cara%20kerja%20UOV%20di%20dalamnya)
[![Ask Claude](https://img.shields.io/badge/Ask-Claude-d97757)](https://claude.ai/new?q=Jelaskan%20repositori%20GitHub%20https%3A%2F%2Fgithub.com%2Fputra10%2Fsegel-uov%20dan%20cara%20kerja%20UOV%20di%20dalamnya)
[![Ask Gemini](https://img.shields.io/badge/Ask-Gemini-4285F4)](https://gemini.google.com/new?q=Jelaskan%20repositori%20GitHub%20https%3A%2F%2Fgithub.com%2Fputra10%2Fsegel-uov%20dan%20cara%20kerja%20UOV%20di%20dalamnya)

Situs untuk menandatangani dan memeriksa dokumen dengan skema tanda tangan UOV (Unbalanced Oil and Vinegar).
Proyek Pemodelan Matematika, Kelompok 3B, Departemen Matematika FMIPA UI, 2026.

Ubah satu huruf di dokumen yang sudah disegel, dan verifikasinya gagal.

README ini menjelaskan tiga hal: alur pemakaian situs, susunan kodenya, dan cara skema UOV dari Presentasi II diterjemahkan menjadi kode di `js/uov.mjs`.

## Daftar isi

1. [Halaman](#halaman)
2. [Alur pemakaian](#alur-pemakaian)
3. [Arsitektur kode](#arsitektur-kode)
4. [Cara UOV bekerja di kode ini](#cara-uov-bekerja-di-kode-ini)
5. [Dari dokumen ke pesan M](#dari-dokumen-ke-pesan-m)
6. [Arsip Supabase](#arsip-supabase)
7. [Menjalankan dan menguji](#menjalankan-dan-menguji)
8. [Desain dan foto](#desain-dan-foto)
9. [Struktur berkas](#struktur-berkas)
10. [Batasan](#batasan)

## Halaman

| Nama di menu | Alamat | Isi |
|---|---|---|
| Beranda | `/` | Cap titik yang ditandatangani UOV secara langsung, analogi cap lilin (foto museum), tabel P = F ∘ T, bagan alur, dan tanya jawab |
| Tanda tangani | `/tandatangani/` | Isi nama dan NIK, pilih dokumen, segel. Pasangan kunci baru dibuat otomatis untuk setiap dokumen |
| Periksa | `/verifikasi/` | Periksa dokumen yang diterima: DOCX/PDF bertanda tangan, paket `.json`, atau tautan QR |
| Cara kerja | `/cara-kerja/` | Skema yang sama dengan angka kecil di 𝔽₇, supaya setiap langkah bisa diikuti |
| Tentang | `/about/` | Tim, perjalanan proyek, dan rujukan |

Alamat `/tandatangani/`, `/verifikasi/`, dan `/about/` sengaja tidak mengikuti nama menu, karena QR di dokumen yang sudah ditandatangani menunjuk ke `/verifikasi/`. Mengganti alamat akan membuat QR lama tidak bisa dibuka.

Saat halaman Periksa dibuka dari QR, bagian atasnya langsung menampilkan kartu dokumen: nama file, nama penanda tangan, tanggal, ukuran, dan status SAH dari tanda tangan UOV. Semua data itu diambil dari manifest yang ditandatangani, jadi dokumennya tidak perlu disimpan di mana pun. Di ponsel, halaman masuk mode ringkas supaya kartu dan tempat menaruh salinan dokumen terlihat dalam satu layar tanpa digulir.

## Alur pemakaian

Bagan ini sama bentuknya dengan bagan di laporan, disesuaikan dengan perilaku situs sekarang.

```mermaid
flowchart TD
    A([Buka situs]) --> B{Apa yang ingin<br/>dilakukan?}
    B -->|Tanda tangani| D[Isi nama dan NIK]
    B -->|Periksa| L{Apa yang<br/>diterima?}

    D --> F["Pilih dokumen<br/>(PDF: atur posisi QR di<br/>pratinjau halaman)"]
    F --> G["Klik Segel dokumen.<br/>Pasangan kunci UOV baru<br/>dibuat, dipakai sekali,<br/>lalu kunci privatnya dihapus"]
    G --> G2["NIK diubah jadi<br/>NIK tersamar dan<br/>bukti Argon2, NIK<br/>lengkap dibuang"]
    G2 --> H{Jenis<br/>dokumen}
    H -->|DOCX,<br/>opsi QR aktif| I["Unduh DOCX bertanda<br/>tangan. Cap footer + QR +<br/>bukti UOV di dalam berkas,<br/>bukti dikunci dengan k lalu<br/>disimpan ke arsip"]
    H -->|PDF,<br/>opsi aktif| J["Unduh PDF bertanda<br/>tangan. Cap footer + QR +<br/>bukti UOV di dalam berkas,<br/>bukti dikunci dengan k lalu<br/>disimpan ke arsip"]
    H -->|Berkas lain, atau<br/>opsi dimatikan| K["Unduh paket tanda<br/>tangan (.json), bagikan<br/>bersama dokumen asli"]
    K --> K2["Opsional: Simpan bukti<br/>ke arsip dan buat QR"]

    L -->|DOCX/PDF<br/>dari Segel| M["Taruh berkasnya.<br/>Bukti tertanam dibaca<br/>otomatis (jika terhapus editor,<br/>diambil lewat tautan QR)"]
    L -->|Dokumen +<br/>paket .json| N["Buka Opsi lanjutan,<br/>impor paket, lalu taruh<br/>dokumen aslinya"]
    L -->|HP Android,<br/>Segel terpasang| S["Buka file, ketuk<br/>Bagikan, pilih Segel.<br/>File langsung diperiksa"]
    L -->|QR| R1["Pindai atau klik QR.<br/>Bukti dibuka dengan k<br/>dari QR, kunci publik<br/>diambil dari arsip dan<br/>dicocokkan sidik jarinya"]
    R1 --> R3["Kartu SAH: nama penanda<br/>tangan dan waktu"]
    R3 --> R2["Untuk memastikan salinan<br/>tidak berubah, taruh<br/>file yang dipegang"]
    M --> P["Lihat hasil: Sah (rentang<br/>waktu utuh di zona waktu<br/>perangkat), atau Ditolak<br/>karena ada perubahan"]
    N --> P
    S --> P
    R2 --> P
```

Kalau bagan di atas tidak tampil, buka versi gambarnya: [docs/alur.png](docs/alur.png).

Catatan untuk jalur QR: QR hanya muat sekitar 3 KB, sedangkan kunci publik UOV 412 KB. Karena itu QR berisi ID arsip dan kunci dokumen k (dan σ pada QR di layar; QR di dalam PDF dan DOCX cukup memuat ID arsip dan k). Bukti di arsip dibuka dengan k, lalu kunci publiknya diambil dari arsip. Kalau arsip tidak bisa dihubungi, penerima bisa memuat file kunci publik lewat Opsi lanjutan.

### Bagikan ke Segel (Android)

Browser tidak bisa membaca file di HP tanpa dipilih pengguna, jadi klik QR tidak bisa membawa file yang sedang dibuka. Jalan pintasnya adalah memasang Segel sebagai aplikasi: buka situs di Chrome Android, lalu pilih Pasang aplikasi atau tombol "Pasang Segel" di halaman Periksa. Setelah itu, buka PDF/DOCX bertanda tangan di aplikasi apa pun, ketuk Bagikan, lalu pilih Segel. File itu langsung diperiksa tanpa perlu memilih file.

Cara kerjanya: `manifest.webmanifest` mendaftarkan `share_target`. Android mengirim file sebagai POST ke `verifikasi/terima`, dan `sw.js` (service worker) menangkap POST itu, karena situsnya statis. File dititipkan di Cache Storage di HP, lalu halaman Periksa dibuka dan membacanya. File tidak pernah dikirim ke server. Di laptop (Chrome/Edge), `file_handlers` memberi menu "Buka dengan Segel". iPhone belum mendukung keduanya, jadi di sana file tetap dipilih manual.

## Arsitektur kode

Situsnya statis: HTML, CSS, dan modul JavaScript tanpa proses build. Semua perhitungan UOV berjalan di perangkat pengguna. Satu-satunya layanan luar adalah arsip di Supabase, dan arsip itu hanya menyimpan bukti dan kunci publik, bukan dokumen.

```mermaid
flowchart TD
    subgraph Halaman
        direction LR
        H1["Beranda<br/>index.html"]
        H2["Tanda tangani<br/>tandatangani/"]
        H3["Periksa<br/>verifikasi/"]
        H4["Cara kerja<br/>cara-kerja/"]
        H5["Tentang<br/>about/"]
    end

    SH["shell.mjs + titik.mjs<br/>kepala, kaki, menu, tema,<br/>waktu lokal, cap titik"]
    KE["kerja.mjs<br/>Web Worker"]
    TY["uov-toy.mjs<br/>UOV kecil di F7"]
    AR["arsip.mjs<br/>klien arsip"]
    UV["uov.mjs<br/>UOV atas GF(16):<br/>generateKeyPair, sign, verify"]
    A2["argon2.mjs<br/>bukti NIK (Argon2id)"]

    subgraph Bukti["Lapisan bukti"]
        DX["docx.mjs<br/>cap footer, tag [QR],<br/>bukti + ekstraksi tautan"]
        PD["pdf.mjs<br/>cap footer (TNR / PJS),<br/>posisi QR, bukti + ekstraksi tautan"]
        PR["protocol.mjs<br/>manifest, cek, token QR,<br/>NIK tersamar"]
        DX --> PR
        PD --> PR
    end

    AS["font/ + ikon/<br/>Plus Jakarta Sans, logo Segel"]
    SB[("Supabase<br/>segel_arsip: manifest<br/>terkunci dengan k<br/>segel/kunci: kunci publik")]
    CDN["CDN (cdnjs + jsDelivr)<br/>JSZip, pdf-lib, fontkit,<br/>pdf.js, qrcode-generator"]

    Halaman --> SH
    H1 --> KE
    H2 --> KE
    H4 --> TY
    H2 --> Bukti
    H3 --> Bukti
    H2 --> AR
    H3 --> AR
    KE --> UV
    PR --> UV
    PR --> A2
    AR --> SB
    PD --> AS
    DX --> AS
    Bukti -.-> CDN
    H2 -.-> CDN
```

Kalau bagan di atas tidak tampil, buka versi gambarnya: [docs/arsitektur.png](docs/arsitektur.png).

Pembagian tugasnya:

- `uov.mjs` adalah satu-satunya tempat matematika UOV yang sebenarnya. Isinya `generateKeyPair`, `sign`, dan `verify`. Modul ini tidak tahu apa-apa soal dokumen, QR, atau tampilan.
- `protocol.mjs` mengubah dokumen menjadi pesan M yang ditandatangani (manifest), lalu memeriksa hasilnya.
- `kerja.mjs` menjalankan `uov.mjs` di Web Worker. Membuat kunci butuh waktu, dan worker mencegah halaman macet selama itu.
- `docx.mjs` dan `pdf.mjs` menyematkan cap ringkas berlogo Segel, QR, dan bukti ke dalam berkas, serta memulihkan tautan QR arsip (`cariTautanDocx`, `cariTautanPdf`) jika berkas ditulis ulang oleh editor luar, sehingga DOCX/PDF bertanda tangan tetap terverifikasi atau terdeteksi perubahannya.
- `uov-toy.mjs` adalah UOV yang sama dengan angka kecil (𝔽₇, 6 variabel) untuk halaman Cara kerja.

## Cara UOV bekerja di kode ini

Bagian ini mengikuti urutan Presentasi II: KeyGen, Sign, Verify. Notasinya juga sama.

### Parameter

| Notasi di slide | Nilai di kode | Nama di `uov.mjs` |
|---|---|---|
| q (ukuran lapangan) | 16, lapangan GF(16) | tabel `mul` dan `inverse` |
| n (jumlah variabel) | 160 | `N` |
| v (vinegar) | 96 | `V` |
| m (persamaan = jumlah oil) | 64 | `O` |
| ukuran pk | 412.160 byte | `PK_BYTES` |
| ukuran sk | 348.672 byte | `SK_BYTES` |
| ukuran σ | 96 byte | `SIG_BYTES` |

Ini set parameter tingkat 1 NIST dari spesifikasi UOV, yaitu varian "uov-Is" (GF(16)). Teks `Ip` di nama algoritma `Segel-UOV-Ip-GF16-SHA256-v1` dipertahankan supaya dokumen lama tetap bisa diperiksa.

### Lapangan GF(16)

Setiap angka di skema ini adalah elemen GF(16): bilangan 0 sampai 15, dianggap sebagai polinomial berderajat paling tinggi 3 dengan koefisien 0 atau 1. Contohnya $11 = 1011_2 = x^3 + x + 1$.

- Penjumlahan adalah XOR (`^`). Karena 1 + 1 = 0 di sini, pengurangan sama dengan penjumlahan.
- Perkalian adalah perkalian polinomial yang dikurangi modulo $x^4 + x + 1$. Semua 16 × 16 hasilnya dihitung sekali di awal dan disimpan di tabel `mul`, jadi `a · b` cukup dibaca sebagai `mul[(a << 4) | b]`.
- `inverse[a]` adalah b dengan a · b = 1. Tabel ini dipakai saat eliminasi Gauss.

Dua elemen GF(16) disimpan dalam satu byte (fungsi `pack` dan `unpack`), karena itu ukuran kunci dibagi dua.

### KeyGen: membentuk sk = (F, T) dan pk = P

Fungsi: `generateKeyPair()`.

Variabel dibagi dua: x = (v, o), dengan v berisi 96 variabel vinegar dan o berisi 64 variabel oil.

1. Pilih F, peta kuadratik rahasia. F terdiri dari 64 persamaan. Persamaan ke-k punya dua blok:
   - Q (vinegar × vinegar): 96 × 96, hanya segitiga atas yang disimpan, yaitu $96 \cdot 97 / 2 = 4656$ koefisien;
   - B (vinegar × oil): 96 × 64 = 6.144 koefisien.

   Blok oil × oil tidak ada sama sekali, jadi tidak perlu disimpan. Inilah struktur rahasia UOV:

   $`F_k(v, o) = v^{\top} Q_k\, v + v^{\top} B_k\, o`$

2. Pilih T, transformasi linear rahasia yang bisa dibalik. Di kode, T disimpan sebagai satu matriks A berukuran 96 × 64:

   $`T(v, o) = (v + A\,o,\; o)`$

   Bentuk ini sama dengan matriks di slide:

   $`T = \begin{bmatrix} I & A \\ 0 & I \end{bmatrix}, \qquad T^{-1} = \begin{bmatrix} I & -A \\ 0 & I \end{bmatrix}`$

   Di GF(16), $-A = A$, jadi $T^{-1} = T$, dan kode memakai rumus yang sama untuk keduanya.
3. Bentuk $P = F \circ T$, yaitu $P(x) = F(T(x))$. Kode tidak mengalikan matriks besar secara langsung. Kode langsung menghitung tiga blok $P_k$ dengan mengganti $v$ dengan $v + A o$ di $F_k$:
   - blok vinegar × vinegar: $Q$
   - blok vinegar × oil: $B + (Q + Q^{\top}) A$ (variabel `D`)
   - blok oil × oil: $A^{\top}(Q A + B)$ (variabel `E`), lalu "dilipat" ke segitiga atas: koefisien $x_a x_b$ untuk $a < b$ adalah $E_{ab} + E_{ba}$.

   Hasilnya 64 matriks segitiga atas berukuran 160 × 160, masing-masing $160 \cdot 161 / 2 = 12880$ koefisien. Itulah kunci publik: $64 \cdot 12880 / 2 = 412160$ byte.

   Blok oil × oil di P sekarang terisi. Struktur kosong di F tersembunyi, dan Cara kerja menunjukkannya dengan angka kecil ("3 dari 3 suku oil × oil terisi").
4. Simpan sk = (A, F) dan bagikan pk = P. Setelah itu salinan A dan F di memori ditimpa nol.

### Hash: dari pesan M ke target t

Fungsi: `target(message, salt)`.

```math
t = \text{SHA-256}(\text{domain} \,\Vert\, M \,\Vert\, \text{salt})
```

Hasil SHA-256 adalah 32 byte = 64 nibble (potongan 4 bit), dan tiap nibble adalah satu elemen GF(16). Jadi $t \in \mathrm{GF}(16)^{64}$, satu nilai untuk tiap persamaan.

- `domain` adalah teks tetap `SEGEL-UOV-160-64-GF16-SHA256-v1`, supaya hash ini tidak bisa tertukar dengan hash untuk keperluan lain.
- `salt` adalah 16 byte acak yang dibuat setiap kali menandatangani. Akibatnya dokumen yang sama menghasilkan σ berbeda setiap kali disegel. Salt ini detail implementasi dari spesifikasi UOV dan tidak dibahas di slide.

### Sign: mencari σ dengan P(σ) = t

Fungsi: `sign(message, secretKey)`.

1. Hitung t = Hash(M) seperti di atas.
2. Pilih 96 nilai vinegar secara acak (`vin`).
3. Masukkan vinegar ke F. Karena F tidak punya suku oil × oil, setiap persamaan menjadi linear terhadap oil:

   $`\displaystyle F_k(\mathrm{vin}, o) = c_k + \sum_{j} L_{kj}\, o_j`$

   dengan $c_k = \mathrm{vin}^{\top} Q_k \mathrm{vin}$ (konstanta) dan $L_{kj} = \sum_i (B_k)_{ij} \mathrm{vin}_i$. Persamaan yang harus dipenuhi menjadi

   $`L\,o = t - c,`$

   yaitu 64 persamaan linear dengan 64 variabel oil.
4. Selesaikan dengan eliminasi Gauss-Jordan di GF(16) (fungsi `solve`). Kalau matriks L singular, kembali ke langkah 2 dengan vinegar baru. Kode mencoba paling banyak 256 kali. Dalam praktik biasanya langsung berhasil.
5. Gabungkan u = (vin, o). Sekarang F(u) = t.
6. Hitung $\sigma = T^{-1}(u)$. Karena $T^{-1} = T$, cukup tambahkan $A o$ ke bagian vinegar. Lalu

   $`P(\sigma) = F\big(T(T^{-1}(u))\big) = F(u) = t.`$

7. Tanda tangan = σ (160 elemen = 80 byte) + salt (16 byte) = 96 byte.

Hanya pemegang A dan F yang bisa melakukan langkah 3, karena tanpa F persamaannya tetap kuadratik.

### Verify: memeriksa t′ = t

Fungsi: `verify(message, signature, publicKey)`.

1. Pisahkan σ dan salt dari tanda tangan.
2. Hitung t = Hash(M) dengan salt itu.
3. Hitung $t' = P(\sigma)$, yaitu untuk tiap persamaan $k$:

   $`\displaystyle t'_k = \sum_{i \le j} (P_k)_{ij}\, \sigma_i\, \sigma_j`$

4. Tanda tangan sah jika $t' = t$ di ke-64 persamaan.

Verify hanya memakai kunci publik P. Kunci privat tidak diperlukan.

### Kenapa ini diyakini aman

Penyerang hanya melihat P. Untuk memalsukan σ tanpa F dan T, ia harus menyelesaikan 64 persamaan kuadratik dengan 160 variabel di GF(16). Itu masalah MQ, yang diyakini sulit, juga untuk komputer kuantum. Mencari F dan T kembali dari P juga diyakini sulit. Ruang pencarian σ secara paksa adalah $16^{160} \approx 10^{192}$.

### Versi kecil untuk Cara kerja

`js/uov-toy.mjs` menjalankan langkah yang sama dengan parameter kecil supaya setiap angka bisa ditampilkan:

| | Versi nyata (`uov.mjs`) | Versi kecil (`uov-toy.mjs`) |
|---|---|---|
| Lapangan | GF(16) | 𝔽₇ (sisa bagi 7) |
| n, v, m | 160, 96, 64 | 6, 4, 2 |
| $T^{-1}$ | sama dengan $T$ | $`\begin{bmatrix} I & -A \\ 0 & I \end{bmatrix}`$ |
| Menyelesaikan oil | eliminasi Gauss 64 × 64 | sistem 2 × 2 dengan determinan |
| Hash | SHA-256 → 64 nibble | SHA-256 → dua bilangan 16 bit mod 7 |

Dengan $7^6 = 117649$ kandidat σ, versi kecil bisa dipecahkan dengan mencoba semuanya. Tombol "Coba bobol contoh 𝔽₇ ini" di Cara kerja melakukan hal itu.

## Dari dokumen ke pesan M

UOV tidak menandatangani berkas mentah. `protocol.mjs` lebih dulu menyusun manifest:

```json
{ "v": 3, "alg": "Segel-UOV-Ip-GF16-SHA256-v1", "name": "e1:<nama file terenkripsi>", "size": 12345,
  "sha256": "<SHA-256 isi dokumen>", "signer": "e1:<identitas terenkripsi>", "at": "<waktu>", "key": "<sidik jari kunci publik>" }
```

Manifest ditulis dengan urutan kunci yang tetap (fungsi `canonical`), dan byte hasilnya adalah pesan M yang masuk ke `uov.sign`. Karena itu identitas penanda tangan, waktu, dan sidik jari kunci ikut terkunci. Mengubah salah satunya membuat t berubah dan P(σ) ≠ t.

### Nama dan NIK penanda tangan

NIK lengkap tidak pernah disimpan, baik di file, QR, maupun arsip. Saat menyegel, browser mengubahnya menjadi dua hal:

- **NIK tersamar** dengan posisi tetap `*PK* *C** ***Y ***S`:
  - `P` angka kedua kode provinsi
  - `K` angka pertama kode kota/kabupaten
  - `C` angka kedua kode kecamatan
  - `Y` angka terakhir tahun lahir
  - `S` angka terakhir nomor urut

  Tanggal, bulan, dan jenis kelamin (tanggal lahir perempuan ditambah 40) tidak pernah tampil. Posisinya sama di semua dokumen, sehingga mengumpulkan banyak dokumen dari orang yang sama tidak membuka angka lain.
- **Bukti NIK**: sidik jari Argon2id dari NIK lengkap, dijelaskan di bagian berikut.

Isian `signer` di manifest v3 berisi `{ nama, nik (tersamar), bukti: { kdf, salt, hash } }`. Halaman Periksa menampilkan nama dan NIK tersamar.

### Bukti NIK dengan Argon2

**Masalahnya.** NIK tersamar tidak unik: lima angka yang sama dimiliki banyak orang. Untuk sengketa ("benarkah dokumen ini ditandatangani dengan NIK saya?"), perlu sesuatu yang hanya cocok dengan satu NIK, tanpa menyimpan NIK itu sendiri. Itulah gunanya sidik jari (hash) dari NIK lengkap.

**Kenapa bukan SHA-256 biasa.** Hash biasa memang tidak bisa dibalik, tetapi NIK bisa *ditebak*. Strukturnya sempit:

| Bagian NIK | Kemungkinan |
|---|---|
| Kode wilayah (provinsi, kota, kecamatan) | sekitar 7.000 |
| Tanggal lahir (termasuk +40 untuk perempuan) | sekitar 73.000 |
| Nomor urut | 1 sampai 9.999 |
| **Total** | **sekitar 5 × 10¹²** |

Lima angka yang tampil memotongnya menjadi sekitar 5 × 10⁷ calon. Penyerang cukup menghitung hash setiap calon dan membandingkannya. SHA-256 bisa dihitung miliaran kali per detik di GPU, jadi NIK ketemu dalam hitungan detik.

**Argon2id membuat setiap tebakan mahal.** Argon2 adalah fungsi hash yang sengaja dibuat lambat dan boros memori: setiap hitungan harus mengisi blok memori besar lalu membacanya ulang berkali-kali dalam urutan yang bergantung pada isinya. Argon2 memenangi Password Hashing Competition 2015 dan dibakukan di RFC 9106. Varian **id** menggabungkan Argon2i (tahan serangan side-channel) dan Argon2d (tahan GPU). Memori adalah penghambatnya: GPU punya ribuan inti, tetapi memori per inti kecil, jadi tidak bisa menjalankan banyak tebakan sekaligus.

Parameter di Segel (`ARGON` di `protocol.mjs`):

| Parameter | Nilai | Artinya |
|---|---|---|
| `memorySize` | 65.536 KiB (64 MB) | memori per hitungan |
| `iterations` | 3 | berapa kali memori itu dilewati |
| `parallelism` | 1 | satu jalur |
| `hashLength` | 32 byte | panjang sidik jari |
| salt | 16 byte acak | baru untuk setiap dokumen |

Satu hitungan butuh sekitar 0,3 detik di laptop. Label `kdf: "argon2id-m64-t3"` ikut disimpan, jadi parameternya bisa dinaikkan nanti tanpa merusak dokumen lama.

**Saat menandatangani** (`identitasBaru`):

1. Pengguna mengisi nama dan NIK lengkap.
2. Browser membuat salt acak 16 byte.
3. hash = Argon2id(NIK, salt) dengan parameter di atas.
4. Yang disimpan hanya `{ nama, nik tersamar, bukti: { kdf, salt, hash } }`. NIK lengkap dibuang.

**Saat sengketa** (`cocokNik`, kotak "Buktikan NIK penanda tangan" di halaman Periksa):

1. Seseorang memasukkan NIK lengkap.
2. Browser mengecek dulu apakah NIK itu cocok dengan pola tersamar. Kalau tidak, langsung "Tidak cocok".
3. Browser menghitung Argon2id(NIK, salt dari bukti).
4. Hasilnya sama dengan hash di bukti berarti "Cocok". NIK tidak dikirim ke mana pun.

**Kenapa salt baru untuk setiap dokumen.** NIK yang sama menghasilkan hash yang berbeda di setiap dokumen. Akibatnya dua dokumen dari orang yang sama tidak bisa dihubungkan lewat hash, dan penyerang tidak bisa menyiapkan satu tabel tebakan untuk semua dokumen sekaligus: setiap dokumen harus ditebak dari awal.

**Siapa yang bisa melihat bukti ini.** Bukti berada di dalam isian `signer`, yang dienkripsi dengan k (bagian berikut). Server tidak bisa melihatnya. Yang bisa hanya pemegang file atau QR.

**Batasnya.**

- Penyerang yang memegang file dan tidak tahu apa-apa tentang penanda tangan harus mencoba sekitar 5 × 10⁷ calon: berbulan-bulan sampai lebih dari setahun pada satu komputer.
- Penyerang yang sudah tahu wilayah dan tanggal lahir seseorang tinggal mencoba sekitar 1.000 nomor urut, jadi bisa memastikan dugaannya dalam belasan menit. Bukti ini membuat NIK orang asing sulit ditebak, tetapi tidak bisa menyembunyikan NIK dari orang yang sudah hampir tahu.
- Nama dan NIK diisi sendiri dan tidak dicocokkan dengan data kependudukan. Bukti ini hanya menunjukkan bahwa NIK yang dimasukkan sama dengan NIK yang dipakai saat menandatangani.

Argon2 di browser memakai hash-wasm 4.13.0 (MIT), disalin ke `js/argon2.mjs` supaya situs tidak bergantung pada CDN.

### Identitas dan nama file terenkripsi

Identitas penanda tangan dan nama file tidak disimpan sebagai teks biasa. Saat menyegel, situs membuat kunci acak k (128 bit) khusus untuk dokumen itu, lalu mengenkripsi keduanya dengan AES-GCM (fungsi `tutup` dan `buka` di `protocol.mjs`). Ciphertext inilah yang masuk ke manifest dan ikut ditandatangani.

k tidak pernah dikirim ke server. Kunci ini hanya ada di dua tempat:

- fragmen tautan QR (`#k=...`), yang tidak pernah dikirim browser ke server;
- bukti di dalam PDF/DOCX atau paket `.json`.

Jadi arsip hanya menyimpan ciphertext, sedangkan siapa pun yang memegang dokumen atau QR-nya bisa melihat nama dan NIK tersamar. Membuka ciphertext tanpa k tidak bisa, karena kuncinya acak 128 bit. Dokumen lama (manifest v1 dengan nama biasa, v2 dengan NIK terenkripsi) tetap bisa diperiksa.

### Kunci baru untuk setiap dokumen

Halaman Tanda tangani tidak menampilkan, mengimpor, atau mengunduh kunci privat. Setiap kali tombol Segel ditekan, worker (`kerja.mjs`) membuat pasangan kunci UOV baru dan memindahkannya (transfer, bukan salinan) ke halaman. Setelah σ jadi, kunci privat ditimpa nol. Hanya kunci publik yang keluar, ke dalam berkas dan ke arsip.

### Kenapa manifest, bukan hanya hash dokumen

Hash dokumen saja sudah cukup untuk mendeteksi isi yang diubah. Tetapi nama penanda tangan dan waktu tidak ada di dalam isi dokumen. Keduanya disimpan di samping σ, di paket `.json`, di dalam PDF/DOCX, atau di tautan QR. QR bukan pengaman: siapa pun bisa memindainya, mengubah nama di tautannya, lalu membuat QR baru dan menempelkannya ke dokumen.

| Yang diubah pemalsu | Kalau hanya Hash(dokumen) yang ditandatangani | Segel (manifest yang ditandatangani) |
|---|---|---|
| Isi dokumen | ditolak | ditolak |
| Nama atau waktu saja, dokumen tidak disentuh | **tetap sah**, karena hash dokumen tidak berubah | ditolak, karena Hash(manifest) berubah |

Rumusnya tetap sama dengan Presentasi II, yaitu t = Hash(M), σ = T⁻¹(u), dan P(σ) = t. Bedanya hanya M di sini adalah manifest, dan manifest itu memuat hash dokumen.

Sidik jari kunci = SHA-256 dari kunci publik.

Pemeriksaan (`check`) menghasilkan dua baris yang tampil di halaman Periksa:

| Baris | Diperiksa dengan |
|---|---|
| Tanda tangan UOV sah | `uov.verify(M, σ, pk)` dan sidik jari pk sama dengan `key` di manifest |
| Isi dokumen utuh | SHA-256 berkas yang diterima sama dengan `sha256` di manifest |

Kalau isi dokumen utuh dan tanda tangan sah, halaman Periksa menampilkan rentang waktu tidak ada perubahan dari waktu tanda tangan hingga waktu pemeriksaan dalam zona waktu perangkat pemeriksa (`waktuLokal` di `shell.mjs`, misalnya WIB, WITA, atau WIT). Kalau isi dokumen berubah, halaman Periksa menampilkan: "Tanda tangan ini tidak sah karena terdapat perubahan pada dokumen setelah ditandatangani, sehingga penanda tangan tidak memiliki tanggung jawab apa pun atas dokumen ini."

Untuk DOCX dan PDF, `sha256` di manifest dihitung sedikit berbeda, supaya bukti bisa disimpan di dalam berkas itu sendiri:

- DOCX (`docx.mjs`): menyematkan cap footer ringkas (logo Segel dan dua baris keterangan berfont Times New Roman) di akhir dokumen, serta mengganti placeholder `[QR]` atau `{{QR}}` di ruang tanda tangan dengan gambar QR klik-able (atau menaruh QR di sisi kanan footer jika placeholder tidak ada). Hash dihitung atas semua bagian paket DOCX (termasuk logo dan tabel cap), kecuali `customXml/segel-bukti.xml` dan `word/media/segel-qr.gif`. Jika editor DOCX menghapus `customXml/segel-bukti.xml` saat menyimpan ulang, `cariTautanDocx` mengambil tautan QR dari relasi/XML dokumen sehingga berkas editan tetap terdeteksi berubah.
- PDF (`pdf.mjs`): menyematkan cap footer ringkas di margin bawah halaman terakhir (logo vektor Segel dan dua baris keterangan dalam Times New Roman jika PDF dominan memakai Times, atau subset Plus Jakarta Sans jika memakai font lain seperti Arial/Helvetica; halaman baru hanya dibuat bila halaman terakhir diputar atau terlalu kecil) dan menggambar QR vektor klik-able pada koordinat yang dipilih di pratinjau halaman `/tandatangani/` (otomatis diarahkan ke atas nama penanda tangan lewat `pdf.js`, atau di kanan footer). Semua itu digambar sebelum `sha256` dihitung, lalu `/Type /SegelBukti` ditempel sebagai pembaruan inkremental. Jika editor PDF menulis ulang berkas sampai penanda komentar terhapus, `bacaPdf` dan `cariTautanPdf` (termasuk di dalam stream `/FlateDecode`) tetap menangkap buktinya sehingga halaman Periksa menolaknya.

Token QR berisi manifest dan σ, tanpa kunci publik. Kunci publik UOV (412.160 byte) jauh lebih besar dari kapasitas QR (sekitar 3 KB). Isinya juga tidak bisa dikompres, karena entropinya penuh, 4 bit per elemen GF(16). Karena itu QR memuat sidik jarinya, dan kunci publik diambil dari arsip lalu dicocokkan dengan sidik jari itu.

## Arsip Supabase

`js/arsip.mjs` menyimpan bukti supaya QR cukup memuat ID arsip (22 karakter acak, 128 bit).

- Tabel `segel_arsip`: ID, manifest yang seluruhnya dikunci dengan k (`{ key, e }`; server tidak bisa membaca nama, NIK, bukti NIK, waktu, maupun hash dokumen), σ, sidik jari kunci. Entri lama dengan manifest terbuka tetap terbaca. Karena k hanya ada di QR, ID arsip saja tidak cukup untuk membuka entri baru. Dokumennya tidak disimpan. Penerima selalu memakai salinan yang ia terima, sesuai langkah Verify di slide.
- Bucket `segel`: hanya folder `kunci/`, berisi kunci publik (satu berkas per sidik jari).
- Kunci publik yang diunduh dari arsip dicocokkan dengan sidik jari di manifest, jadi arsip tidak bisa menyelipkan kunci lain.

Aturan aksesnya ada di `supabase/segel.sql`. Dari situs, siapa pun hanya bisa menambah entri dan membaca satu entri lewat ID-nya. Menampilkan daftar entri, mengubah, atau menghapus entri tidak bisa dilakukan dari situs. Jalankan berkas itu sekali di SQL Editor Supabase. Menjalankannya ulang aman.

## Menjalankan dan menguji

```
python serve.py
```

Lalu buka http://localhost:5317. Server ini mematikan cache supaya perubahan langsung terlihat. Situsnya statis, jadi bisa di-deploy apa adanya ke Vercel atau GitHub Pages.

```
node test-segel.mjs   # UOV tingkat 1: sign, verify, berkas diubah, kunci lain, format bukti, token QR
node test-toy.mjs     # UOV kecil di F7: 300 pasangan kunci
```

## Desain dan foto

Tampilannya sengaja minimal: latar kertas, tinta biru-hitam, dan satu warna merah lak yang hanya dipakai untuk cap titik dan hal terpenting di tiap layar. Huruf judul Newsreader, isi IBM Plex Sans, dan angka teknis (hash, kunci, σ) IBM Plex Mono. Semua token warna ada di awal `css/segel.css`, termasuk versi gelapnya.

Cap titik (`js/titik.mjs`) digambar dengan kode di kanvas: ukuran tiap titik diambil dari σ, jadi bentuknya berbeda untuk setiap tanda tangan. Tidak ada gambar yang dibuat dengan generator gambar AI. Foto di `foto/` adalah foto benda museum dengan lisensi bebas:

| Berkas | Benda | Sumber | Lisensi |
|---|---|---|---|
| `foto/cap-matriks.jpg` | Seal Matrix, Jerman, sebelum 1152 | [The Metropolitan Museum of Art 17.190.143](https://www.metmuseum.org/art/collection/search/464026) | Domain publik |
| `foto/cap-tera.jpg` | Seal Impression, Municipal Seal of Middelburg, sekitar 1374 | [The Metropolitan Museum of Art 1981.534.2](https://www.metmuseum.org/art/collection/search/466076) | Domain publik |
| `foto/cap-retak.jpg` | Lakzegel van het Amsterdamse gilde van boekverkopers | [Rijksmuseum RP-P-2015-26-1803](https://www.rijksmuseum.nl/en/collection/object/Lakzegel-van-het-Amsterdamse-gilde-van-boekverkopers-boekdrukkers-en-kunstverkopers--c02cc88618662aef4750e10bea41f143) | Domain publik |
| `foto/penandatanganan.jpg` | Detail *Portrait of Jean-Gabriel du Theil at the Signing of the Treaty of Vienna*, Aved, 1738–40 | [Cleveland Museum of Art 1964.89](https://www.clevelandart.org/art/1964.89) | CC0 |

Semua foto dipotong supaya bendanya utuh di bingkai 4:5 (beranda) dan 3:2 (Tentang).

## Struktur berkas

```
docs/                   gambar PNG dari kedua bagan Mermaid di README
index.html              Beranda
tandatangani/           Halaman Tanda tangani
verifikasi/             Halaman Periksa
cara-kerja/             Halaman Cara kerja (+ cara-kerja.css)
about/                  Halaman Tentang
foto/                   foto museum untuk Beranda dan Tentang (lihat Desain dan foto)
font/                   Plus Jakarta Sans (Regular dan Bold) untuk footer PDF non-Times
*.html di akar          pengalih ke folder halaman (mis. verifikasi.html -> verifikasi/)
css/segel.css           gaya bersama
js/uov.mjs              UOV atas GF(16): generateKeyPair, sign, verify
js/protocol.mjs         manifest, check, token QR, sidik jari, NIK tersamar
js/argon2.mjs           Argon2id untuk bukti NIK (hash-wasm 4.13.0, MIT)
js/kerja.mjs            Web Worker yang menjalankan uov.mjs
js/docx.mjs             cap footer, tag [QR], bukti, dan ekstraksi tautan di DOCX
js/pdf.mjs              cap footer (TNR/PJS), posisi QR, bukti, dan ekstraksi tautan di PDF
js/arsip.mjs            klien arsip Supabase
js/uov-toy.mjs          UOV kecil di F7 untuk Cara kerja
js/titik.mjs            cap titik dari σ (Beranda, Tanda tangani, Periksa, Cara kerja)
js/shell.mjs            kepala, kaki, menu, tema, waktu lokal, QR PNG
supabase/segel.sql      tabel, fungsi, dan aturan akses arsip
test-segel.mjs          uji UOV nyata dan format bukti
test-toy.mjs            uji UOV kecil
manifest.webmanifest    data aplikasi (PWA): ikon, share_target, file_handlers
sw.js                   service worker untuk Bagikan ke Segel
ikon/                   ikon aplikasi 192, 512, dan maskable
serve.py                server lokal tanpa cache
```

## Batasan

- Ini prototipe untuk mata kuliah. Kodenya belum diperiksa ahli keamanan independen, dan formatnya tidak sama dengan pustaka standar seperti liboqs.
- Karena kunci dibuat baru untuk setiap dokumen, tidak ada yang mengikat kunci itu ke pemilik NIK. Segel membuktikan bahwa dokumen tidak berubah sejak ditandatangani pada waktu tertentu dengan nama dan NIK yang diisikan. Segel tidak membuktikan bahwa yang menyegel memang pemilik NIK itu, karena nama dan NIK tidak dicocokkan dengan data kependudukan. Pengikatan identitas, misalnya lewat sertifikat dari instansi, ada di luar cakupan prototipe ini.
- Scan QR tanpa file hanya memverifikasi catatan tanda tangan (siapa, kapan, hash dokumen). Untuk memastikan salinan yang dipegang tidak berubah, file-nya harus dibuka di halaman Periksa. Browser tidak bisa membaca file di perangkat tanpa dipilih pengguna.
- Setiap dokumen yang diarsipkan menambah satu kunci publik 412 KB di storage, jadi kapasitas Supabase gratis (1 GB) cukup untuk sekitar 2.400 dokumen.
- Siapa pun bisa menambah entri ke arsip, karena situs tidak memakai login.
