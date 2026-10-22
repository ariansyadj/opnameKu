// ─── Logika bisnis murni OpnameKu (tanpa akses DB, bisa di-unit-test) ───
// Padanan persis workflow Excel opname v4.7.

/**
 * Normalisasi SKU:
 * - angka-vs-teks disamakan: 123 (number) dan "123" (string) → "123"
 * - ekor ".0" ala Excel dibersihkan: "123.0" → "123"
 * - spasi depan/belakang dibuang
 */
export function normalizeSku(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  let s = String(raw).trim();
  s = s.replace(/\.0+$/, "");
  return s;
}

/**
 * Membersihkan harga kotor ala laporan iNOX, mis. "Rp 12.500 Tampilkan Grup Harga"
 * → 12500. Mengembalikan null bila tidak ada angka.
 */
export function cleanPrice(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const digits = String(raw).replace(/[^\d]/g, "");
  if (!digits) return null;
  return parseInt(digits, 10);
}

export type AliasRef = { code: string; productId: string };

/**
 * Resolusi kode hasil scan → productId.
 * Urutan: cocokkan dulu ke SKU induk, lalu ke kode alias (Barcode 2/3/4).
 * Mengembalikan null bila tidak dikenal.
 */
export function resolveCodeToProduct(
  code: string | number,
  products: { id: string; sku: string }[],
  aliases: AliasRef[],
): { productId: string; viaAlias: boolean } | null {
  const c = normalizeSku(code);
  if (!c) return null;
  const direct = products.find((p) => normalizeSku(p.sku) === c);
  if (direct) return { productId: direct.id, viaAlias: false };
  const alias = aliases.find((a) => normalizeSku(a.code) === c);
  if (alias) return { productId: alias.productId, viaAlias: true };
  return null;
}

/**
 * Stok sistem gabungan: stok SKU induk + stok semua kode aliasnya,
 * diambil dari peta stok snapshot (sku ternormalisasi → stok).
 */
export function combinedSystemStock(
  productSku: string,
  aliasCodes: string[],
  snapshotStock: Map<string, number>,
): number {
  const keys = [normalizeSku(productSku), ...aliasCodes.map(normalizeSku)];
  let total = 0;
  for (const k of keys) total += snapshotStock.get(k) ?? 0;
  return total;
}

export type RekapStatus = "SESUAI" | "KURANG" | "LEBIH";

export interface RekapRow {
  snapshot: number; // Data Sistem
  mutasiMasuk: number;
  mutasiKeluar: number;
  fisikMode1: number; // jumlah scan Mode 1 (belum di-void)
  fisikMode2: number; // jumlah dari Input Jumlah Mode 2 (belum di-void)
}

export interface RekapResult {
  mutasi: number; // bersih: masuk − keluar
  terkoreksi: number; // snapshot + mutasi
  fisik: number; // fisikMode1 + fisikMode2
  selisih: number; // fisik − terkoreksi
  status: RekapStatus;
}

/** Hitung satu baris rekap: Snapshot | Mutasi | Terkoreksi | Fisik | Selisih | Status */
export function calcRekap(row: RekapRow): RekapResult {
  const mutasi = row.mutasiMasuk - row.mutasiKeluar;
  const terkoreksi = row.snapshot + mutasi;
  const fisik = row.fisikMode1 + row.fisikMode2;
  const selisih = fisik - terkoreksi;
  const status: RekapStatus = selisih === 0 ? "SESUAI" : selisih < 0 ? "KURANG" : "LEBIH";
  return { mutasi, terkoreksi, fisik, selisih, status };
}

/** Status sinkron satu SKU snapshot terhadap Master (append-only). */
export type SyncStatus =
  | { kind: "BARU" }
  | { kind: "SUDAH_ADA"; productId: string }
  | { kind: "SEBAGAI_ALIAS"; productId: string; productSku: string; position: number | null };

export function syncStatusFor(
  sku: string | number,
  products: { id: string; sku: string }[],
  aliases: { code: string; productId: string; position: number }[],
): SyncStatus {
  const s = normalizeSku(sku);
  const direct = products.find((p) => normalizeSku(p.sku) === s);
  if (direct) return { kind: "SUDAH_ADA", productId: direct.id };
  const alias = aliases.find((a) => normalizeSku(a.code) === s);
  if (alias) {
    const parent = products.find((p) => p.id === alias.productId);
    return {
      kind: "SEBAGAI_ALIAS",
      productId: alias.productId,
      productSku: parent ? parent.sku : "",
      position: alias.position,
    };
  }
  return { kind: "BARU" };
}
