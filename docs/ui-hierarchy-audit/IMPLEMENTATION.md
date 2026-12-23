# Implementasi prioritas audit UI

12 November 2026, WIB. Perbaikan berdasarkan delapan temuan pada laporan awal. Tidak ada perubahan database, autentikasi atau perhitungan transaksi dalam pekerjaan ini.

Pembaruan atas permintaan pemilik: tombol play/jeda pada running text paling atas dihapus agar tidak mengganggu komposisi teks. Bar kembali memakai lebar penuh, tetap berhenti saat hover/fokus dan mengikuti reduced-motion. Pemilik selanjutnya meminta kontrol galeri hero ikut dihapus; kedua area kini tanpa tombol play/jeda, tetap memakai pause saat hover/fokus serta fallback reduced-motion. Dengan keputusan ini, temuan audit mengenai kontrol jeda eksplisit pada announcement dan galeri tidak lagi dinyatakan selesai; catatan verifikasi kedua tombol di bawah merekam versi sebelum permintaan tersebut.

| Temuan awal | Implementasi | Verifikasi |
| --- | --- | --- |
| HIGH: nama tombol refresh hilang | Refresh katalog menggunakan `AppIconButton` dengan label Muat ulang status katalog. | Nama muncul pada accessibility tree. |
| HIGH: autoplay tanpa kontrol jeda | Komponen `Marquee` memberikan tombol Jeda/Lanjutkan terpisah untuk pesan toko dan galeri. Status jeda tidak bergantung pada hover/fokus; fallback reduced-motion lama tetap dipakai dan kontrol disembunyikan saat animasi dimatikan. | Pada hasil build produksi, kedua track terukur `paused` setelah tombol dipakai dan `running` setelah dilanjutkan. |
| HIGH: error riwayat tanpa pemulihan | Petunjuk pemulihan dan tombol Muat ulang riwayat dengan status pending/disabled. | Fixture memaksa request gagal; tombol berganti Memuat riwayat… selama request dan tersedia lagi setelah gagal. |
| MEDIUM: aksi pencatatan terlalu rendah dan duplikat | Satu pasangan tombol tetap di heading pada seluruh ukuran; area duplikat setelah grafik dihapus. | Pada 320px Catat Pemasukan berada di y=396,8px (sebelumnya 1773,5px); pada 390px y=308,8px (sebelumnya 1649,5px). |
| MEDIUM: impor menggeser pencarian | Impor tampil dalam `AppDialog wide` yang sudah dimiliki proyek. | Native dialog tampil, halaman di belakang inert; Escape menutup dan mengembalikan fokus ke Impor Excel. |
| MEDIUM: H3 mengalahkan H2 | H3 panel impor 16px, H2 dialog 20px, scoped dalam CSS harga. | Computed style 16px/20px pada 320, 390, 768, 1440px. Ukuran eksplisit menghindari konflik nama `text-base` dengan token warna base proyek. |
| MEDIUM: input mobile 14px | `.app-control` berukuran 1rem di bawah 640px, skala desktop tetap. | Computed 16px pada 320/390px dan 14px pada 768/1440px. Safari fisik belum diuji. |
| LOW: spesifikasi aset tampil ke pelanggan | Catatan visual menjadi Ilustrasi sementara; label konteks tetap tersedia untuk aksesibilitas. | Accessibility tree tidak lagi menampilkan dimensi aset sebagai konten pelanggan. Spesifikasi produksi tetap di dokumentasi aset. |

## Pemeriksaan

- `npm run lint`: lulus.
- `npx tsc --noEmit`: lulus.
- `npm test`: 17 lulus, 2 opsional dilewati, 0 gagal.
- `npm run build`: lulus termasuk kompilasi, TypeScript dan generasi halaman. Build awal dengan jaringan terbatas dihentikan setelah tidak menghasilkan kemajuan; build dengan akses jaringan untuk font proyek berhasil.
- `git diff --check`: lulus.
- Hasil build dijalankan dengan `npm run start -- --hostname 127.0.0.1 --port 3001`. Landing page dan login aktual berhasil dibuka.
- Landing hasil build diuji pada 320/390/768/1440px tanpa overflow horizontal dokumen. Dashboard dan dialog impor pada salinan fixture juga diuji pada empat lebar tersebut tanpa overflow horizontal dokumen.
- Selector tutup dialog dalam `tests/prices-e2e.mjs` disesuaikan dengan primitive dialog. E2E impor dengan database dan file pemilik tidak dijalankan ulang karena audit ini tidak melakukan impor aktual.

Visual admin setelah login diverifikasi memakai salinan fixture terisolasi port 3104 dengan aksi penyimpanan dinonaktifkan, seperti audit awal. Data contoh bukan data keuangan asli. Produksi setelah login, pembaca layar fisik, preferensi reduced-motion runtime, zoom 200% dan scanner fisik tetap berada di luar verifikasi ini; perbaikan ini tidak berarti sertifikasi WCAG menyeluruh.

## Bukti sesudah perbaikan

- [Dashboard ponsel](dashboard-fixed-390.png)
- [Dialog impor dan pemulihan error](import-fixed-390.png)
- [Pengukuran layout sesudah perbaikan](viewport-checks-fixed.json)

Temuan awal sudah ditindaklanjuti pada cakupan ini, dengan pengecualian kontrol announcement dan galeri sesuai permintaan pemilik yang dicatat di atas. Batas verifikasi tetap berlaku. Laporan awal disimpan sebagai catatan sebelum perbaikan.
