# Panduan Deploy OpnameKu

Panduan ini menjelaskan cara menjalankan OpnameKu — dari coba-coba di laptop
sampai naik ke server agar bisa dibuka dari HP lewat internet. Ditulis
dengan bahasa sederhana; ikuti langkahnya berurutan.

---

## 1. Jalan lokal di laptop (untuk coba-coba)

Cocok untuk: mencoba aplikasi, latihan opname, atau mengerjakan
pengembangan. Data tersimpan di file database lokal (`prisma/dev.db`).

**Syarat:** Node.js versi 20 atau lebih baru terpasang.

```bash
npm install
cp .env.example .env
```

Buka file `.env` lalu isi `BETTER_AUTH_SECRET` dengan string acak yang
panjang. Cara membuat string acak di terminal:

```bash
openssl rand -base64 32
```

Salin hasilnya ke dalam `.env`:

```
BETTER_AUTH_SECRET="hasil-string-acak-tadi"
```

Lanjutkan:

```bash
npx prisma migrate dev   # membuat tabel-tabel database lokal
npm run db:seed          # membuat 3 akun demo (aman dijalankan ulang)
npm run dev              # nyalakan server
```

Buka **http://localhost:3000** di browser. Akun demo:

| Email                   | Kata sandi  | Peran    |
| ----------------------- | ----------- | -------- |
| admin@opnameku.local    | admin123    | Admin    |
| operator@opnameku.local | operator123 | Operator |
| viewer@opnameku.local   | viewer123   | Viewer   |

> **Catatan:** database lokal hanya ada di laptop ini. Kalau pindah ke
> komputer/server lain, data tidak ikut — mulai dari kosong lagi
> (lihat bagian 5).

---

## 2. Jalan dengan Docker (aplikasi + database dalam satu perintah)

Cocok untuk: menjalankan versi produksi di satu mesin (laptop, PC toko,
atau VPS) tanpa memasang Node.js dan PostgreSQL satu per satu.

**Syarat:** Docker terpasang (Docker Desktop untuk Windows/Mac,
atau Docker Engine untuk Linux).

Isi dulu variabel environment yang dibutuhkan. Cara termudah: buat file
`.env` di folder proyek dengan isi berikut (ganti yang bertanda
`GANTI-...`):

```
DB_PASSWORD=GANTI-dengan-kata-sandi-acak-yang-kuat
BETTER_AUTH_SECRET=GANTI-dengan-string-acak-panjang
BETTER_AUTH_URL=http://localhost:3000
```

Buat string acak dengan `openssl rand -base64 32` (dua kali: satu untuk
`DB_PASSWORD`, satu untuk `BETTER_AUTH_SECRET`). `BETTER_AUTH_URL` adalah
alamat publik aplikasi — kalau nanti dipasang domain sendiri, ganti dengan
mis. `https://opnameku.tokosaya.id` (tanpa garis miring di akhir).

Lalu jalankan:

```bash
docker compose up -d --build
```

Perintah ini:

- membangun aplikasi (`Dockerfile`),
- menyalakan database PostgreSQL (`db`) dan aplikasi (`app`),
- **menjalankan migrasi database otomatis** saat aplikasi pertama kali
  start (`docker-entrypoint.sh`).

Cek status dengan `docker compose ps`. Buka **http://localhost:3000**.
Untuk berhenti: `docker compose down`. Data database tersimpan di volume
`pgdata` sehingga tidak hilang saat container di-restart.

> Akun demo tidak dibuat otomatis di Docker. Buat akun pertama lewat
> mekanisme aplikasi (atau jalankan seed manual), lalu atur perannya
> menjadi ADMIN lewat database.

---

## 3. Naik ke VPS (agar bisa dibuka dari HP lewat internet)

**PENTING — baca dulu:** OpnameKu butuh server yang bisa menjalankan
Docker atau Node.js terus-menerus. **Shared hosting biasa (cPanel dan
sejenisnya) TIDAK BISA** — di sana kita hanya bisa menaruh file website
statis/PHP, tidak bisa menjalankan server Node.js atau Docker.
Pakailah **VPS** (contoh: Hostinger KVM, DigitalOcean Droplet, dan
sejenisnya) — yaitu server virtual di mana kita punya akses penuh.

Langkah-langkah:

1. **Sewa VPS.** Pilih paket paling kecil dulu (1 CPU / 1–2 GB RAM
   cukup untuk pemakaian toko). Pilih sistem operasi Ubuntu 22.04 atau
   24.04.

2. **Pasang Docker di VPS.** Masuk ke VPS lewat SSH, lalu pasang Docker
   mengikuti panduan resmi Docker untuk Ubuntu
   (cari "Install Docker Engine on Ubuntu").

3. **Salin proyek ke VPS.** Misalnya dengan `git clone` dari repo, atau
   salin folder proyek lewat `scp`/SFTP.

4. **Isi file `.env` di VPS** seperti pada bagian 2, tapi
   `BETTER_AUTH_URL` diisi alamat publik yang akan dipakai
   (mis. `https://opnameku.tokosaya.id`).

5. **Jalankan:**
   ```bash
   docker compose up -d --build
   ```

6. **Arahkan domain + pasang HTTPS.** Arahkan record DNS domain ke IP
   VPS. Untuk HTTPS termudah: pasang reverse proxy (mis. Caddy — cukup
   tulis nama domain, sertifikat HTTPS otomatis) di depan port 3000.
   Tanpa HTTPS, login di HP bisa bermasalah karena cookie sesi yang aman
   butuh koneksi terenkripsi.

Selesai — aplikasi bisa dibuka dari HP mana pun lewat domain tersebut.

---

## 4. Deploy ke Railway / Render (tanpa urus server sendiri)

Cocok untuk: yang tidak mau mengurus VPS. Platform yang mengurus
servernya; kita cukup menghubungkan repo.

1. **Hubungkan repo** GitHub proyek ke Railway (atau Render).
2. **Platform membaca `Dockerfile`** otomatis dan membangun aplikasi.
3. **Tambahkan database PostgreSQL** dari menu platform (Railway:
   "New → Database → PostgreSQL"; Render: "New → PostgreSQL").
4. **Isi variabel environment** di pengaturan service:
   - `DATABASE_URL` — biasanya terisi otomatis dari database yang
     dibuat di langkah 3; kalau tidak, salin connection string-nya.
   - `BETTER_AUTH_SECRET` — string acak panjang (`openssl rand -base64 32`).
   - `BETTER_AUTH_URL` — URL publik yang diberikan platform
     (mis. `https://opnameku.up.railway.app`), tanpa garis miring di akhir.
   - `NODE_ENV=production`
5. **Deploy.** Migrasi database berjalan otomatis saat container start
   (`docker-entrypoint.sh`). Buka URL publik untuk mencoba.

> Catatan biaya: Railway/Render punya kuota gratis terbatas; untuk
> pemakaian harian toko biasanya perlu paket berbayar termurah.

---

## 5. Catatan data: mulai bersih di server baru

- **Database lokal tidak ikut pindah.** File `prisma/dev.db` di laptop
  tidak terbawa saat deploy — di server, database mulai **kosong**.
- Di server, aplikasi memakai **PostgreSQL** (bukan SQLite), dengan
  struktur tabel yang sama persis.
- Setelah aplikasi jalan di server: **impor snapshot laporan stok iNOX
  terbaru lewat menu Impor** di area admin, lalu buat sesi opname baru
  per cabang. Itulah "data awal" yang benar — bukan memindahkan file
  database lokal.
- Akun pengguna juga mulai dari nol di server: buat akun admin pertama,
  lalu tambahkan akun operator/viewer dari menu admin.
