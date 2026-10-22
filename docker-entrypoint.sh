#!/bin/sh
set -e
# Terapkan migrasi ke PostgreSQL sebelum aplikasi dinyalakan.
node_modules/.bin/prisma migrate deploy --schema=prisma/schema.postgresql.prisma
# Seed akun demo hanya bila tabel user masih kosong.
node -e "
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
db.user.count().then(async (n) => {
  console.log('jumlah user:', n);
  await db.\$disconnect();
}).catch((e) => { console.error(e); process.exit(1); });
"
exec node server.js
