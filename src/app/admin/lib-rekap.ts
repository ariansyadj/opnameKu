// ─── Hitung rekap satu sesi (dipakai halaman Rekap, Dashboard, dan ekspor Excel) ───
// Hanya dipakai di server component / route handler — jangan import dari client.

import { db } from "@/lib/db";
import {
  calcRekap,
  combinedSystemStock,
  normalizeSku,
  type RekapResult,
} from "@/lib/domain";

export interface BarisRekap {
  productId: string;
  sku: string;
  name: string;
  variant: string | null;
  snapshot: number;
  mutasiMasuk: number;
  mutasiKeluar: number;
  fisikMode1: number;
  fisikMode2: number;
  hasil: RekapResult;
}

export interface InfoSesi {
  id: string;
  branch: string;
  date: Date;
  status: string;
  snapshotName: string;
}

export async function getRekap(
  sessionId: string,
): Promise<{ sesi: InfoSesi; baris: BarisRekap[] } | null> {
  const sesi = await db.opnameSession.findUnique({
    where: { id: sessionId },
    include: { snapshot: true },
  });
  if (!sesi) return null;

  const [products, items, mutasi, scans, qtys] = await Promise.all([
    db.product.findMany({ include: { aliases: true }, orderBy: { sku: "asc" } }),
    db.snapshotItem.findMany({ where: { snapshotId: sesi.snapshotId } }),
    db.mutation.groupBy({
      by: ["productId", "direction"],
      where: { sessionId },
      _sum: { quantity: true },
    }),
    db.scanEntry.groupBy({
      by: ["productId"],
      where: { sessionId, voided: false, productId: { not: null } },
      _count: { _all: true },
    }),
    db.qtyEntry.groupBy({
      by: ["productId"],
      where: { sessionId, voided: false },
      _sum: { quantity: true },
    }),
  ]);

  // Peta stok snapshot: sku ternormalisasi → total stok (baris ganda dijumlahkan).
  const stok = new Map<string, number>();
  for (const it of items) {
    const k = normalizeSku(it.sku);
    stok.set(k, (stok.get(k) ?? 0) + it.stock);
  }

  const petaMutasi = new Map<string, { masuk: number; keluar: number }>();
  for (const m of mutasi) {
    const cur = petaMutasi.get(m.productId) ?? { masuk: 0, keluar: 0 };
    const jml = m._sum.quantity ?? 0;
    if (m.direction === "MASUK") cur.masuk += jml;
    else cur.keluar += jml;
    petaMutasi.set(m.productId, cur);
  }

  const petaScan = new Map<string, number>();
  for (const s of scans) {
    if (s.productId) petaScan.set(s.productId, s._count._all);
  }

  const petaQty = new Map<string, number>();
  for (const q of qtys) {
    petaQty.set(q.productId, q._sum.quantity ?? 0);
  }

  const baris: BarisRekap[] = products.map((p) => {
    const snapshot = combinedSystemStock(
      p.sku,
      p.aliases.map((a) => a.code),
      stok,
    );
    const m = petaMutasi.get(p.id) ?? { masuk: 0, keluar: 0 };
    const fisikMode1 = petaScan.get(p.id) ?? 0;
    const fisikMode2 = petaQty.get(p.id) ?? 0;
    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      variant: p.variant,
      snapshot,
      mutasiMasuk: m.masuk,
      mutasiKeluar: m.keluar,
      fisikMode1,
      fisikMode2,
      hasil: calcRekap({ snapshot, mutasiMasuk: m.masuk, mutasiKeluar: m.keluar, fisikMode1, fisikMode2 }),
    };
  });

  return {
    sesi: {
      id: sesi.id,
      branch: sesi.branch,
      date: sesi.date,
      status: sesi.status,
      snapshotName: sesi.snapshot.name,
    },
    baris,
  };
}
