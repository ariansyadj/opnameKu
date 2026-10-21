# OpnameKu 📦

Aplikasi web **stock opname** untuk iNOX — lahir dari workflow file konsep Excel
`STOCK_OPNAME_September_2026_KWSN_Konsep.xlsx` (Data Sistem → Master → Scan → Rekap),
dengan semua celah hitung Excel-nya ditutup. Lihat [docs/DESAIN.md](docs/DESAIN.md)
untuk workflow resmi, peran login, dan tabel celah → penutupnya.

## Fitur MVP

- **Login akun berbasis peran** — admin / operator / viewer.
- **Master produk + barcode alias tak terbatas** per SKU (label toko, EAN pabrik, manual),
  dengan penolakan duplikat SKU dan konflik barcode.
- **Impor Laporan Stok iNOX** → snapshot stok sistem per cabang (tidak menimpa snapshot lama),
  lengkap dengan laporan validasi: SKU sistem yang belum ada di Master, harga kotor yang dibersihkan.
- **Sesi opname** per cabang/tanggal/area dengan mode **blind** (operator tidak melihat stok sistem)
  dan alur status draft → berjalan → review → terkunci (kunci hanya admin).
- **Layar scan**: scanner USB/Bluetooth atau ketik/kamera, bunyi sukses/gagal, peringatan
  double-fire <1 detik, input manual wajib alasan, batalkan scan = ditandai (bukan dihapus),
  waktu + operator tercatat otomatis.
- **Antrean identifikasi**: barcode tak dikenal tidak hilang — dipetakan sekali, berlaku permanen.
- **Rekap live** gabungan Master ∪ Sistem dengan status Sesuai/Kurang/Lebih, penjelasan selisih
  berkategori, dan **ekspor Excel format baku** (sheet Perbandingan + Rekap).
- **Jejak audit** untuk aksi penting.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # uji logika rekap terhadap data asli September 2026
npm run build
```

### Mode demo (default, tanpa konfigurasi)

Tanpa `.env`, aplikasi jalan dalam **mode demo**: data tersimpan lokal di browser dan
akun contoh aktif — admin@opnameku.local / admin123, operator@opnameku.local / operator123,
viewer@opnameku.local / viewer123. Di Dashboard ada tombol **"Muat arsip September 2026"**
untuk memuat data asli file konsep (1.244 produk, 2.084 scan) sebagai sesi contoh dan
membandingkan rekapnya dengan klaim Excel lama (sistem 1.806 / scan 1.779 / selisih −27):
aplikasi menghitung **sistem 2.035 / scan 2.079 / selisih +44** dengan hanya 5 scan
yang benar-benar tak dikenal.

### Mode Supabase (produksi, multi-perangkat)

1. Buat proyek di [supabase.com](https://supabase.com), jalankan [supabase/schema.sql](supabase/schema.sql) di SQL Editor.
2. Salin `.env.example` menjadi `.env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
3. Buat user login di Dashboard Supabase → Authentication, lalu daftarkan perannya:
   `insert into profiles (email, name, role) values ('email@anda', 'Nama', 'admin');`
4. Deploy statis seperti biasa (Netlify/Vercel): `npm run build`, publish folder `dist`.

## Struktur

```
src/lib/opname.ts     logika inti murni (resolver barcode, rekap, validasi impor) + test
src/lib/store.ts      lapisan data: mode demo (localStorage) / mode Supabase, antarmuka sama
src/lib/importFile.ts parser ekspor iNOX (.xlsx/.csv) untuk Master & Laporan Stok
src/lib/exportExcel.ts ekspor rekap format baku (ExcelJS)
src/views/            Login, Dashboard (sesi), Master, SessionView (scan/rekap/asing/kelola), Users
supabase/schema.sql   skema Postgres + RLS dasar
tools/extract_seed.py penghasil data contoh dari file konsep Excel
public/seed/          data contoh September 2026 + angka patokan (expected-rekap.json)
docs/DESAIN.md        workflow, peran, dan penutup celah
```

Catatan: aplikasi ini **tidak menulis apa pun ke iNOX**. Penyesuaian stok tetap dilakukan
di iNOX secara terpisah dengan konfirmasi pemilik.
