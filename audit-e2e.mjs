// Audit skenario ujung-ke-ujung OpnameKu (dijalankan dengan node, bukan via HTTP).
// Menjalankan logika yang SAMA PERSIS dengan server action di aplikasi
// (disalin verbatim dari src/app/**) terhadap database SQLite audit sungguhan,
// memakai fungsi domain asli (src/lib/domain.ts) dan penulis ekspor asli
// (src/app/api/rekap/ooxml.ts). Angka hasil dicocokkan manual di bawah.
//
// Jalankan:  DATABASE_URL="file:./audit.db" BETTER_AUTH_SECRET="..." node audit-e2e.mjs
import { PrismaClient } from "@prisma/client";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const XLSX = require("xlsx");
import fs from "node:fs";
import { execSync } from "node:child_process";
import {
  normalizeSku,
  cleanPrice,
  resolveCodeToProduct,
  combinedSystemStock,
  calcRekap,
  syncStatusFor,
} from "./src/lib/domain.ts";
import { bangunXlsx } from "./src/app/api/rekap/ooxml.ts";

const db = new PrismaClient();
let gagal = 0;
function cek(nama, aktual, ekspektasi) {
  const a = JSON.stringify(aktual);
  const e = JSON.stringify(ekspektasi);
  if (a === e) console.log(`  ✓ ${nama}: ${a}`);
  else {
    gagal++;
    console.log(`  ✗ ${nama}: dapat ${a}, harap ${e}`);
  }
}
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Salinan verbatim logika impor (src/app/admin/impor/actions.ts) ───
function selString(v) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}
function cariHeader(aoa) {
  for (let r = 0; r < aoa.length; r++) {
    for (const sel of aoa[r] ?? []) {
      const t = selString(sel).toLowerCase();
      if (t.includes("sku") || t.includes("kode")) return r;
    }
  }
  return -1;
}
function petakanKolom(header) {
  const p = { sku: -1, nama: -1, harga: -1, stok: -1 };
  header.forEach((sel, i) => {
    const t = selString(sel).toLowerCase();
    if (p.sku < 0 && (t.includes("sku") || t.includes("kode"))) p.sku = i;
    else if (p.nama < 0 && (t.includes("nama") || t.includes("barang") || t.includes("produk"))) p.nama = i;
    else if (p.harga < 0 && t.includes("harga")) p.harga = i;
    else if (p.stok < 0 && (t.includes("stok") || t.includes("qty") || t.includes("jumlah") || t.includes("saldo"))) p.stok = i;
  });
  return p;
}

// ─── Salinan verbatim logika scan (src/app/kerja/scan/actions.ts, tanpa revalidate) ───
async function scanCode(sessionId, operatorId, rawCode) {
  const sesi = await db.opnameSession.findUnique({ where: { id: sessionId } });
  if (!sesi || sesi.status !== "BERJALAN") return { status: "error" };
  const kode = rawCode.trim();
  if (!kode) return { status: "error" };
  const products = await db.product.findMany({ select: { id: true, sku: true, name: true, variant: true } });
  const aliases = await db.productAlias.findMany({ select: { code: true, productId: true } });
  const hasil = resolveCodeToProduct(kode, products, aliases);
  if (!hasil) {
    const entri = await db.scanEntry.create({ data: { sessionId, code: kode, productId: null, operatorId } });
    return { status: "takDikenal", entriId: entri.id };
  }
  const terakhir = await db.scanEntry.findFirst({
    where: { sessionId, productId: hasil.productId, operatorId, voided: false },
    orderBy: { scannedAt: "desc" },
  });
  if (terakhir && Date.now() - new Date(terakhir.scannedAt).getTime() < 800) {
    return { status: "dobel" };
  }
  const entri = await db.scanEntry.create({
    data: { sessionId, code: kode, productId: hasil.productId, operatorId },
  });
  return { status: "ok", entriId: entri.id, viaAlias: hasil.viaAlias, productId: hasil.productId };
}

// ─── Salinan verbatim agregasi rekap (src/app/admin/lib-rekap.ts) ───
async function getRekap(sessionId) {
  const sesi = await db.opnameSession.findUnique({ where: { id: sessionId }, include: { snapshot: true } });
  const [products, items, mutasi, scans, qtys] = await Promise.all([
    db.product.findMany({ include: { aliases: true }, orderBy: { sku: "asc" } }),
    db.snapshotItem.findMany({ where: { snapshotId: sesi.snapshotId } }),
    db.mutation.groupBy({ by: ["productId", "direction"], where: { sessionId }, _sum: { quantity: true } }),
    db.scanEntry.groupBy({ by: ["productId"], where: { sessionId, voided: false, productId: { not: null } }, _count: { _all: true } }),
    db.qtyEntry.groupBy({ by: ["productId"], where: { sessionId, voided: false }, _sum: { quantity: true } }),
  ]);
  const stok = new Map();
  for (const it of items) { const k = normalizeSku(it.sku); stok.set(k, (stok.get(k) ?? 0) + it.stock); }
  const petaMutasi = new Map();
  for (const m of mutasi) {
    const cur = petaMutasi.get(m.productId) ?? { masuk: 0, keluar: 0 };
    if (m.direction === "MASUK") cur.masuk += m._sum.quantity ?? 0; else cur.keluar += m._sum.quantity ?? 0;
    petaMutasi.set(m.productId, cur);
  }
  const petaScan = new Map(scans.filter((s) => s.productId).map((s) => [s.productId, s._count._all]));
  const petaQty = new Map(qtys.map((q) => [q.productId, q._sum.quantity ?? 0]));
  return products.map((p) => {
    const snapshot = combinedSystemStock(p.sku, p.aliases.map((a) => a.code), stok);
    const m = petaMutasi.get(p.id) ?? { masuk: 0, keluar: 0 };
    const fisikMode1 = petaScan.get(p.id) ?? 0;
    const fisikMode2 = petaQty.get(p.id) ?? 0;
    return { sku: p.sku, name: p.name, snapshot, mutasiMasuk: m.masuk, mutasiKeluar: m.keluar, fisikMode1, fisikMode2,
      hasil: calcRekap({ snapshot, mutasiMasuk: m.masuk, mutasiKeluar: m.keluar, fisikMode1, fisikMode2 }) };
  });
}

async function utama() {
  const op = await db.user.findUnique({ where: { email: "operator@opnameku.local" } });

  console.log("1) IMPOR snapshot /tmp/audit-snapshot.xlsx");
  const wb = XLSX.readFile("/tmp/audit-snapshot.xlsx");
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true });
  const kolom = petakanKolom(aoa[cariHeader(aoa)]);
  const items = [];
  for (let r = cariHeader(aoa) + 1; r < aoa.length; r++) {
    const baris = aoa[r] ?? [];
    const sku = normalizeSku(baris[kolom.sku]);
    if (!sku) continue;
    items.push({
      sku,
      name: kolom.nama >= 0 ? selString(baris[kolom.nama]) || sku : sku,
      price: kolom.harga >= 0 ? cleanPrice(baris[kolom.harga]) : null,
      stock: kolom.stok >= 0 ? (cleanPrice(baris[kolom.stok]) ?? 0) : 0,
    });
  }
  const snapshot = await db.snapshot.create({
    data: { name: "audit-snapshot.xlsx", branch: "KWSN",
      items: { create: items } },
  });
  cek("jumlah baris terimpor", items.length, 6);
  cek("SKU angka 12345 ternormalisasi", items.find((i) => i.name.includes("Baterai")).sku, "12345");
  cek("SKU 67890.0 → 67890", items.find((i) => i.name.includes("Type-C")).sku, "67890");
  cek("harga kotor dibersihkan", items.find((i) => i.sku === "INX0984-6").price, 185000);

  console.log("2) MASTER awal (5 produk, 1 alias Barcode 2)");
  const pXr = await db.product.create({ data: { sku: "INX0984-6", name: "LCD iPhone XR GX" } });
  const pBat = await db.product.create({ data: { sku: "12345", name: "Baterai iPhone 11" } });
  const pHs = await db.product.create({ data: { sku: "BPLT-G01-000280", name: "Housing iPhone 16 Pro" } });
  const pCb = await db.product.create({ data: { sku: "67890", name: "Kabel Data Type-C" } });
  await db.productAlias.create({ data: { productId: pXr.id, code: "ALIAS-XR-1", position: 2 } });

  console.log("3) SINKRON snapshot vs Master");
  const products = await db.product.findMany({ select: { id: true, sku: true } });
  const aliases = await db.productAlias.findMany({ select: { code: true, productId: true, position: true } });
  const status = items.map((i) => [i.sku, syncStatusFor(i.sku, products, aliases).kind]);
  cek("status sinkron", Object.fromEntries(status), {
    "INX0984-6": "SUDAH_ADA", "12345": "SUDAH_ADA", "BPLT-G01-000280": "SUDAH_ADA",
    "ALIAS-XR-1": "SEBAGAI_ALIAS", "67890": "SUDAH_ADA", "SKU-BARU-1": "BARU",
  });
  const aliasInfo = syncStatusFor("ALIAS-XR-1", products, aliases);
  cek("alias menunjuk induk", [aliasInfo.productSku, aliasInfo.position], ["INX0984-6", 2]);
  // Tambahkan yang BARU ke Master (append-only)
  for (const i of items) {
    if (syncStatusFor(i.sku, products, aliases).kind === "BARU") {
      await db.product.create({ data: { sku: i.sku, name: i.name } });
    }
  }
  cek("Master kini 5 SKU", await db.product.count(), 5);

  console.log("4) SESI opname KWSN");
  const sesi = await db.opnameSession.create({
    data: { branch: "KWSN", date: new Date(), snapshotId: snapshot.id, createdBy: op.id },
  });

  console.log("5) SCAN Mode 1");
  const s1 = await scanCode(sesi.id, op.id, "INX0984-6");
  await tidur(900); // jeda agar tidak terdeteksi dobel (penjaga <800ms per produk)
  const s2 = await scanCode(sesi.id, op.id, "ALIAS-XR-1");
  const s3 = await scanCode(sesi.id, op.id, "INX0984-6"); // <800ms → dobel
  await tidur(900);
  const s4 = await scanCode(sesi.id, op.id, "INX0984-6");
  const s5 = await scanCode(sesi.id, op.id, "KODE-ANEH-999");
  const s6 = await scanCode(sesi.id, op.id, "12345");
  cek("scan induk ok", s1.status, "ok");
  cek("scan alias → induk (viaAlias)", [s2.status, s2.viaAlias, s2.productId === pXr.id], ["ok", true, true]);
  cek("scan dobel <800ms ditolak", s3.status, "dobel");
  cek("scan setelah 900ms ok", s4.status, "ok");
  cek("kode tak dikenal → antrean", s5.status, "takDikenal");
  const antrean = await db.scanEntry.count({ where: { sessionId: sesi.id, productId: null, voided: false } });
  cek("antrean kode tak dikenal", antrean, 1);
  await db.scanEntry.update({ where: { id: s6.entriId }, data: { voided: true } });
  cek("scan 12345 di-void", await db.scanEntry.count({ where: { sessionId: sesi.id, productId: pBat.id, voided: false } }), 0);

  console.log("6) INPUT JUMLAH Mode 2");
  async function simpanJumlah(rawCode, qty) {
    const prods = await db.product.findMany({ select: { id: true, sku: true } });
    const als = await db.productAlias.findMany({ select: { code: true, productId: true } });
    const h = resolveCodeToProduct(rawCode, prods, als);
    if (!h) return { ditolak: "belum-ada-di-Master" };
    const agg = await db.qtyEntry.aggregate({ where: { sessionId: sesi.id, productId: h.productId, voided: false }, _sum: { quantity: true } });
    const berjalan = agg._sum.quantity ?? 0;
    await db.qtyEntry.create({ data: { sessionId: sesi.id, productId: h.productId, quantity: qty, operatorId: op.id } });
    return { peringatanGanda: berjalan > 0, totalBerjalan: berjalan };
  }
  const q1 = await simpanJumlah("BPLT-G01-000280", 7);
  const q2 = await simpanJumlah("BPLT-G01-000280", 3);
  const q3 = await simpanJumlah("TIDAK-ADA", 5);
  cek("input pertama tanpa peringatan", q1.peringatanGanda, false);
  cek("input kedua → peringatan ganda + total berjalan 7", [q2.peringatanGanda, q2.totalBerjalan], [true, 7]);
  cek("kode tak dikenal ditolak", q3.ditolak, "belum-ada-di-Master");

  console.log("7) MUTASI (termasuk via alias)");
  async function mutasi(rawCode, type, direction, quantity) {
    const prods = await db.product.findMany({ select: { id: true, sku: true } });
    const als = await db.productAlias.findMany({ select: { code: true, productId: true } });
    const h = resolveCodeToProduct(rawCode, prods, als);
    if (!h) throw new Error("produk tidak dikenal");
    await db.mutation.create({ data: { sessionId: sesi.id, productId: h.productId, type, direction, quantity, operatorId: op.id } });
  }
  await mutasi("INX0984-6", "PENJUALAN", "KELUAR", 2);
  await mutasi("12345", "PEMBELIAN", "MASUK", 10);
  await mutasi("ALIAS-XR-1", "PENYESUAIAN", "MASUK", 1); // via alias → induk XR

  console.log("8) REKAP — cocokkan manual");
  const baris = await getRekap(sesi.id);
  const b = Object.fromEntries(baris.map((x) => [x.sku, x]));
  // INX0984-6: snapshot 20+5=25; mutasi -2+1=-1; terkoreksi 24; fisik 3; selisih -21 KURANG
  cek("XR snapshot gabungan", b["INX0984-6"].snapshot, 25);
  cek("XR rekap", [b["INX0984-6"].hasil.mutasi, b["INX0984-6"].hasil.terkoreksi, b["INX0984-6"].hasil.fisik, b["INX0984-6"].hasil.selisih, b["INX0984-6"].hasil.status], [-1, 24, 3, -21, "KURANG"]);
  // 12345: snapshot 15; mutasi +10; terkoreksi 25; fisik 0 (scan di-void); selisih -25 KURANG
  cek("Baterai rekap", [b["12345"].hasil.mutasi, b["12345"].hasil.terkoreksi, b["12345"].hasil.fisik, b["12345"].hasil.selisih, b["12345"].hasil.status], [10, 25, 0, -25, "KURANG"]);
  // Housing: snapshot 8; mutasi 0; terkoreksi 8; fisik 10; selisih +2 LEBIH
  cek("Housing rekap", [b["BPLT-G01-000280"].hasil.terkoreksi, b["BPLT-G01-000280"].hasil.fisik, b["BPLT-G01-000280"].hasil.selisih, b["BPLT-G01-000280"].hasil.status], [8, 10, 2, "LEBIH"]);
  // Kabel: snapshot 100; fisik 0; selisih -100 KURANG
  cek("Kabel rekap", [b["67890"].hasil.selisih, b["67890"].hasil.status], [-100, "KURANG"]);
  // SKU-BARU-1: snapshot 50; selisih -50 KURANG
  cek("SKU baru rekap", [b["SKU-BARU-1"].hasil.selisih, b["SKU-BARU-1"].hasil.status], [-50, "KURANG"]);

  console.log("9) EKSPOR Excel (ooxml.ts asli)");
  const judul = ["SKU", "Nama", "Snapshot", "Mutasi", "Terkoreksi", "Fisik", "Selisih", "Status"];
  const gayaStatus = { SESUAI: "sesuai", KURANG: "kurang", LEBIH: "lebih" };
  const barisEkspor = baris.map((x) => {
    const g = gayaStatus[x.hasil.status];
    return [
      { nilai: x.sku, gaya: g }, { nilai: x.name, gaya: g }, { nilai: x.snapshot, gaya: g },
      { nilai: x.hasil.mutasi, gaya: g }, { nilai: x.hasil.terkoreksi, gaya: g },
      { nilai: x.hasil.fisik, gaya: g }, { nilai: x.hasil.selisih, gaya: g },
      { nilai: x.hasil.status, gaya: g },
    ];
  });
  const buf = bangunXlsx(judul, barisEkspor);
  fs.writeFileSync("/tmp/audit-rekap.xlsx", buf);
  const wb2 = XLSX.readFile("/tmp/audit-rekap.xlsx");
  const aoa2 = XLSX.utils.sheet_to_json(wb2.Sheets[wb2.SheetNames[0]], { header: 1, raw: true });
  cek("baris ekspor (judul + 5 produk)", aoa2.length, 6);
  cek("judul kolom", aoa2[0].slice(0, 3), ["SKU", "Nama", "Snapshot"]);
  const xrRow = aoa2.find((r) => r[0] === "INX0984-6");
  cek("nilai XR di excel", xrRow.slice(2, 8), [25, -1, 24, 3, -21, "KURANG"]);
  const xml = execSync("unzip -p /tmp/audit-rekap.xlsx xl/styles.xml").toString();
  cek("style header 1F4E79 menempel", xml.includes("1F4E79"), true);
  cek("style E2EFDA/FFF2CC/FCE4E4 menempel",
    xml.includes("E2EFDA") && xml.includes("FFF2CC") && xml.includes("FCE4E4"), true);

  await db.$disconnect();
  console.log(gagal === 0 ? "\nSEMUA CEK LOLOS" : `\n${gagal} CEK GAGAL`);
  process.exit(gagal === 0 ? 0 : 1);
}

utama().catch(async (e) => { console.error("FATAL:", e); await db.$disconnect(); process.exit(2); });
