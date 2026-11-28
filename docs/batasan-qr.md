# Segel: cara kerja saat ini dan dua ide yang tidak bisa diterapkan

Dokumen ini menjelaskan cara kerja Segel saat ini, lalu dua permintaan yang tidak bisa diwujudkan beserta titik buntunya. Semua angka diambil dari kode Segel, dari uji yang dijalankan langsung, atau dari sumber yang dicantumkan di bagian akhir.

Situs: https://segel-uov.vercel.app/

---

## 1. Cara kerja Segel saat ini

### 1.1 Menandatangani

1. Pengguna mengisi **nama** dan **NIK** (16 digit) lalu memilih dokumen (PDF, DOCX, atau berkas lain).
2. Saat tombol **Segel dokumen** ditekan:
   - NIK diubah menjadi **NIK tersamar** (posisi tetap `*PK* *C** ***Y ***S`, misalnya `*27* *5** ***2 ***1`) dan **bukti Argon2id** dengan salt acak. NIK lengkap lalu dibuang.
   - Web Worker membuat **pasangan kunci UOV baru** khusus untuk dokumen ini, yaitu kunci privat (sk) dan kunci publik (pk). Pembuatannya sekitar 0,2 detik.
   - Situs membuat **kunci acak k** (128 bit) dan **ID arsip** (128 bit).
   - Untuk PDF dan DOCX, lembar atau blok tanda tangan disisipkan ke dokumen. Isinya nama, NIK tersamar, waktu, sidik jari kunci, dan **QR yang bisa diklik**. QR ini berisi tautan `…/verifikasi/#a=<ID>&k=<k>`.
   - Situs menyusun **manifest**, yaitu pesan M yang ditandatangani:
     ```json
     { "v": 3, "name": "e1:<nama file terenkripsi>", "size": …, "sha256": "<hash dokumen>",
       "signer": "e1:<nama, NIK tersamar, bukti Argon2>", "at": "<waktu>", "key": "<SHA-256 dari pk>" }
     ```
     Identitas dan nama file dienkripsi dengan AES-GCM memakai k.
   - Manifest ditandatangani dengan UOV: t = Hash(M), lalu dicari σ dengan P(σ) = t.
   - **sk ditimpa nol.** sk tidak pernah ditampilkan, diunduh, atau dikirim ke mana pun.
3. Bukti (manifest, σ, pk, dan k) ditempel di dalam PDF/DOCX. Pengguna mengunduh dokumen bertanda tangan.
4. Bukti dikirim ke **arsip Supabase**: seluruh manifest dikunci dulu dengan k, lalu dikirim bersama σ dan pk. **k dan isi dokumen tidak ikut.**

### 1.2 Apa yang tersimpan di mana

| Data | Di dalam file bertanda tangan | Di QR | Di arsip (server) |
|---|---|---|---|
| Kunci privat sk | tidak | tidak | **tidak pernah** |
| Kunci publik pk (412 KB) | ya | tidak (hanya sidik jarinya, lewat manifest) | ya |
| σ (96 byte) | ya | ya (DOCX, QR di layar) | ya |
| NIK lengkap | tidak | tidak | **tidak** |
| Nama, NIK tersamar, bukti Argon2, nama file | terenkripsi + k | terenkripsi + k | **hanya ciphertext** |
| Waktu tanda tangan, hash dokumen, ukuran | ya | ya (di dalam manifest) | **hanya ciphertext** (seluruh manifest dikunci dengan k) |
| k | ya | ya, di bagian `#` | **tidak** |
| Isi dokumen | ya | tidak | **tidak** |

Bagian `#…` di sebuah tautan tidak pernah dikirim browser ke server. Karena itu server tidak pernah memegang k, sehingga tidak bisa membuka isi manifest sama sekali. Yang terbaca server hanya ID acak, σ, dan sidik jari kunci publik sekali pakai, tidak ada yang terkait dengan orang atau dokumennya. Mirip WhatsApp: server menyimpan dan meneruskan pesan terkunci, kuncinya hanya dipegang ujung-ujungnya.

### 1.3 Memeriksa

Ada tiga jalan:

| Jalan | Langkah pengguna | Yang dibuktikan |
|---|---|---|
| **Klik atau pindai QR** | tidak ada input | Kartu **SAH**: tanda tangan UOV atas manifest sah, ditandatangani nama … pada waktu …. pk diambil dari arsip, lalu dicocokkan dengan sidik jari di manifest, sehingga arsip tidak bisa menukar kunci. |
| **Pilih file di halaman Periksa** | pilih file | **Sah**, atau **Ditolak** karena terdapat perubahan. Hash file yang dipegang dicocokkan dengan hash di manifest, lalu P(σ) = t dicek. |
| **Bagikan → Segel** (Android, Segel terpasang) | 2 ketukan, tanpa memilih file | Sama dengan pilih file. File berpindah di dalam HP dan tidak diunggah ke mana pun. |

Contoh hasil saat dokumen diubah, misalnya di-highlight di editor PDF lalu disimpan:

> Tanda tangan ini tidak sah karena terdapat perubahan pada dokumen setelah ditandatangani, sehingga penanda tangan (nama …) tidak memiliki tanggung jawab apa pun atas dokumen ini.

---

## 2. Ide yang tidak bisa diterapkan #1: kunci publik di dalam QR

### Permintaannya

"Barcode = public key": pk UOV dimasukkan ke QR, sehingga verifikasi tidak butuh server sama sekali.

### Kenapa tidak bisa

**a. Ukuran pk jauh melebihi kapasitas QR.**

Satu QR (versi 40, mode byte, koreksi L) memuat paling banyak sekitar **2.953 byte**. Kunci publik UOV di Segel (GF(16), n = 160, v = 96, m = o = 64):

```
pk = m × n(n+1)/2 koefisien × 4 bit
   = 64 × (160 × 161 / 2) × ½ byte
   = 412.160 byte
```

Artinya butuh sekitar **140 QR**.

**b. pk tidak bisa dikompres.** Uji langsung pada pk yang dibuat Segel:

| | Ukuran |
|---|---|
| pk asli | 402,5 KB |
| gzip level 9 | 402,6 KB (100%) |
| deflate | 402,6 KB (100%) |
| brotli level 11 | 402,5 KB (100%) |
| Entropi per elemen GF(16) | **4,0000 bit dari maksimum 4** |

Isi pk sengaja tampak acak. Kalau pk punya pola, pola itu bisa membocorkan struktur rahasia F dan T. Data acak tidak bisa dikompres oleh algoritma apa pun; ini hasil dasar teori informasi.

**c. Ganti bahasa pemrograman tidak membantu.** Rust, C, atau WASM hanya mengubah kecepatan, bukan ukuran. 64 persamaan kuadratik dengan 160 variabel tetap harus disimpan semua koefisiennya.

**d. Satu-satunya cara mengecilkan pk sambil tetap UOV adalah `pkc`, dan hasilnya tetap tidak muat.**

Varian resmi `pkc` membangkitkan blok P₁ dan P₂ dari seed 16 byte, sehingga yang disimpan hanya P₃ (blok oil × oil):

| Varian | pk | Jumlah QR |
|---|---|---|
| UOV klasik (Segel, `uov-Is`) | 412.160 B | ~140 |
| `uov-Is-pkc` | 66.576 B | ~23 |
| `uov-Ip-pkc` (paling kecil yang resmi) | 43.576 B | ~15 |

P₃ tidak bisa ikut dibangkitkan dari seed, karena P₃ dihitung dari matriks rahasia O:

```
P₃ = Oᵀ P₁ O + Oᵀ P₂
```

Kalau P₃ diambil dari seed, tidak akan ada O yang cocok, dan penanda tangan tidak bisa membuat σ. `pkc` juga membalik urutan KeyGen di slide (P dipilih dulu, F diturunkan). Karena itu tim memutuskan tidak memakainya.

**e. Alternatif yang ditolak.**

| Alternatif | Kenapa tidak dipakai |
|---|---|
| Parameter lebih kecil | Tidak aman. Contoh 𝔽₇ di halaman Cara kerja bisa dibobol dengan mencoba semua kemungkinan |
| MAYO (keluarga Oil-and-Vinegar, pk ~1,4 KB) | Muat di QR, tetapi berarti mengganti skema, padahal dosen meminta UOV |
| QR warna / JAB Code | Kapasitas maksimal sekitar 9 KB |
| QR animasi (banyak frame) | Butuh 200 lebih frame, tidak bisa dicetak, dan tidak bisa diklik |

### Titik buntunya

Ada tiga keinginan, dan **ketiganya tidak bisa dipenuhi sekaligus**:

1. **kunci baru untuk setiap dokumen** (permintaan notulen);
2. **tanpa server**;
3. **scan QR langsung SAH**, tanpa file.

Kalau kuncinya baru untuk setiap dokumen, pk tidak bisa disiapkan di situs sebelumnya. Kalau tanpa server, pk harus ada di QR. Tetapi pk UOV paling kecil 43.576 byte, sementara QR hanya sekitar 2.953 byte. Jadi salah satu harus dilepas:

| Pilihan | Kunci baru tiap dokumen | Tanpa server | QR langsung SAH |
|---|---|---|---|
| pk hanya di file | ✓ | ✓ | ✗ |
| **pk di arsip (dipakai Segel)** | ✓ | ✗ | ✓ |
| Satu kunci tetap per instansi, pk di situs | ✗ | ✓ | ✓ |

### Yang diterapkan

QR berisi ID arsip dan k (dan σ pada QR di layar). Manifest yang ditandatangani memuat **sidik jari pk** (SHA-256, 32 byte). pk diambil dari arsip, lalu dicocokkan dengan sidik jari itu.

- **Arsip tidak perlu dipercaya.** Kunci palsu langsung ketahuan.
- **Arsip juga bukan satu-satunya sumber.** pk ikut tersimpan di dalam file, jadi pemeriksaan lewat file tetap jalan walaupun arsip hilang.

Untuk slide: **"QR memuat H(pk); kunci publik diverifikasi terhadap H(pk) itu."**

---

## 3. Ide yang tidak bisa diterapkan #2: klik QR, lalu file milik pengguna otomatis dicek

### Permintaannya

Pengguna membuka PDF di HP atau laptop, lalu mengklik QR di dalamnya. Halaman Segel terbuka dan **langsung mengecek hash PDF yang sedang dibuka itu**, tanpa pengguna memilih file.

### Kenapa tidak bisa

**a. Browser tidak boleh membaca file di perangkat tanpa diberikan pengguna.** Halaman web hanya bisa membaca file yang dipilih pengguna lewat pemilih file atau seret-lepas. Halaman `https` juga tidak bisa membuka alamat `file://`. Kalau aturan ini tidak ada, situs mana pun bisa diam-diam membaca dokumen orang hanya lewat satu tautan. Di HP, file tersimpan sebagai alamat `content://` milik aplikasi, yang tidak bisa dijangkau situs mana pun.

**b. PDF viewer tidak membawa file-nya saat tautan diklik.** Ini hasil riset per viewer, banyak di antaranya dari kode sumbernya langsung:

| Viewer | Klik tautan | Fitur PDF untuk mengirim dokumen | Bisa menyerahkan file? |
|---|---|---|---|
| Chrome / Edge (desktop) | membuka URL | `submitForm` hanya mengirim data isian (FDF), `launchURL` tidak didukung | tidak |
| Chrome Android | membuka URL | penampil biasa, tanpa JavaScript | tidak |
| Firefox (pdf.js) | membuka URL | `submitForm` dan `launchURL` kosong | tidak |
| Safari / iOS | membuka URL | tidak ada JavaScript PDF | tidak |
| Google Files, Samsung, WPS, dari WhatsApp | membuka URL | tidak ditemukan dokumentasi | tidak |
| Adobe Acrobat Android / iOS | membuka URL | submit tidak didukung | tidak |
| **Adobe Acrobat desktop** | membuka URL | `submitForm({cSubmitAs:"PDF"})` mengirim **seluruh PDF ke server** | sebagian, lihat c |

**c. Jalur Adobe dicoba lalu dibatalkan.** Acrobat desktop memang bisa mengunggah seluruh PDF ke sebuah URL, tetapi:

- **Dokumen harus lewat server.** Acrobat adalah aplikasi terpisah, bukan browser, jadi tidak bisa menyerahkan file ke tab browser. Situs perlu kode server (misalnya fungsi di folder `api/` di Vercel). Ini bertentangan dengan catatan "jangan ter-record di server".
- **Hanya jalan di Acrobat laptop.** Tidak jalan di HP maupun viewer lain.
- **Muncul pop-up keamanan Adobe.**
- **Fatal: QR bisa jadi tidak berfungsi di viewer lain.** Kalau aksi QR diganti JavaScript Acrobat, viewer lain mengabaikannya, sehingga QR yang diklik tidak melakukan apa-apa. Padahal sekarang QR bisa diklik di semua viewer.
- PDF yang berisi JavaScript juga sering dicurigai antivirus dan filter email.

**d. Sistem nyata juga tidak bisa.** BSrE/Komdigi (`verifyPDF`), Privy, VIDA, Adobe, dan EU DSS mengecek salinan milik pengguna dengan cara **upload atau buka file**. Peruri e-Meterai, Dukcapil IKD, SIVIL, dan Coretax lewat QR hanya **menampilkan catatan atau dokumen asli dari server**. Kemenkeu menyediakan **dua jalur** di surat TTE-nya: scan QR, atau upload di `verifyPDF`. Tidak ada satu pun yang mengecek file lokal secara otomatis dari QR.

### Titik buntunya

QR hanya bisa membawa **alamat**, bukan **file**. QR juga ikut tersalin ke dokumen yang dipalsukan. Jadi QR saja tidak bisa tahu apakah dokumen tempatnya menempel sudah diubah. Untuk bisa bilang "tidak sah karena terdapat perubahan" tentang salinan tertentu, Segel **harus membaca byte file itu**, dan byte itu hanya bisa didapat kalau pengguna memberikannya.

### Yang diterapkan

| Kebutuhan | Cara di Segel | Langkah pengguna |
|---|---|---|
| Lihat status tanda tangan | Klik atau pindai QR → kartu **SAH** dengan nama dan waktu | 0 input |
| Cek salinan yang dipegang (Android) | **Bagikan → Segel**, lewat Web Share Target. Segel perlu dipasang sekali lewat Chrome ⋮ → Pasang aplikasi; ini bukan dari Play Store | 2 ketukan |
| Cek salinan yang dipegang (lainnya) | Pilih file di halaman Periksa | pilih file |

Menu Bagikan di Android hanya menampilkan aplikasi yang terpasang, jadi Segel harus dipasang sekali agar muncul di menu itu. iPhone (Safari) belum mendukung Web Share Target, jadi di iPhone file tetap dipilih manual.

---

## 4. Ringkasan untuk presentasi

- **Semua permintaan notulen terpenuhi**: kunci baru tiap dokumen, sk tidak diketahui siapa pun, identitas memakai NIK (ditampilkan tersamar, dibuktikan dengan Argon2), data tidak ter-record di server (identitas terenkripsi, NIK lengkap, sk, dan dokumen tidak pernah dikirim), dukungan PDF, deteksi perubahan, kartu SAH dari QR, dan pesan "tidak sah karena terdapat perubahan".
- **Dua hal tidak mungkin, dan penyebabnya bukan kekurangan implementasi:**
  1. pk UOV di dalam QR. Ini batas matematis: pk acak, minimal 43 KB, sedangkan QR sekitar 3 KB.
  2. QR membaca file lokal secara otomatis. Ini batas keamanan browser dan PDF viewer; sistem nasional seperti BSrE dan Kemenkeu juga memakai dua jalur.
- Kalimat yang bisa dipakai: **"QR membuktikan catatan tanda tangannya asli; file membuktikan salinan yang dipegang utuh."**

### Batasan yang perlu disebut

- Karena kunci baru untuk setiap dokumen, tidak ada yang mengikat kunci ke pemilik NIK. Segel membuktikan dokumen tidak berubah sejak ditandatangani dengan nama dan NIK yang diisikan. Segel tidak membuktikan bahwa yang menyegel memang pemilik NIK itu.
- Setiap dokumen yang diarsipkan menambah pk 412 KB di storage Supabase gratis (1 GB), sekitar 2.400 dokumen. Project Supabase gratis juga bisa di-pause kalau tidak aktif sekitar seminggu.

---

## Sumber

- Spesifikasi UOV round 2: https://kannwischer.eu/papers/2025_uov_round2.pdf
- liboqs, ukuran parameter UOV: https://openquantumsafe.org/liboqs/algorithms/sig/uov.html
- MAYO: https://pqmayo.org/params-times/ · https://openquantumsafe.org/liboqs/algorithms/sig/mayo
- Adobe Acrobat JavaScript API (`submitForm`, `cSubmitAs`): https://opensource.adobe.com/dc-acrobat-sdk-docs/library/jsapiref/doc.html
- Forum Adobe, submit tidak jalan di mobile: https://community.adobe.com/t5/acrobat-discussions/submit-button-javascript-not-working-on-ios-nor-android-tablets/td-p/11484825
- PDFium, `launchURL` tidak didukung: https://pdfium.googlesource.com/pdfium/+/refs/heads/main/fxjs/cjs_app.cpp
- pdf.js, `submitForm` kosong: https://raw.githubusercontent.com/mozilla/pdf.js/master/src/scripting_api/doc.js
- Microsoft Edge PDF viewer: https://learn.microsoft.com/en-us/deployedge/microsoft-edge-pdf
- Penampil PDF Chrome Android: https://developer.android.com/reference/androidx/pdf/viewer/fragment/PdfViewerFragment
- MDN, membaca file hanya lewat pilihan pengguna: https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications
- Web Share Target: https://developer.chrome.com/docs/capabilities/web-apis/web-share-target · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target
- WebKit, Share Target belum didukung: https://bugs.webkit.org/show_bug.cgi?id=194593
- BSrE, verifikasi dokumen: https://bsre.bssn.go.id/product/verifikasi-dokumen/
- Kemenkeu/DJPb, dua jalur verifikasi TTE: https://djpb.kemenkeu.go.id/kppn/semarang1/id/data-publikasi/pengumuman/3036-himbauan-perlindungan-informasi-dalam-rangka-penerapan-tte-tersertifikasi-pada-aplikasi-sakti.html
- Coretax, validasi lewat QR: https://pajakku.com/artikel/coretax-kini-bisa-validasi-dan-unduh-dokumen-via-qr-code
- EU DSS validation: https://ec.europa.eu/digital-building-blocks/DSS/webapp-demo/validation
