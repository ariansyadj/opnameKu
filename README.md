# OpnameKu

Aplikasi stok opname: Master Produk + alias Barcode 2/3/4, impor laporan stok iNOX
menjadi Snapshot, Sinkron, sesi opname, Scan (Mode 1), Input Jumlah (Mode 2),
Mutasi, Rekap + ekspor Excel format baku. Seluruh UI berbahasa Indonesia.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 ·
Prisma 6 (SQLite untuk dev, PostgreSQL untuk prod) · **Better Auth**
(login email + kata sandi, sesi di database, hash scrypt bawaan) ·
Zod · Vitest · PWA (manifest + service worker).

### Dependensi di luar daftar cetak biru

Hanya satu: **`xlsx`** (SheetJS). Alasan tertulis: fitur "Impor Laporan Stok iNOX"
membaca file `.xlsx` dan fitur "Ekspor Excel" menulis file `.xlsx` format baku —
keduanya adalah inti aplikasi ini dan tidak bisa dikerjakan tanpa pustaka
pembaca/penulis Excel. Tidak ada alternatif di daftar cetak biru.

## Cara menjalankan lokal

```bash
npm install
cp .env.example .env        # lalu isi BETTER_AUTH_SECRET dengan string acak
npx prisma migrate dev      # membuat tabel di SQLite (prisma/dev.db)
npm run db:seed             # membuat 3 akun demo lewat mekanisme Better Auth
npm run dev                 # buka http://localhost:3000
```

## Akun demo

| Email                    | Kata sandi  | Peran    |
| ------------------------ | ----------- | -------- |
| admin@opnameku.local     | admin123    | Admin    |
| operator@opnameku.local  | operator123 | Operator |
| viewer@opnameku.local    | viewer123   | Viewer   |

## Perintah penting

| Perintah              | Fungsi                                              |
| --------------------- | --------------------------------------------------- |
| `npm run dev`         | server pengembangan                                 |
| `npm run typecheck`   | cek TypeScript (`tsc --noEmit`)                     |
| `npm test`            | unit test (Vitest): normalisasi SKU, alias, rekap   |
| `npm run build`       | build produksi                                      |
| `npm run db:seed`     | seed akun demo (idempoten, aman dijalankan ulang)   |
| `npx prisma migrate dev` | migrasi SQLite dev                               |
| `npx prisma migrate deploy --schema=prisma/schema.postgresql.prisma` | migrasi prod |

## Struktur penting

- `prisma/schema.prisma` — SQLite (dev); `prisma/schema.postgresql.prisma` — PostgreSQL (prod)
- `src/lib/domain.ts` — logika bisnis murni (normalisasi SKU, resolusi alias,
  stok gabungan, hitung rekap) + `domain.test.ts`
- `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/session.ts` — akses DB & sesi,
  **hanya dari server** (server component / server action / route handler)
- `src/app/admin/*` — area Admin (sidebar)
- `src/app/kerja/*` — area Operator (bottom-nav, mobile-first)
- `Dockerfile`, `docker-compose.yml`, `PANDUAN-DEPLOY.md` — naik ke server

## Aturan yang dijaga

- Semua mutasi data lewat server action / route handler; Prisma tidak pernah
  dipanggil dari komponen client.
- Warna lencana status selalu sama dengan Excel: Sesuai `#E2EFDA`,
  Kurang `#FFF2CC`, Lebih `#FCE4E4`, header `#1F4E79`, border `#B0B0B0`.
- Scan Mode 1: batalkan = void (baris tidak dihapus); peringatan scan dobel <800 ms.
