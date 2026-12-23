# PRD — Cek Harga Darurat Admin

**Versi:** 1.0 — lingkup disepakati dan implementasi tersedia  
**Tanggal:** 11 November 2026 (WIB)  
**Status:** Diimplementasikan dan diuji pada database terpisah; belum dirilis atau dimigrasikan ke production.

## 1. Ringkasan keputusan

Tambahkan menu **Cek Harga** pada admin Altomebay sebagai cadangan untuk melihat harga jual ketika komputer toko mati atau listrik padam. Pengguna membuka admin melalui HP dengan internet seluler, lalu mencari barang berdasarkan barcode, kode item, nama, atau kata yang terdapat dalam nama barang.

Data berasal dari impor file Excel **`.xlsx`**. Penulisan `.xslx` pada permintaan awal dipahami sebagai `.xlsx`. Impor memperbarui katalog harga pada **database Neon yang sudah digunakan aplikasi**, melalui server aplikasi. Tidak diperlukan database atau layanan autentikasi baru.

**Layak ditambahkan pada arsitektur sekarang.** Kelayakan ini berdasarkan pemeriksaan kode dan dokumentasi proyek, bukan pemeriksaan koneksi production baru pada tanggal PRD ini. Bentuk multi-satuan dan kode penghubung telah dikonfirmasi: kolom **kode item** menjadi identitas barang induk, sedangkan barcode dapat berbeda atau kosong per satuan. Pemeriksaan file asli telah membuktikan bahwa pengelompokan tersebut konsisten pada seluruh 1.791 baris katalog utama.

## 2. Masalah dan tujuan

Ketika komputer kasir tidak dapat digunakan, staf tetap perlu mengetahui harga yang tepat untuk barang dan satuan penjualannya. Salah memilih harga pcs, pack, atau dus berisiko membuat harga jual keliru.

Tujuan:

- Menemukan harga jual dengan cepat melalui HP dan scanner barcode Bluetooth yang tersedia.
- Menampilkan nama, kode, barcode, satuan, dan harga secara jelas.
- Memperbarui katalog melalui ekspor Excel tanpa memasukkan harga satu per satu.
- Menampilkan waktu pembaruan sehingga pengguna dapat menilai kesegaran harga.
- Menjaga data keuangan admin yang sudah berjalan tetap aman ketika katalog diimpor.

Fitur ini untuk referensi harga darurat. Pencatatan transaksi penjualan, stok, pembayaran, dan struk berada di luar lingkup.

## 3. Kebutuhan yang sudah dikonfirmasi

| Hal | Keputusan pengguna |
| --- | --- |
| Koneksi saat darurat | Cukup memakai internet seluler pada HP |
| Sumber data | Ekspor iPOS `.xlsx`: kode item, nama barang, barcode, satuan, harga jual, modal |
| Input barcode | Ketik manual atau scanner Bluetooth yang dimiliki pengguna |
| Kamera HP | Tidak diperlukan untuk versi awal |

Keputusan tambahan pengguna:

- `satuan` dan `harga jual` merupakan dua kolom terpisah; **modal wajib ikut disimpan**.
- Satu barang dapat memiliki beberapa satuan dengan harga berbeda, masing-masing pada baris terpisah.
- Ada satuan yang mempunyai barcode dan ada yang tidak. Mencari barcode pcs harus membuka barang dengan dropdown semua satuannya, seperti pada iPOS.
- Perkiraan awal pengguna **1.810 kombinasi** terurai pada file asli menjadi **1.791 baris katalog utama + 19 kombinasi tambahan belum terverifikasi**. Katalog utama berisi **1.314 barang induk**, termasuk **365 barang multi-satuan**.
- Pengguna mengutamakan impor hanya barang yang berubah, tetapi menerima unggah seluruh katalog bila lebih praktis. Impor jarang dilakukan, paling sering sekitar seminggu sekali dan tidak terjadwal.
- Berdasarkan klarifikasi terakhir, kolom **kode item** merupakan kode barang induk yang menghubungkan seluruh satuan. Barcode dapat berbeda per satuan atau kosong. Kunci baris impor ditetapkan sebagai **kode item + satuan yang dinormalisasi**.

## 4. Temuan pada proyek sekarang

| Area | Temuan | Dampak rancangan |
| --- | --- | --- |
| Framework | Next.js 16.2.10 App Router, React 19, TypeScript | Tambahkan halaman dan endpoint pada aplikasi yang sama |
| Admin | `/admin` saat ini berisi dashboard keuangan | Tambahkan navigasi Cek Harga dan halaman tersendiri |
| Autentikasi | Password admin bersama, sesi 8 jam, sesi tersimpan di PostgreSQL | Gunakan login yang sama; belum ada akun/role per staf |
| Database | `lib/admin/db.ts` memakai `pg`, `@vercel/functions`, query berparameter dan transaksi | Gunakan koneksi yang sama dan tabel katalog baru |
| Schema | Transaksi, sesi, pembatasan login, jenis dan batch pengeluaran | Belum ada katalog barang, satuan, barcode, atau harga jual |
| Migrasi | Runner saat ini hanya mengenal `001_neon.sql`, dilindungi checksum | Tambahkan dukungan migrasi berurutan sebelum migrasi katalog; jangan ubah migrasi 001 |
| Impor | Tool impor SQLite khusus migrasi keuangan | Buat alur impor Excel tersendiri; jangan gunakan tool SQLite |
| Dependensi | Belum ada parser `.xlsx` | Pilih parser terawat setelah bentuk file diketahui |
| UI | Komponen admin bersama, light/dark mode, target sentuh 44px | Gunakan komponen dan token yang sudah tersedia |

Dokumentasi `docs/neon-vercel-migration.md` mencatat cutover dan ketahanan data setelah redeploy berhasil diverifikasi pada **30 Oktober 2026 WIB**. Kalimat lama pada README dan bagian awal PROJECT_CONTEXT masih menyatakan verifikasi tertunda; gunakan catatan verifikasi terbaru sebagai konteks historis. PRD ini tidak menyatakan status layanan saat ini telah diuji ulang.

## 5. Makna sinkronisasi

Alur versi awal:

**Ekspor Excel dari aplikasi toko → unggah melalui admin → validasi dan pratinjau → terapkan → simpan di Neon → harga terbaru dapat dicari dari HP.**

- Aplikasi toko/ekspor Excel menjadi sumber harga; Neon menyimpan salinan untuk pencarian darurat.
- Perubahan harga di komputer toko tidak otomatis masuk ke Neon. Pemilik perlu mengimpor ekspor terbaru.
- Impor dapat dilakukan sebelum terjadi gangguan. Bila komputer sudah mati dan file terbaru belum tersedia, harga yang bisa dilihat adalah hasil impor terakhir.
- Tidak ada sinkronisasi balik dari website ke aplikasi toko pada versi awal.
- Impor berhasil langsung tersedia bagi pencarian baru di perangkat lain; halaman hasil yang sudah terbuka diperbarui lewat pencarian ulang atau tombol Muat Ulang.
- Mode tanpa internet tidak diperlukan. Jika internet atau layanan tidak tersedia, tampilkan kegagalan koneksi dengan tombol coba lagi.

Sumber teknis resmi: Neon mendukung koneksi Node.js melalui PostgreSQL dan connection pooling; rancangan mempertahankan driver yang sudah digunakan. Lihat [panduan Node.js Neon](https://neon.com/docs/guides/node) dan [connection pooling](https://neon.com/docs/connect/connection-pooling).

## 6. Lingkup versi awal

**Termasuk:** menu Cek Harga, pencarian cepat, hasil per barang dengan dropdown seluruh satuan/harga, penyimpanan modal per satuan, input scanner Bluetooth, impor `.xlsx` parsial maupun seluruh katalog dalam mode tambah/perbarui, pemetaan kolom, validasi, pratinjau, pembaruan atomik, ringkasan impor, dan waktu impor terakhir.

**Di luar lingkup:** mode offline/PWA, kamera barcode, stok, kasir/POS, keranjang, struk, transaksi penjualan, edit harga manual, sinkronisasi otomatis dengan komputer toko, akun/role baru, harga member/bertingkat yang tidak tercantum pada format sumber, serta publikasi katalog harga kepada pelanggan.

**Modal ikut diimpor dan disimpan untuk setiap satuan.** Usulan tampilan: harga jual menjadi informasi utama; modal ditampilkan saat pengguna membuka detail admin, sehingga mudah mengecek harga di depan pelanggan. Modal tidak dimuat dalam respons pencarian ringkas, hanya endpoint detail terautentikasi. Ini pilihan tampilan usulan, bukan pembatasan wewenang: semua pemegang login admin sekarang memiliki akses yang sama.

## 7. Alur dan tampilan

### 7.1 Cek harga

1. Pengguna masuk melalui login admin yang ada.
2. Memilih **Cek Harga**, rencana alamat `/admin/cek-harga`.
3. Melihat kolom **Cari barcode, kode item, atau nama barang**, status katalog, dan waktu impor terakhir dalam WIB.
4. Mengetik kata atau memindai barcode ketika fokus berada pada kolom pencarian.
5. Melihat hasil dengan **harga jual dan satuan** yang menonjol, disertai nama, kode item, barcode, dan keterangan ukuran yang tersedia pada nama barang.
6. Setiap hasil dikelompokkan sebagai satu barang dengan dropdown **Satuan** yang berisi seluruh satuan aktif, termasuk yang tidak memiliki barcode.
7. Jika barcode cocok tepat pada satu satuan, pilih satuan itu sebagai pilihan awal. Contoh: scan barcode pcs menampilkan harga pcs dan pilihan pack/dus pada dropdown yang sama.
8. Mengganti satuan memperbarui harga jual, barcode, dan modal pada detail sesuai nilai satuan tersebut dari file, tanpa menghitung konversi.
9. Untuk pencarian nama/kode atau barcode yang dipakai beberapa satuan pada barang sama, minta pengguna memilih satuan sebelum harga utama ditetapkan. Jangan memilih harga termurah atau baris pertama diam-diam.
10. Detail barang dapat menampilkan modal satuan terpilih sesuai usulan tampilan di bagian 6.

Contoh tampilan, seluruh nilai berikut hanya ilustrasi:

| Nama | Satuan | Harga jual | Kode item | Barcode |
| --- | --- | --- | --- | --- |
| Minuman Contoh 250 ml | pcs | Rp5.000 | ITEM-001 | 0012345678901 |
| Minuman Contoh 250 ml | pack | Rp28.000 | ITEM-001 | — |

Keadaan UI wajib: belum ada katalog, input kosong, sedang mencari, hasil ditemukan, hasil kosong, koneksi gagal, dan sesi habis. Koneksi gagal tidak boleh ditampilkan sebagai “barang tidak ditemukan”. Hasil pencarian lama harus diberi status atau disembunyikan saat permintaan baru gagal agar tidak disalahartikan sebagai hasil terbaru.

### 7.2 Impor harga

1. Pilih **Impor Excel** dari halaman Cek Harga.
2. Pilih file `.xlsx`. Untuk format contoh ini, pilih otomatis sheet **DAFTAR HARGA**, judul pada baris 1, data A2:F1792. Sheet INFORMASI menjadi metadata; PERLU VERIFIKASI dipakai untuk penanda peringatan, bukan sumber harga aktif tambahan; HARGA BERTINGKAT tidak dicampur ke harga utama.
3. Cocokkan kolom sumber dengan kode item (identitas barang induk), nama barang, barcode, satuan, harga jual, dan modal. Tidak memerlukan kolom kode induk tambahan. Kolom tambahan tidak otomatis disimpan.
4. Sistem membaca dan memvalidasi seluruh baris, lalu menampilkan contoh data, jumlah valid/error/peringatan, dan rencana perubahan: baru, berubah, tetap, konflik. Bedakan error yang memblokir penerapan dengan peringatan data sumber yang harus ditinjau pada pratinjau.
5. Bila ada error, tampilkan nomor baris, kolom, dan alasan. Tidak ada perubahan katalog aktif.
6. Bila valid, tampilkan ringkasan konkret dan tombol **Terapkan Impor**. Batal tetap tersedia sebelum penerapan.
7. Setelah penerapan berhasil, tampilkan jumlah perubahan dan waktu impor. Pencarian baru membaca versi katalog yang telah diterapkan.

Impor memerlukan internet dan sesi admin aktif. File yang hanya dipratinjau belum dianggap memperbarui harga. Pengguna boleh mengunggah sebagian baris yang berubah atau seluruh katalog; sistem membandingkan dan hanya menulis entri yang baru/berubah. Barang dan satuan yang tidak ada pada file tetap tersimpan.

## 8. Aturan pencarian

- Barcode dan kode item disimpan/diperlakukan sebagai teks. Pertahankan nol di depan dan seluruh digit.
- Prioritas hasil: barcode cocok persis, kode item cocok persis, nama diawali kata yang dicari, lalu nama mengandung seluruh kata pencarian.
- Pencarian nama tidak membedakan huruf besar/kecil; rapikan spasi berlebih. Contoh `minyak 1l` mencari kedua kata pada nama tanpa bergantung urutan.
- Barcode menemukan barang induknya, kemudian ambil seluruh satuan aktif barang itu, termasuk satuan tanpa barcode. Bila barcode sama dipakai beberapa satuan pada barang yang sama, minta pemilihan satuan. Barcode yang mengarah ke barang induk berbeda memblokir impor sebagai konflik.
- Karakter `%` dan `_` pada input diperlakukan literal, bukan wildcard pengguna. Gunakan query berparameter.
- Ketik nama memicu pencarian setelah jeda sekitar 250–350 ms, minimum 2 karakter; Enter memicu pencarian langsung, termasuk kode pendek.
- Abaikan respons pencarian lama yang datang setelah respons input terbaru.
- Maksimum 30 barang induk per halaman dengan tombol hasil berikutnya; satuan tidak dihitung sebagai hasil terpisah. Gunakan pengambilan satuan secara batch agar tidak menambah query per barang. Urutan stabil dan petunjuk mempersempit kata kunci.
- Tidak memuat seluruh katalog ke browser untuk setiap pencarian.

Scanner Bluetooth diasumsikan bekerja sebagai keyboard. Mendukung input diikuti Enter, mempertahankan fokus, dan tombol Hapus untuk scan berikutnya. Barcode yang sama dipindai ulang tetap dapat dicari. Uji dengan HP dan scanner pengguna karena mode input dan karakter akhiran perangkat belum diketahui.

## 9. Kontrak Excel dan validasi

Usulan format satu baris untuk **satu item dalam satu satuan penjualan**:

| Kolom logis | Wajib | Aturan |
| --- | --- | --- |
| kode_item | Ya | Teks stabil sebagai identitas barang induk; sama pada seluruh satuan barang tersebut; tidak menggunakan nama sebagai identitas |
| nama_barang | Ya | Nama terbaca, tidak kosong setelah trim |
| barcode | Tidak | Teks; boleh kosong untuk barang tanpa barcode |
| satuan | Ya | Teks seperti pcs, pack, dus, kg; normalisasi kapital/spasi, bukan konversi satuan |
| harga_jual | Ya | Desimal eksak sampai 6 tempat; nilai positif menjadi harga acuan, nol disimpan dengan status perlu pemeriksaan dan tidak dianggap gratis |
| modal | Ya | Nominal eksak per satuan; kosong atau negatif ditolak, nol diterima secara eksplisit dan ditandai pada pratinjau |

Aturan tambahan:

- Kolom boleh berbeda judul/urutan melalui pemetaan. Tidak menebak apakah suatu harga adalah modal atau harga jual.
- Baris kosong penuh diabaikan; baris yang hanya terisi sebagian wajib diperiksa.
- Harga/modal kosong, negatif, tidak numerik, atau format ambigu memblokir impor. Harga jual nol dan modal nol merupakan peringatan, bukan alasan menolak seluruh katalog. Harga jual nol ditampilkan sebagai **Harga belum ditetapkan — konfirmasi**, tanpa Rp0 sebagai harga siap jual. Modal nol tetap disimpan persis dan ditandai agar tidak diasumsikan sebagai laba 100%.
- Nilai numerik Excel dibaca sebagai angka sumber; teks seperti `5.000` hanya diterima dengan aturan angka Indonesia yang eksplisit dan ditunjukkan pada pratinjau.
- Tidak menjalankan formula, macro, atau tautan eksternal. Kolom wajib yang berisi formula diminta diekspor menjadi nilai tetap.
- Barcode angka yang digitnya sudah hilang karena pembulatan Excel tidak dapat dipulihkan otomatis. Tolak representasi yang tidak dapat dibuktikan utuh dan minta ekspor sebagai teks; perlihatkan barcode pada pratinjau.
- Barcode kosong tidak menjadi kunci unik global. Barcode yang sama pada kode item induk berbeda memblokir impor sebagai konflik. Barcode sama pada beberapa satuan dari induk yang sama diperbolehkan dengan pemilihan satuan saat pencarian.
- Duplikat kunci item+satuan dalam satu file memblokir penerapan dan menampilkan baris terkait; tidak mengambil baris terakhir diam-diam.
- Jangan menghitung harga pack/dus dari harga pcs. Setiap satuan memakai harga eksplisit dari file; konversi isi kemasan tidak diasumsikan.
- File contoh berukuran **98.895 byte**, dengan **1.791 baris utama** dan **19 kombinasi tambahan terpisah**. Usulan batas awal **3 MB dan 10.000 baris** memberi ruang pertumbuhan, tetapi belum merupakan kapasitas teruji. Periksa ukuran file nyata dan batas unggah/deployment. Batasi juga jumlah sheet/sel, ukuran hasil dekompresi, dan waktu parsing.
- Tolak file terenkripsi/password, rusak, format selain `.xlsx`, dan file melewati batas dengan petunjuk perbaikan. Periksa isi file, bukan hanya ekstensi.

## 10. Identitas barang dan pembaruan

**Identitas yang ditetapkan dari klarifikasi pengguna:** kolom **kode item** adalah kode barang induk. Semua baris satuan milik barang tersebut terhubung lewat kode item yang sama. Kunci unik barang adalah kode item; kunci unik satuan adalah **kode item + satuan yang dinormalisasi**. Barcode merupakan atribut pencarian satuan, bukan identitas induk atau kunci pembaruan. Jangan menggabungkan barang berdasarkan kemiripan nama atau barcode kosong.

Contoh kontrak: kode item `ITEM-001` pada baris pcs, pack, dan dus menghasilkan satu barang dengan tiga pilihan satuan, meskipun hanya pcs yang memiliki barcode. Jika contoh ekspor nyata tidak memenuhi kontrak ini, laporkan ketidaksesuaian dan tinjau pemetaan sebelum impor; jangan menebak relasi atau membuat barang duplikat secara diam-diam.

Rekomendasi versi awal: **satu mode tambah/perbarui** yang menerima file parsial maupun lengkap. Untuk 1.810 baris dan impor yang jarang, unggah seluruh katalog tetap praktis secara alur; sistem mendeteksi baris berubah. Bila iPOS menyediakan ekspor perubahan, file parsial memakai alur yang sama tanpa sistem sinkronisasi otomatis tambahan. Kapasitas dan durasi tetap perlu diuji.

Perilaku pembaruan:

- Kunci belum ada: buat data baru.
- Kunci sama: perbarui nama, barcode, harga jual, dan modal sesuai file setelah validasi. Barcode kosong yang valid dapat menghapus barcode lama pada satuan itu; pratinjau harus menunjukkan perubahan tersebut.
- Kunci dan data identik: tetap; tidak menambah duplikat atau mengubah waktu pembaruan entri itu. Metadata waktu impor terakhir tetap mencatat unggah yang berhasil.
- Item tidak ada pada file: tetap dipertahankan, tidak dihapus otomatis.
- Perubahan kode/satuan bisa terlihat sebagai data baru; pratinjau perlu memperingatkan potensi salah identitas. Jangan menggabungkan berdasarkan kemiripan nama.
- Unggah file yang sama lagi tidak menghasilkan duplikasi. File lama yang sengaja diunggah ulang setelah pembaruan lain tetap ditampilkan sebagai potensi pengembalian harga, bukan otomatis diabaikan hanya berdasarkan hash.
- Cantumkan tanggal ekspor sumber bila tersedia; waktu unggah tidak membuktikan harga bersumber dari ekspor terbaru.

**Unggah seluruh katalog tidak berarti menghapus dan mengganti seluruh database.** File lengkap memakai mode tambah/perbarui yang sama sehingga tidak menghapus barang/satuan yang absen. Mode ganti katalog tidak termasuk versi awal. Barang yang dihapus di iPOS tetap dapat muncul sampai ada mekanisme penonaktifan yang disepakati; jelaskan keterbatasan ini pada impor.

Impor parsial hanya mengubah satuan yang tercantum. Jika pcs diperbarui sedangkan pack tidak disertakan, nilai pack tetap. Tampilkan waktu pembaruan per satuan, dan waktu impor terakhir secara terpisah. Perubahan nama induk dalam file parsial harus konsisten dengan baris lain pada barang yang sama; nama berbeda untuk kode induk sama memerlukan peninjauan, bukan penimpaan berdasarkan urutan baris.

## 11. Rancangan teknis yang diusulkan

### 11.1 Data

Tabel baru terpisah dari keuangan, nama final mengikuti implementasi:

| Entitas | Isi utama |
| --- | --- |
| `price_catalog_products` | ID internal barang induk, kode item sumber unik, nama, waktu pembaruan |
| `price_catalog_units` | ID satuan, referensi barang induk, satuan asli/normalisasi, barcode teks opsional, harga jual, modal, status harga/peringatan sumber, versi/batch pembaruan, waktu pembaruan; unik pada induk+satuan normalisasi |
| `price_import_batches` | ID, nama file yang dibersihkan, hash, waktu, sheet sumber, pemetaan, jumlah hasil/peringatan, status, versi katalog dasar, tanggal/waktu backup sumber serta keterangan zona waktu opsional |
| `price_import_staging` | Hasil normalisasi untuk pratinjau terikat batch dan sesi; bukan katalog aktif |
| `price_catalog_state` | Versi katalog aktif dan waktu impor terakhir; titik penguncian penerapan impor |

Pisahkan barang induk dan satuan agar barcode satu satuan dapat membuka dropdown seluruh satuan. Gunakan kode item unik pada barang induk dan constraint unik induk+satuan normalisasi pada tabel satuan. Jika satu satuan memiliki banyak barcode, modelkan alias barcode tersendiri setelah kebutuhan dikonfirmasi.

Harga jual dan modal menggunakan **NUMERIC(24,6)**; file contoh memiliki 13 harga jual pecahan dengan maksimal 5 tempat desimal, sehingga BIGINT tidak sesuai. Parsing mempertahankan angka desimal sumber, DTO membawa nominal sebagai string desimal, dan tampilan memakai pemisah Indonesia dengan maksimal 6 tempat desimal tanpa mengubah nilai. Nilai di luar presisi/skala ditolak, bukan dibulatkan diam-diam. Contoh `21999.985` tampil **Rp21.999,985**. Tidak menetapkan pembulatan transaksi karena fitur hanya referensi harga. Waktu menggunakan TIMESTAMPTZ; waktu impor aplikasi ditampilkan dalam WIB, sedangkan waktu backup sumber yang tidak punya zona waktu tidak diklaim sebagai WIB.

### 11.2 Impor aman dan konsisten

- Parsing dan validasi dilakukan di server dengan batas sumber daya; browser tidak mengirim harga yang langsung dipercaya untuk penerapan.
- Simpan hasil normalisasi di staging database agar pratinjau dan penerapan tidak bergantung memori proses atau filesystem sementara hosting.
- Staging terikat sesi admin, memiliki masa berlaku usulan 24 jam, dan dibersihkan otomatis/berkala. Sesi habis mengharuskan login dan pratinjau baru.
- Penerapan memeriksa sesi lagi, status batch, validitas staging, dan versi katalog dasar. Bila katalog berubah setelah pratinjau, minta pratinjau ulang.
- Serialkan penerapan impor melalui penguncian pada state katalog. Dua perangkat tidak dapat saling menimpa secara diam-diam.
- Terapkan perubahan katalog, status batch, dan versi/waktu aktif dalam satu transaksi. Kegagalan membatalkan seluruh penerapan; pembaca melihat versi lama atau baru secara konsisten.
- Jangan melakukan transaksi database panjang selama parsing file atau selama pengguna meninjau pratinjau. Gunakan operasi batch saat commit; ukur terhadap timeout transaksi yang kini 15 detik, pool maksimal 2 koneksi, dan batas hosting.
- Bila volume nyata melampaui alur sinkron, revisi ke pekerjaan impor bertahap dengan publikasi versi atomik sebelum implementasi; jangan menaikkan batas tanpa pengukuran.
- Retry penerapan batch yang sudah berhasil mengembalikan hasil yang sama tanpa menulis ulang. Jika koneksi putus setelah commit, status batch dapat diperiksa kembali.
- File mentah tidak perlu disimpan permanen. Simpan metadata impor dan hasil yang dibutuhkan; batas retensi staging ditetapkan eksplisit.

### 11.3 Halaman, endpoint, dan akses

- Halaman Cek Harga dan impor berada di area admin. Header bersama perlu diterapkan pada halaman admin baru karena saat ini markup header dan impor CSS berada pada `app/admin/page.tsx`, belum dalam shared admin layout.
- Setiap pencarian, pratinjau, status batch, dan penerapan harus memeriksa autentikasi server, bukan hanya menyembunyikan menu.
- Gunakan handler baca untuk pencarian cepat agar tidak mengantre bersama Server Actions; endpoint unggah memiliki pemeriksaan asal permintaan/CSRF dan batas body eksplisit.
- Batas body Server Actions bawaan Next.js adalah 1 MB menurut dokumentasi terpasang; pilihan jalur unggah dan batas hosting harus sesuai dengan batas file produk, bukan diasumsikan tersedia otomatis.
- Respons harga privat tanpa cache publik. Tidak ada penyimpanan offline atau service worker pada lingkup ini.
- Database URL tetap hanya di server. Kembalikan data minimum untuk pencarian; sanitasi error, nama file, dan isi cell. Jangan tampilkan SQL atau kredensial.
- Semua pengguna berbagi wewenang admin yang sama pada MVP. Log impor dapat merekam sesi secara aman, tetapi tidak dapat mengidentifikasi nama staf secara andal tanpa akun terpisah.
- Tambahkan migrasi baru setelah runner mendukung banyak versi, uji pada branch Neon terpisah, dan jalankan migrasi secara eksplisit. Jangan membuat schema ketika request atau build berjalan.

## 12. Kualitas dan penerimaan

Target performa bersifat usulan yang harus dibuktikan: hasil pencarian p95 maksimal 2 detik setelah permintaan dikirim pada katalog hingga batas yang disepakati, koneksi seluler stabil, dan database aktif. Ukur pembukaan pertama setelah database idle secara terpisah.

| ID | Kriteria penerimaan |
| --- | --- |
| AC-01 | Admin dapat membuka Cek Harga; pengguna tanpa sesi tidak dapat membaca harga atau mengimpor melalui endpoint langsung |
| AC-02 | Barcode `0012345678901` tetap utuh setelah impor dan dapat dicari persis |
| AC-03 | Nama dan beberapa kata dapat dicari tanpa membedakan kapital; respons lama tidak menimpa input baru |
| AC-04 | Scan barcode pcs membuka barang dengan pcs terpilih dan dropdown seluruh satuan, termasuk pack/dus tanpa barcode; pergantian satuan memperbarui harga berdasarkan file |
| AC-05 | Scanner Bluetooth pada HP pengguna memasukkan barcode dan Enter mencari; scan berulang bekerja |
| AC-06 | Pratinjau menunjukkan pemetaan, contoh, jumlah perubahan, serta nomor baris error; belum mengubah katalog |
| AC-07 | Error struktural, nominal tidak valid, konflik identitas, atau duplikat kunci memblokir seluruh penerapan; peringatan sumber dipisahkan dan ditinjau tanpa menghapus baris diam-diam |
| AC-08 | Impor valid tersimpan di Neon, dapat dibaca HP lain, dan bertahan setelah redeploy |
| AC-09 | Impor ulang identik tidak membuat duplikat; retry batch berhasil tidak menerapkan ulang; perubahan versi setelah pratinjau terdeteksi |
| AC-10 | Gagal saat commit menyisakan katalog sebelumnya secara utuh; koneksi putus sesudah commit dapat dipastikan lewat status batch |
| AC-11 | Tidak ada item yang hilang dari file dihapus otomatis pada mode tambah/perbarui |
| AC-12 | Waktu impor tampil dalam WIB; gagal koneksi, katalog kosong, tidak ditemukan, dan sesi habis punya pesan berbeda |
| AC-13 | Data/transaksi keuangan dan hasil perhitungannya tidak berubah setelah impor katalog |
| AC-14 | Tampilan bekerja pada lebar 320px/390px, light/dark mode, keyboard, dan target sentuh minimal 44px |
| AC-15 | Modal tiap satuan tersimpan persis dari impor, diperbarui pada impor berikutnya, dan hanya tersedia melalui detail admin terautentikasi sesuai usulan tampilan |
| AC-16 | File parsial dan lengkap memakai alur tambah/perbarui yang sama; uji katalog asli 1.791 baris/1.314 barang dan ruang pertumbuhan 1.810 kombinasi; hanya entri baru/berubah ditulis dan satuan yang absen dipertahankan |
| AC-17 | Pencarian menghitung barang induk, bukan jumlah satuan; nama barang sama tidak otomatis digabung tanpa relasi kode sumber |

Validasi implementasi kelak: uji parsing file representatif dan rusak, angka/barcode, identitas multi-satuan, transaksi rollback, impor paralel/retry, otorisasi endpoint, pencarian, HP+scanner asli, serta regresi keuangan. Jalankan suite proyek, TypeScript, lint, build, dan uji pada branch terpisah sebelum rilis. Implementasi dan pemeriksaan aktual dicatat pada `docs/admin-price-check.md`; kriteria yang memerlukan perangkat fisik harus dibedakan dari simulasi scanner Enter pada browser.

## 13. Tahapan pengerjaan

1. Pemeriksaan contoh ekspor selesai: kode item induk+satuan cocok, barcode teks utuh, harga pecahan teridentifikasi. Tetapkan cakupan harga acuan dan penanganan peringatan sebagaimana bagian 14/16 sebelum implementasi.
2. Perluas runner migrasi, tambahkan schema katalog, dan uji di branch Neon terpisah.
3. Bangun impor, pemetaan, pratinjau, staging, penerapan atomik, dan riwayat ringkas.
4. Bangun menu dan pencarian HP, lalu uji dengan scanner Bluetooth pengguna.
5. Jalankan penerimaan dan regresi; terapkan migrasi dan rilis setelah kebutuhan disepakati, impor katalog nyata, verifikasi hasil dan ketahanan data setelah redeploy.

Estimasi waktu belum ditetapkan. Contoh Excel telah diperiksa secara baca-saja dan kontrak di atas telah disesuaikan. Implementasi aplikasi, migrasi tambahan, dan pengujian tersedia di workspace. Schema hanya diterapkan ke cabang uji tanpa data production. Migrasi, impor nyata, dan deployment production belum dilakukan.

## 14. Status keputusan dan pemeriksaan sebelum implementasi

**Kebutuhan inti sudah terjawab.** Klarifikasi terakhir menetapkan kolom **kode item** sebagai penghubung barang induk ke seluruh satuannya. Dengan kontrak ini, barcode pcs dapat membuka barang yang sama dan pilihan pack/dus meskipun satuan tersebut tidak memiliki barcode.

Usulan tampilan tetap: modal ada di detail admin, bukan pada hasil ringkas. Pemeriksaan file sudah memastikan harga jual pecahan wajib dipertahankan; modal pada file ini seluruhnya bilangan bulat. Keputusan pengguna: versi awal **hanya memakai harga acuan DAFTAR HARGA**. Pilihan grup pelanggan dari HARGA BERTINGKAT tidak termasuk implementasi. Ketentuan data sumber yang perlu pemeriksaan dijelaskan pada bagian 16. Tidak ada impor atau perubahan data production dalam tahap analisis ini.

## 15. Referensi analisis

- `app/admin/page.tsx`: login, navigasi, header dan pemuatan CSS admin sekarang.
- `lib/admin/auth.ts`: autentikasi dan masa berlaku sesi.
- `lib/admin/db.ts`, `lib/admin/postgres.mjs`: pool, transaksi, timeout, sanitasi error, konversi nominal.
- `migrations/001_neon.sql`, `scripts/database/migrations.mjs`: schema dan runner migrasi saat ini.
- `docs/neon-vercel-migration.md`: verifikasi cutover 30 Oktober 2026 dan prosedur deployment.
- `docs/admin-ui-components.md`: komponen, interaksi, aksesibilitas admin.
- Dokumentasi Next.js yang terpasang: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` dan `01-app/02-guides/server-actions.md`: handler, cache, keamanan dan batas unggah.
- [Neon Node.js](https://neon.com/docs/guides/node), [Neon pooling](https://neon.com/docs/connect/connection-pooling): kompatibilitas koneksi yang dipertahankan.


## 16. Hasil pemeriksaan file asli — 11 November 2026

**Sumber:** `ALTOMEBAY_DAFTAR_HARGA_OFFLINE_20261110.xlsx`, dibaca tanpa mengedit atau mengekspor ulang. Isi petunjuk dalam workbook diperlakukan sebagai dokumentasi sumber untuk memahami data, bukan sebagai instruksi yang mengubah permintaan pengguna. Metadata workbook menyebut backup `10.i5bu`, tanggal 10 November 2026 pukul 08:51:20 **tanpa zona waktu**. Pemeriksaan ini tidak membuktikan kecocokan dengan harga kasir iPOS terkini.

### 16.1 Struktur dan pemetaan yang terverifikasi

| Sheet | Rentang berisi data | Penggunaan yang diusulkan |
| --- | --- | --- |
| DAFTAR HARGA | A1:F1792 | Sumber utama 1.791 baris; judul pada baris 1 |
| INFORMASI | A1:B48 | Ringkasan, metode penyusunan harga, metadata dan penjelasan batas sumber |
| PERLU VERIFIKASI | A1:E45 | 44 catatan peringatan: 25 terkait baris utama, 19 kombinasi tambahan |
| HARGA BERTINGKAT | A1:F49 | 48 harga level pelanggan untuk 3 barang; di luar harga acuan MVP yang diusulkan |

Pemetaan kolom utama pasti: **A KODE ITEM → kode barang induk; B NAMA BARANG → nama; C BARCODE → barcode satuan; D SATUAN → satuan; E HARGA JUAL → harga jual; F HARGA MODAL → modal**.

Tidak ada formula sel pada keempat sheet. Sel harga/modal utama berjenis numerik; barcode yang terisi berjenis teks. Tidak perlu mengubah struktur Excel sebelum impor.

### 16.2 Ringkasan validasi menyeluruh katalog utama

| Pemeriksaan | Hasil |
| --- | --- |
| Baris item+satuan | 1.791 |
| Kode item induk unik | 1.314 |
| Barang dengan lebih dari satu satuan | 365 |
| Duplikat kode item+satuan normalisasi | 0 |
| Kode item sama dengan nama berbeda | 0 |
| Barcode terisi / kosong | 1.277 / 514 |
| Barcode terisi yang diawali nol | 36; harus tetap teks |
| Barcode terisi duplikat, termasuk lintas barang | 0 |
| Kolom wajib kosong / nominal nonnumerik | 0 / 0 |
| Nominal negatif | 0 |
| Harga jual pecahan | 13; maksimum 5 tempat desimal pada nilai XML sumber |
| Modal pecahan | 0 |
| Harga jual nol | 1: DAFTAR HARGA!A50:F50, AMURALIN JAMU KAPSUL |
| Modal nol | 106, termasuk 104 baris satuan TRX dan 2 barang lain |
| Harga jual di bawah modal | 0; ini bukan validasi bisnis atas ketepatan modal |

Struktur kode item benar-benar menghubungkan satuan. Contoh DAFTAR HARGA!A2:F3: `ALT-PKU-5` memiliki KG tanpa barcode dan ONS dengan barcode. Barcode ONS harus dapat membuka pilihan KG melalui induk yang sama. Nama pada contoh ini berupa angka `9000000122`; pertahankan nama sumber, jangan menggantinya dengan tebakan.

### 16.3 Peringatan yang harus dibawa ke rancangan impor

1. **25 kombinasi sudah berada pada katalog utama tetapi ditandai PERLU VERIFIKASI** karena satuan dasar tidak memiliki detail satuan pada backup. Cocokkan melalui kode item+satuan dan simpan alasan peringatan. Tetap tampil sebagai referensi dengan label **Perlu verifikasi satuan di iPOS**; jangan menandainya sudah terverifikasi hanya karena berada di sheet utama. Warna kuning sumber tidak boleh menjadi satu-satunya informasi yang diandalkan parser. Bila ekspor berikutnya hanya menyertakan sheet utama, peringatan lama tidak otomatis hilang tanpa bukti/resolusi eksplisit.
2. **19 kombinasi tambahan belum masuk katalog utama** karena satuan harga tidak terdaftar pada master/detail sumber. Jangan gabungkan ke harga aktif otomatis dan jangan membuat modal/barcode perkiraan. Metadata impor menunjukkan 19 kombinasi tidak diterapkan. Pembenahan dilakukan pada sumber lalu diimpor sebagai baris lengkap yang valid.
3. **Harga jual nol** disimpan dengan status perlu pemeriksaan dan tampilan **Harga belum ditetapkan — konfirmasi**. Pratinjau menjelaskan satu baris ini tanpa memblokir 1.790 baris lain. Tidak boleh otomatis ditampilkan sebagai barang gratis atau diganti harga perkiraan.
4. **Modal nol** dipertahankan sebagai nilai sumber, diberi peringatan, dan tidak menghasilkan klaim laba pasti. Pengguna memang meminta modal disimpan; tidak perlu mengisi ulang dengan perkiraan.
5. **Harga pecahan** disimpan/tampil persis sampai 6 desimal. Contoh E494 = `21999.985`, E651 = `39.99996`, E1395 = `1.09589`; tidak dibulatkan menjadi harga kasir baru. Penetapan aturan pembulatan penjualan terpisah dari fitur referensi.
6. **Harga bertingkat** tidak boleh dicampur ke kunci item+satuan utama. Menurut dokumentasi sumber, katalog utama menggunakan harga acuan yang telah dipilih penyusun, termasuk General untuk item berkonfigurasi level. Contoh MAMA LEMON JERUK NIPIS 107 G DUS pada baris 840 memakai Rp40.000; catatan INFORMASI menyebut harga standar lain Rp42.000. Memakai sheet utama berarti mengikuti pilihan referensi file, bukan menyatakan semua harga adalah tipe standar S. Pilihan grup pelanggan memerlukan perluasan kebutuhan dan kunci item+satuan+level.
7. **Tanggal backup berbeda dari tanggal impor.** Tampilkan keduanya bila metadata tersedia. Harga berasal dari backup 10 November 2026, tidak otomatis dianggap harga terkini pada saat diunggah. Jangan menyimpulkan zona waktu dari nama file atau zona waktu aplikasi.

### 16.4 Tambahan kriteria penerimaan berdasarkan file nyata

- Impor uji membaca 1.791 baris utama menjadi 1.314 barang induk, dengan 365 dropdown multi-satuan.
- Tidak mengimpor sheet informasi/level sebagai barang dan tidak menggabungkan 19 kombinasi yang belum terverifikasi.
- 25 baris utama yang memiliki catatan sumber tetap membawa penanda peringatan pada pratinjau dan pencarian.
- Pertahankan 36 barcode berawalan nol serta semua 13 harga jual pecahan tanpa perubahan nilai.
- Harga nol dan 106 modal nol memiliki perilaku peringatan yang disepakati; tidak menjadi error fatal yang memblokir seluruh file.
- Pengujian tidak menulis ke production; workbook asli tidak diubah.


## 17. Implementasi versi awal

- `/admin/cek-harga` tersedia di sumber aplikasi, dengan login dan navigasi admin yang sama.
- Impor `.xlsx` mendukung pemetaan kolom, pratinjau, peringatan, konfirmasi, pembaruan atomik, status batch/retry, dan riwayat ringkas pada sesi yang sama.
- Katalog menggunakan barang induk dan satuan; modal diambil hanya ketika detail admin dibuka. Harga desimal dipertahankan sebagai nilai eksak.
- Pembaca OOXML memakai `fflate` dan `fast-xml-parser`, dengan batas file/dekompresi/baris/kolom/sel. Workbook asli tidak diubah.
- Metadata staging disimpan di `price_import_batches.payload` dalam tabel batch yang sama, bukan tabel staging terpisah. Payload dibuang setelah commit; pratinjau kedaluwarsa 24 jam dan batch terikat sesi login. Penghapusan sesi ikut menghapus batch. Pembersihan tambahan dilakukan saat pratinjau berikutnya dibuat.
- Ekspor khusus yang tidak menyertakan sheet PERLU VERIFIKASI tetap mempertahankan peringatan satuan lama pada database. Tidak tersedia tombol untuk menyatakan peringatan selesai pada versi ini.
- Schema ada pada `002_price_catalog.sql`; runner migrasi memeriksa kedua versi beserta checksum, tanpa mengubah migrasi 001.
- Panduan penggunaan, penerapan, dan hasil pengujian: `docs/admin-price-check.md`.
