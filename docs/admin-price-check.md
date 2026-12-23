# Cek Harga Admin

Fitur cadangan di `/admin/cek-harga` untuk melihat harga jual dari HP dengan internet seluler ketika komputer toko tidak dapat dipakai. Menu Cek Harga ada di navigasi admin pada desktop dan HP. Login menggunakan password admin yang sudah ada.

## Penggunaan

1. Masuk ke admin, pilih **Cek Harga**.
2. Ketik barcode/kode item/nama barang. Dua karakter memicu pencarian setelah jeda singkat; Enter mencari langsung, termasuk kode pendek.
3. Scanner Bluetooth yang bekerja sebagai keyboard dapat memasukkan barcode pada kolom pencarian lalu mengirim Enter. Tombol Hapus mengosongkan kolom dan memulihkan fokus.
4. Barcode yang cocok tepat memilih satuan terkait. Dropdown menampilkan semua satuan barang tersebut, termasuk yang tidak mempunyai barcode. Jika nama cocok dengan barang multi-satuan, pilih satuannya terlebih dahulu.
5. **Lihat modal** memuat modal satuan terpilih dari endpoint detail admin. Modal tidak disertakan pada respons pencarian ringkas.

Harga dan modal berasal dari file sumber. Sistem tidak menghitung konversi kemasan, harga kasir baru, laba, atau pembulatan transaksi. Harga pecahan ditampilkan sampai enam desimal tanpa mengubah nilainya. Harga jual nol diberi pesan **Harga belum ditetapkan — konfirmasi**. Modal nol dan satuan yang memiliki catatan sumber tetap diberi peringatan.

## Impor

Pilih **Impor Excel**, unggah `.xlsx`, dan buat pratinjau. Format contoh memakai sheet DAFTAR HARGA dengan enam kolom: KODE ITEM, NAMA BARANG, BARCODE, SATUAN, HARGA JUAL, HARGA MODAL. Pemetaan kolom dan baris judul dapat disesuaikan sebelum membuat pratinjau ulang. Simpan barcode sebagai teks Excel agar nol awal tetap utuh.

Sheet INFORMASI menyediakan metadata backup. PERLU VERIFIKASI menyediakan penanda pada satuan yang sudah ada di daftar utama; kombinasi yang hanya ada di sheet tersebut tidak ditambahkan ke katalog. HARGA BERTINGKAT tidak digunakan, sesuai keputusan pemilik. Tulisan **OFFLINE** pada nama workbook tidak berarti aplikasi web dapat dipakai tanpa internet.

Pratinjau memuat jumlah baru/berubah/tetap, contoh harga dan modal, serta peringatan sumber. Tinjau lalu centang pernyataan pemeriksaan dan pilih **Terapkan Impor**. Error struktural memblokir seluruh penerapan; peringatan modal/harga nol tidak menghilangkan baris secara diam-diam. Jika koneksi putus ketika menerapkan, gunakan **Periksa status impor**. Mengulangi penerapan batch yang sama tidak menulis ulang data.

Pilihan **Tambah / perbarui** mendukung file parsial: barang dan satuan yang absen tetap disimpan. Pilihan **Ganti seluruh katalog** membutuhkan file lengkap: setelah pratinjau dan persetujuan, seluruh katalog Cek Harga diganti hanya dengan baris dari sheet harga utama file tersebut. Pratinjau menampilkan jumlah satuan lama yang akan dihapus. Konflik barcode dengan barang lama yang digantikan tidak memblokir mode ini; konflik di dalam file tetap ditolak. Peringatan lama juga diganti dengan peringatan dari file terbaru. Penggantian berlangsung dalam satu transaksi sehingga kegagalan mengembalikan katalog lama. Mode tersimpan pada batch pratinjau dan tetap memakai pemeriksaan versi serta retry idempotent. Transaksi keuangan tidak disentuh. Jika komputer toko mengubah kode item atau nama satuan, sistem dapat melihatnya sebagai identitas baru; periksa pratinjau agar tidak menambah identitas yang keliru. Perubahan di iPOS baru tersedia di web setelah impor terbaru diterapkan.

Waktu impor ditampilkan dalam WIB. Metadata backup sumber ditampilkan terpisah; zona waktu yang tidak disebut oleh sumber tidak diasumsikan sebagai WIB. Impor terakhir bukan jaminan semua harga diperbarui pada tanggal tersebut, terutama jika file parsial/backup lama digunakan. Setiap satuan memiliki waktu pembaruan sendiri.

## Penerapan ke lingkungan aplikasi

Implementasi tersedia di workspace. Production belum dimigrasikan atau dideploy untuk fitur ini.

1. Pastikan `DATABASE_URL` pooled dan `DATABASE_URL_UNPOOLED` direct menunjuk database/branch yang sama, dengan password admin existing dipertahankan.
2. Tinjau migrasi `migrations/002_price_catalog.sql`. Migrasi ini hanya menambah tabel katalog/batch; tidak mengubah transaksi keuangan, sesi login existing, atau migrasi 001.
3. Jalankan `npm run db:migrate` pada environment tujuan secara eksplisit, kemudian `npm run db:migrate -- --check`. Runner memeriksa checksum berurutan. Build/request tidak menjalankan migrasi.
4. Deploy aplikasi, masuk ke admin, dan impor file melalui pratinjau. Verifikasi barcode, satuan, harga pecahan, modal, dan waktu backup. Lakukan pembandingan keuangan dan pemeriksaan persistence setelah redeploy.

Jangan mengarahkan `.env.local` production ke cabang pengujian atau menyalin koneksi/private fixture ke repository. Cabang uji yang dibuat pada pengerjaan ini adalah **schema-only**, tanpa salinan baris production, dan kedaluwarsa otomatis. Kredensial uji disimpan terpisah secara privat.

Untuk membatalkan rilis UI, gunakan versi aplikasi sebelumnya. Tabel tambahan dapat tetap tersimpan; tidak perlu menghapus data atau mengubah checksum migrasi yang telah diterapkan. Pemulihan harga yang salah dilakukan lewat impor file benar dan pratinjau, bukan restore keuangan toko.

## Batas dan akses

- File maksimal 3 MB, 10.000 baris data, 40 kolom/sheet, 12 sheet, 160.000 sel, 256 anggota arsip, dan 24 MB isi terdekompresi. Formula pada kolom yang dipakai, macro, deklarasi entitas XML, workbook eksternal, serta barcode numerik ditolak. Parser tidak mengeksekusi konten workbook.
- Harga memakai NUMERIC(24,6), dikirim sebagai string desimal. Nilai di luar skala/kapasitas ditolak. Notasi eksponen pada sumber numerik perlu diekspor menjadi angka desimal tetap.
- Semua endpoint memeriksa sesi admin; mutasi memeriksa Origin terhadap authority HTTP dan protokol permintaan. Respons privat `no-store`. Tidak ada database URL di browser.
- Pratinjau terikat sesi login, masa berlaku 24 jam; sesi admin sendiri berlaku 8 jam. Maksimal lima pratinjau aktif per sesi. Payload dibuang saat commit. Batch berhasil berumur maksimal 30 hari dan ikut dihapus jika sesi dihapus; riwayat UI hanya untuk sesi yang sedang digunakan.
- Penerapan mengunci versi katalog dan batch, menggunakan satu transaksi dan operasi SQL batch. Preview yang tertinggal ditolak agar harga tidak ditimpa dari ringkasan lama.
- Akses admin saat ini memakai password bersama, sehingga tidak menyediakan pembatasan modal per staf atau identitas orang pada riwayat impor.
- Belum ada mode offline, kamera, penonaktifan barang, penghapusan peringatan manual, harga grup pelanggan, atau sinkronisasi otomatis ke iPOS.

## Validasi

Pengujian otomatis berada pada `tests/prices.test.mjs`, memakai PostgreSQL embedded melalui PGlite dan fixture kecil buatan. Pemeriksaan Excel asli bersifat opt-in:

```sh
PRICE_TEST_XLSX=/absolute/path/catalog.xlsx npm test
```

Pengujian HTTP/live Neon terpisah:

```sh
node tests/prices-e2e.mjs /private/path/test-env.json /absolute/path/catalog.xlsx
```

Script menolak target yang sama dengan environment aplikasi, memakai password sementara pada proses server uji, dan memerlukan schema tujuan yang sudah siap. Untuk cabang schema-only, baris riwayat migrasi tidak ikut disalin: baseline migrasi yang diwarisi harus diverifikasi sebelum versi baru diterapkan. Jangan melakukan registrasi baseline ini pada database lain secara sembarang.

Pemeriksaan browser opsional memakai `PRICE_PLAYWRIGHT_MODULE` yang menunjuk Playwright terpasang, `PRICE_BROWSER_CHANNEL=chrome` bila menggunakan Chrome lokal, dan `PRICE_SCREENSHOT_DIR` untuk hasil pemeriksaan privat.

Hasil pada 11 November 2026:

- Parsing file asli: 1.791 entri, 1.314 barang induk, 514 barcode kosong, 36 barcode berawalan nol, 13 harga jual pecahan; 25 catatan satuan, 106 modal nol dan satu harga nol menghasilkan 132 peringatan. Sebanyak 19 kombinasi di luar sheet utama tidak dipublikasikan.
- Pengujian database mencakup pembaruan parsial, nominal eksak, wildcard literal, pengelompokan satuan, barcode konflik, session ownership, rollback insert/update, migrasi idempotent, versi pratinjau, dan retry.
- Live Neon melalui HTTP berhasil mengunggah, meninjau dan menerapkan Excel asli. Retry paralel pada batch yang sama memberi hasil sama; dua batch dari versi sama menghasilkan satu penerapan berhasil dan satu konflik versi. Data tetap ada setelah server dimulai ulang. Snapshot keuangan sebelum/sesudah identik.
- Browser Chrome menguji Enter sebagai input scanner, dropdown satuan tanpa barcode, modal, pemetaan/unggah, pemeriksaan peringatan, konfirmasi penerapan, harga nol, dan reflow pada 320/390/768/1440px. Pemeriksaan perangkat scanner Bluetooth fisik masih perlu dilakukan pada HP pemilik.
- Suite regresi, TypeScript, ESLint dan build production diperiksa. Tidak ada impor, migrasi, restore, atau deployment production pada pengerjaan fitur ini.

Pembaca Excel menggunakan `fflate` dan `fast-xml-parser`; dokumentasi resminya berada di [fflate](https://github.com/101arrowz/fflate) dan [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser). Pemeriksaan dependensi baru tidak melaporkan advisory pada paket baru; advisory dependency existing berada di luar perubahan ini.
