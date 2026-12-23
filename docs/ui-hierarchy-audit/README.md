# Audit hierarki UI Altomebay

> Pembaruan 12 November 2026: delapan temuan di bawah sudah ditindaklanjuti. Lihat [hasil implementasi dan verifikasi](IMPLEMENTATION.md). Isi audit awal dipertahankan sebagai bukti kondisi sebelum perbaikan.

Tanggal laporan: 12 November 2026, WIB. Pemeriksaan dimulai 11 November dan berlanjut setelah pergantian hari.

## Ruang lingkup dan metode

Landing page `/`, login `/admin`, dashboard keuangan, dialog pemasukan/pengeluaran, serta `/admin/cek-harga`: pencarian, pemilihan satuan, detail modal dan panel impor. Audit terhadap kondisi antarmuka saat ini, bukan review selisih perubahan Git.

Stack: Next.js 16.2.10 App Router, React 19, Tailwind 4, CSS semantic tokens, Lucide, Radix dan React DayPicker. Konvensi yang dibaca: `AGENTS.md`, `CLAUDE.md`, `PROJECT_CONTEXT.md`, `docs/design-system-audit.md`, `docs/admin-ui-components.md`, serta panduan Next.js lokal `node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md`. Kepadatan tombol yang sudah ditetapkan proyek, font, identitas merah dan gaya visual tidak dinilai sebagai kesalahan selera.

Skill yang dipasang melalui helper resmi `skill-installer` dari repositori [jakubkrehel/skills](https://github.com/jakubkrehel/skills): `better-interface`, `better-accessibility`, `better-layout`, `better-writing`, `better-typography`, `better-colors`, `better-ui`. Ketujuhnya berada di `/Users/maulanabayu/.codex/skills/`. Audit memakai format dan peringkat gabungan `better-interface`, dengan aturan masing-masing domain dibaca langsung. Skill lain dalam koleksi tersebut tidak dipasang karena tidak diperlukan untuk audit ini.

Landing page dan login diperiksa pada server proyek asli `http://localhost:3000`. Untuk visual admin setelah login, digunakan salinan terisolasi di `/private/tmp/altomebay-ui-hierarchy-audit`, port 3104: komponen/CSS disalin, halaman pratinjau membuka komponen admin, sedangkan aksi server dan permintaan harga diganti fixture. Tidak ada berkas lingkungan yang disalin; tidak ada koneksi database maupun penyimpanan transaksi. Salinan ini khusus alat audit, bukan perubahan aplikasi yang akan dirilis.

Temuan visual admin berlaku pada komponen dengan fixture tersebut. Autentikasi, data produksi, ketepatan hasil API, keberhasilan impor Excel dan persistensi tidak divalidasi dalam audit UI ini. Substate pratinjau impor setelah unggah ditelaah dari sumber saja. Tidak ada perbaikan kode aplikasi yang diterapkan: permintaan audit menghasilkan laporan dan bukti untuk ditinjau, mengikuti aturan review read-only dari skill.

| Domain | Bukti yang diperiksa | Hasil |
| --- | --- | --- |
| Accessibility | Nama kontrol pada accessibility tree/DOM, `Button`, menu mobile, native dialog, label form, aturan reduced-motion, animasi marquee | 2 temuan HIGH; pemeriksaan keyboard berupa sampel, bukan sertifikasi WCAG |
| Layout | `dashboard.tsx`, `admin.css`, `price-checker.tsx`, geometri pada 320/390/768/1440px | 2 temuan MEDIUM |
| Writing | Copy publik/placeholder, label tombol, keadaan kosong/error dashboard dan cek harga, kegagalan riwayat impor | 1 HIGH, 1 LOW |
| Typography | `typography.css`, `admin-ui.css`, heading panel impor dan ukuran input hasil render | 2 MEDIUM |
| Colors | `globals.css`, `theme.css`, pasangan warna solid pada tampilan terang/gelap, CTA primer | Tidak ada temuan pada sampel terukur; cakupan kontras terbatas |
| UI polish | `Button`, `ThemeToggle`, dialog/Radix popup, hero, state hover/pressed/disabled dan CSS motion | Tidak ada temuan tambahan yang cukup terverifikasi; autoplay dimiliki domain accessibility |

## Temuan terurut

Peringkat mengikuti skill: HIGH untuk penghalang aksesibilitas atau error tanpa jalan pemulihan; MEDIUM untuk gangguan hierarki dan efisiensi; LOW untuk masalah terbatas. Satu akar masalah disatukan dalam satu baris.

| Severity | Domain | Lokasi | Before — kondisi saat ini | After — rekomendasi | Why — dampak |
| --- | --- | --- | --- | --- | --- |
| HIGH | Accessibility | `components/ui/Button.tsx:5`, `components/ui/Button.tsx:10`; pemanggil `app/admin/cek-harga/price-checker.tsx:79` | Pemanggil memberi `aria-label="Muat ulang status katalog"`, tetapi `Button` hanya mengambil properti tertentu dan tidak meneruskannya ke elemen HTML. DOM aktual berupa `<button><span><svg aria-hidden="true">…</svg></span></button>` tanpa teks/nama; tree menampilkan tombol tanpa nama. | Gunakan `AppIconButton` yang sudah tersedia dengan `label="Muat ulang status katalog"` untuk aksi ikon ini. Jika Button juga perlu menerima atribut native di pemanggil lain, teruskan atribut yang sesuai dengan elemen HTML-nya. | WCAG 4.1.2: pembaca layar tidak dapat mengetahui tujuan kontrol. Menambahkan aria-label di pemanggil saja tidak memperbaiki DOM. |
| HIGH | Accessibility | `app/globals.css:1058`, `components/layout/AnnouncementBar.tsx:10`; `components/sections/hero.css:61`, `components/sections/Hero.tsx:36` | Announcement berjalan `32s linear infinite`; galeri `40s linear infinite`. Keduanya berhenti hanya saat hover/focus, tanpa tombol jeda yang terlihat. Runtime mengonfirmasi kedua animasi infinite. | Pilihan paling murah: hapus autoplay dan tampilkan konten statis/scroll manual dengan petunjuk gulir. Jika autoplay dipertahankan, berikan kontrol Jeda/Lanjutkan yang terlihat, dapat dipakai keyboard dan menyimpan status jedanya. Pertahankan reduced-motion. | WCAG 2.2.2: gerakan otomatis lebih dari lima detik perlu mekanisme jeda/stop; pengguna tidak semestinya harus terus menahan fokus di area bergerak. |
| HIGH | Writing | `app/admin/cek-harga/price-import.tsx:16`, `app/admin/cek-harga/price-import.tsx:64` | Saat history request gagal, hanya muncul “Riwayat impor belum dapat dimuat.” Tidak ada petunjuk atau tombol untuk memulihkan. Simulasi gagal di fixture memperlihatkan pesan ini. | Tambahkan “Coba muat ulang riwayat impor.” dan tombol “Muat ulang riwayat” yang memanggil `loadHistory()`, dengan status pending/error yang sesuai. | Aturan skill: error yang tidak menyebut cara pulih adalah HIGH. Mengunggah/menerapkan impor baru bukan langkah pemulihan yang tepat untuk sekadar membaca riwayat. |
| MEDIUM | Layout | `app/admin/dashboard.tsx:59`, `app/admin/dashboard.tsx:60`, `app/admin/admin.css:150` | Desktop mengulang pasangan tombol pencatatan di heading dan setelah grafik. Di bawah 640px, tombol heading disembunyikan; satu-satunya pasangan ada setelah KPI dan grafik. Pada fixture 320px, Catat Pemasukan berada di y=1773,5px; pada 390px y=1649,5px, viewport tinggi 900px. | Gunakan satu area aksi pencatatan sebelum filter/KPI, tetap terlihat dalam urutan dokumen pada mobile; hapus pasangan duplikat di bawah grafik. Pertahankan pemasukan primer dan pengeluaran sekunder. | Aksi kerja rutin membutuhkan beberapa kali scroll di mobile; desktop menerima pengulangan penekanan yang tidak menambah fungsi. Ini masalah efisiensi, bukan kontrol yang tidak dapat dijangkau. |
| MEDIUM | Layout | `app/admin/cek-harga/price-checker.tsx:81`, `app/admin/cek-harga/price-checker.tsx:82` | Panel impor diletakkan sebelum pencarian. Pada 320px kolom pencarian awalnya y=645px, menjadi y=1181px setelah panel impor awal terbuka; panel peringatan/pratinjau dapat membuatnya makin panjang. | Jadikan impor alur terpisah melalui `AppDialog wide` yang sudah ada, atau letakkan panel impor setelah area pencarian/hasil. Untuk dialog, pemindahan fokus dan pengembalian ke pemicu mengikuti primitive proyek. | Tugas utama halaman adalah cek harga. Alur pemeliharaan katalog menggeser tugas utama dari area awal dan mencampurkan dua konteks kerja. |
| MEDIUM | Typography | `app/admin/admin.css:168`; `app/admin/cek-harga/price-import.tsx:54`, `app/admin/cek-harga/price-import.tsx:64`; `app/typography.css:60` | Judul panel H2 ditetapkan 20px, tetapi H3 riwayat/kesalahan tanpa ukuran admin mewarisi 24px pada mobile dan skala 30px pada desktop. Runtime 320px: “Impor daftar harga” 20px, “Impor terakhir pada sesi ini” 24px. | Tambahkan role H3 admin di stylesheet admin memakai langkah yang sudah ada, misalnya `text-base`/16px dan `font-semibold`, sehingga subjudul lebih kecil dari H2 20px. Batasi scope ke admin/panel impor. | Anak bagian terlihat lebih dominan daripada judul induknya. Perbaikan sebaiknya pada aturan admin, tanpa mengubah skala heading landing page. |
| MEDIUM | Typography | `components/ui/admin/admin-ui.css:4`; konsumen `app/admin/login.tsx`, form transaksi dan `#price-search` | `.app-control` memakai `text-sm`. Computed font input login, nominal dan pencarian pada layar sempit adalah 14px. | Pakai role input mobile 16px, misalnya `text-base sm:text-sm`, dengan override yang berlaku pada CSS admin. | Aturan skill menetapkan 16px untuk input iOS agar fokus tidak memicu zoom halaman. Ukuran 14px terukur; perilaku zoom Safari pada perangkat fisik belum diuji. |
| LOW | Writing | `components/ui/AssetNote.tsx:1`; konsumen kategori, promo dan About | Catatan publik memuat “Placeholder”, spesifikasi “Foto kategori” dan dimensi seperti `600 × 600 px` atau `1600 × 640 px desktop`. Catatan ini terlihat dalam halaman dan accessibility tree. | Pertahankan label jujur “Ilustrasi sementara” selama aset belum final; pindahkan dimensi dan instruksi produksi ke `public/assets/README.md`. Jangan mengarang foto atau promo aktual. | Label ilustrasi memang konvensi proyek dan tidak dipersoalkan. Detail produksi aset tidak membantu pelanggan memilih kategori, layanan atau lokasi, serta menambah kebisingan visual. |

## Hierarki yang disarankan

Ini rekomendasi urutan untuk perbaikan, bukan perubahan yang sudah diterapkan.

| Halaman | Urutan prioritas |
| --- | --- |
| Landing page | Identitas toko → manfaat utama → satu CTA primer Jelajahi kategori dan CTA kontak sekunder → kategori → layanan → alasan/cerita → lokasi dan kontak. Pertahankan keputusan bisnis mengenai lokasi section promo; audit ini tidak membenarkan menghapus section hanya berdasarkan selera. |
| Dashboard | Judul dan konteks → satu area Catat Pemasukan/Catat Pengeluaran → filter periode → KPI → grafik → riwayat. |
| Cek harga | Judul → pencarian → hasil (nama barang → satuan → harga jual → metadata → detail modal). Status katalog menjadi informasi pendukung; impor menjadi alur terpisah. |
| Impor | Judul → file dan aturan dasar → pemetaan → ringkasan perubahan → kesalahan/peringatan → konfirmasi peninjauan → satu tindakan penerapan. H3 tetap di bawah H2 secara visual. |

## Verifikasi

### Pemeriksaan yang dijalankan

- Server asli: landing page dan login berhasil dibuka. Layout landing diperiksa pada 320, 390, 768, 1440px. Tidak ada overflow horizontal dokumen: scrollWidth sama dengan clientWidth, masing-masing 305, 375, 753, 1425px pada browser dengan scrollbar 15px.
- Pratinjau admin memakai `npm run dev -- --webpack --hostname 127.0.0.1 --port 3104`. Mode webpack dipakai setelah Turbopack menolak symlink dependensi di salinan sementara. Ini masalah alat pratinjau, bukan temuan UI aplikasi.
- Dashboard dan cek harga dengan fixture: empat ukuran yang sama, semua tanpa overflow horizontal dokumen. Angka mentah ada di [viewport-checks.json](viewport-checks.json).
- Dashboard: state berisi, loading singkat, kosong melalui Hari Ini, serta error melalui periode fixture Oktober diperiksa. Error dashboard menyediakan “Coba lagi”. Dialog pemasukan dan pengeluaran terbuka; label form terbaca. Escape pada dialog pemasukan menutup dialog dan mengembalikan fokus ke Catat Pemasukan. Pemeriksaan ini tidak mencakup semua kontrol/popup.
- Menu mobile: buka menu, fokus ke Kategori, tekan Escape; `aria-expanded` kembali false dan fokus kembali ke Buka menu.
- Cek harga: input contoh “minyak” → hasil barang → pilih BTL → buka detail modal. Keadaan awal, loading, panel impor awal dan error riwayat memakai fixture diperiksa. Tidak ada file pengguna diunggah dan tidak ada penerapan impor.
- Accessibility tree dan DOM hasil render mengonfirmasi nama tombol refresh hilang. Source dan computed animation mengonfirmasi 32s/40s infinite, dengan tombol halaman hanya Mode gelap dan Buka menu pada mobile, tanpa kontrol jeda.
- Ukuran H2/H3 dan ukuran input diambil dari `getComputedStyle`, bukan perkiraan screenshot.
- `npm run lint`: lulus, exit 0.
- `npx tsc --noEmit`: lulus, exit 0. Pemeriksaan statis yang lulus tidak membatalkan temuan DOM tombol tanpa nama.

### Sampel kontras

Rasio dihitung dengan luminansi sRGB WCAG dari pasangan warna solid yang diperiksa pada CSS/DOM. Seluruh sampel berikut melewati 4,5:1 untuk teks normal. Ini bukan audit semua piksel/warna.

| Foreground / background | Rasio | Lokasi sampel |
| --- | --- | --- |
| `#4b5563` / `#ffffff` | 7,56:1 | Caption dan teks sekunder pada permukaan terang solid |
| `#a8a8ad` / `#1f1f20` | 6,96:1 | Teks sekunder landing gelap |
| `#a8a8ad` / `#272729` | 6,30:1 | Teks sekunder pada permukaan gelap |
| `#ffffff` / `#c62f2b` | 5,46:1 | CTA primer; endpoint gradient paling terang |
| `#ffffff` / `#aa2421` | 7,04:1 | Endpoint CTA lebih gelap |
| `#ffe5e3` / `#762622` | 8,48:1 | Teks promo terang |

Background hero terang berupa gradient; pasangan hero-description terhadap warna putih leluhur tidak dianggap bukti rasio aktual gradient. Header transparan, seluruh focus ring, batas input, semua state popup dan warna di atas peta/gambar belum diukur lengkap.

### Not verified

- VoiceOver/NVDA nyata, urutan Tab lengkap seluruh flow, pengumuman live region berulang, semua focus indicator dan forced-colors.
- Browser zoom 200%, pembesaran teks 200%, override text-spacing, pseudo-localization dan RTL. Uji viewport sempit tidak menggantikan semua uji ini.
- Reduced-motion lewat emulasi runtime/perangkat: fallback source CSS dan Lenis dibaca, tetapi perubahan preferensi OS tidak dijalankan.
- Animasi diperlambat 10%, semua perilaku hover pada perangkat sentuh, serta scroll containment setiap overlay.
- Login sukses dengan kredensial asli, response API produksi, katalog kosong aktual, pagination banyak halaman, seluruh pratinjau/konfirmasi impor setelah upload, dan scanner fisik.
- Production build tidak diulang karena audit tidak mengubah kode aplikasi. Pemeriksaan lint/tipe dilakukan pada workspace asli; fixture bukan pengganti pengujian integrasi.

## Bukti visual

Screenshot admin berisi data contoh. Gambar full-page menunjukkan keseluruhan urutan konten; posisi awal elemen diukur terpisah dalam JSON.

- [Dashboard sempit 320px](dashboard-dark-320.png)
- [Dashboard desktop](dashboard-dark-desktop.png)
- [Panel impor dan heading 320px](prices-import-320.png)
- [Cek harga desktop dengan panel impor](prices-desktop.png)
- [Landing terang 390px](landing-light-390.png)
- [Landing gelap desktop](landing-dark-desktop.png)
- [Login terang 390px](login-light-390.png)

## Verdict

**Block** — terdapat 3 temuan HIGH yang perlu diselesaikan sebelum antarmuka dinyatakan lolos audit ini. Ada 4 MEDIUM dan 1 LOW sebagai pekerjaan lanjutan. Status ini menyatakan hasil review UI pada cakupan di atas; bukan kesimpulan bahwa seluruh fungsi website tidak bisa digunakan. Area bertanda Not verified tidak memperoleh persetujuan dari audit ini.
