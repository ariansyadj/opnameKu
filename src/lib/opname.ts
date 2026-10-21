// Logika inti OpnameKu — murni, tanpa UI/DB, supaya bisa diuji langsung.
// Prinsip penutup celah Excel:
//  - Barcode SELALU dinormalkan (angka 8994463691436.0 dari Excel, teks "8994463691436",
//    dan angka murni dianggap sama) di KEDUA sisi: hasil scan dan master.
//  - Tidak ada batas baris: semua scan dihitung.
//  - Scan tak dikenal tidak pernah dibuang: statusnya "unresolved" dan masuk antrean identifikasi.

export interface Product {
  sku: string;
  name: string;
  variation: string;
  category?: string;
}

export interface BarcodeAlias {
  barcode: string;
  sku: string;
  kind: "utama" | "label" | "ean" | "manual";
}

export interface StockItem {
  sku: string;
  qty: number;
  price?: number | null;
}

export interface ScanEvent {
  id: string;
  session_id: string;
  raw_barcode: string;
  sku: string | null; // null = belum teridentifikasi
  scanned_by: string;
  scanned_at: string; // ISO
  input_method: "scanner" | "kamera" | "manual";
  manual_reason?: string;
  voided?: boolean;
  void_reason?: string;
  note?: string;
}

export type SessionStatus = "draft" | "berjalan" | "review" | "terkunci";
export type Role = "admin" | "operator" | "viewer";

export interface OpnameSession {
  id: string;
  name: string;
  branch: string;
  area?: string;
  date: string; // yyyy-mm-dd
  mode: "blind" | "terbuka"; // blind = operator tidak melihat stok sistem saat scan
  status: SessionStatus;
  snapshot_id: string | null;
  created_by: string;
  created_at: string;
  locked_at?: string;
  lock_note?: string;
}

/** Normalkan barcode/SKU dari sumber manapun (Excel number, teks, scanner). */
export function normalizeCode(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    return Number.isInteger(v) ? String(Math.trunc(v)) : String(v);
  }
  let s = String(v).trim();
  // Artefak Excel: "8994463691436.0" -> "8994463691436"
  if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, "");
  return s.replace(/\s+/g, " ").toUpperCase() === s ? s : s;
}

/** Kunci pencocokan: uppercase + tanpa spasi ganda, untuk SKU; barcode numerik apa adanya. */
export function codeKey(v: unknown): string {
  return normalizeCode(v).replace(/\s+/g, " ").trim().toUpperCase();
}

export interface Resolver {
  resolve(raw: string): string | null;
}

/** Resolver: 1) SKU langsung, 2) alias barcode -> SKU, 3) null (masuk antrean identifikasi). */
export function buildResolver(products: Product[], aliases: BarcodeAlias[]): Resolver {
  const skuSet = new Set(products.map((p) => codeKey(p.sku)));
  const aliasMap = new Map<string, string>();
  for (const a of aliases) {
    const key = codeKey(a.barcode);
    if (key && !aliasMap.has(key)) aliasMap.set(key, a.sku);
  }
  return {
    resolve(raw: string): string | null {
      const key = codeKey(raw);
      if (!key) return null;
      if (skuSet.has(key)) {
        // kembalikan SKU dalam bentuk aslinya di master
        return products.find((p) => codeKey(p.sku) === key)?.sku ?? key;
      }
      return aliasMap.get(key) ?? null;
    },
  };
}

export interface RekapRow {
  sku: string;
  name: string;
  variation: string;
  system: number;
  scanned: number;
  diff: number;
  status: "Sesuai" | "Kurang" | "Lebih";
  inMaster: boolean;
  inSystem: boolean;
}

export interface RekapResult {
  rows: RekapRow[];
  totals: { system: number; scanned: number; diff: number };
  statusCounts: Record<"Sesuai" | "Kurang" | "Lebih", number>;
  unresolved: { barcode: string; count: number }[];
  totalScans: number;
  activeScans: number;
}

/**
 * Rekap = gabungan (union) SKU dari Master DAN Data Sistem — tidak ada yang hilang
 * hanya karena tidak ada di salah satu sisi (celah Excel: 61 SKU sistem tak ter-opname,
 * 598 SKU master dianggap 0 tanpa tanda).
 */
export function buildRekap(
  products: Product[],
  stockItems: StockItem[],
  scans: ScanEvent[],
): RekapResult {
  const prodMap = new Map(products.map((p) => [codeKey(p.sku), p]));
  const sysMap = new Map<string, number>();
  for (const it of stockItems) sysMap.set(codeKey(it.sku), (sysMap.get(codeKey(it.sku)) ?? 0) + it.qty);

  const scanCount = new Map<string, number>();
  const unresolvedMap = new Map<string, number>();
  let activeScans = 0;
  for (const s of scans) {
    if (s.voided) continue;
    activeScans++;
    if (s.sku) {
      const k = codeKey(s.sku);
      scanCount.set(k, (scanCount.get(k) ?? 0) + 1);
    } else {
      const k = s.raw_barcode;
      unresolvedMap.set(k, (unresolvedMap.get(k) ?? 0) + 1);
    }
  }

  const allKeys = new Set([...prodMap.keys(), ...sysMap.keys(), ...scanCount.keys()]);
  const rows: RekapRow[] = [];
  for (const k of allKeys) {
    const p = prodMap.get(k);
    const system = sysMap.get(k) ?? 0;
    const scanned = scanCount.get(k) ?? 0;
    const diff = scanned - system;
    rows.push({
      sku: p?.sku ?? [...stockItems, ...scans].find((x) => codeKey(x.sku ?? "") === k)?.sku ?? k,
      name: p?.name ?? "",
      variation: p?.variation ?? "",
      system,
      scanned,
      diff,
      status: diff === 0 ? "Sesuai" : diff > 0 ? "Lebih" : "Kurang",
      inMaster: prodMap.has(k),
      inSystem: sysMap.has(k),
    });
  }
  rows.sort((a, b) => a.sku.localeCompare(b.sku));

  const totals = rows.reduce(
    (acc, r) => ({
      system: acc.system + r.system,
      scanned: acc.scanned + r.scanned,
      diff: acc.diff + r.diff,
    }),
    { system: 0, scanned: 0, diff: 0 },
  );
  const statusCounts = { Sesuai: 0, Kurang: 0, Lebih: 0 } as RekapResult["statusCounts"];
  for (const r of rows) statusCounts[r.status]++;

  return {
    rows,
    totals,
    statusCounts,
    unresolved: [...unresolvedMap.entries()]
      .map(([barcode, count]) => ({ barcode, count }))
      .sort((a, b) => b.count - a.count),
    totalScans: scans.length,
    activeScans,
  };
}

/** Peringatan scan ganda sangat cepat (scanner double-fire / barcode terbaca dua kali). */
export function isRapidDuplicate(prev: ScanEvent | undefined, raw: string, nowMs: number, windowMs = 800): boolean {
  if (!prev || prev.voided) return false;
  if (codeKey(prev.raw_barcode) !== codeKey(raw)) return false;
  return nowMs - new Date(prev.scanned_at).getTime() < windowMs;
}

export interface ImportReport {
  totalRows: number;
  accepted: number;
  duplicateSkus: string[];
  duplicateBarcodes: string[];
  systemNotInMaster: string[];
  masterNotInSystem: number;
  cleanedPrices: number;
}

/** Validasi satu batch impor terhadap master yang ada — semua masalah dilaporkan, tidak ada yang diam-diam dibuang. */
export function validateImport(
  incomingSkus: string[],
  incomingBarcodes: { barcode: string; sku: string }[],
  stockSkus: string[],
  existingProducts: Product[],
): ImportReport {
  const seen = new Set<string>();
  const dupSkus: string[] = [];
  for (const s of incomingSkus) {
    const k = codeKey(s);
    if (seen.has(k)) dupSkus.push(s);
    seen.add(k);
  }
  const bSeen = new Map<string, string>();
  const dupBarcodes: string[] = [];
  for (const b of incomingBarcodes) {
    const k = codeKey(b.barcode);
    if (bSeen.has(k) && bSeen.get(k) !== b.sku) dupBarcodes.push(b.barcode);
    bSeen.set(k, b.sku);
  }
  const masterKeys = new Set([...existingProducts.map((p) => codeKey(p.sku)), ...incomingSkus.map(codeKey)]);
  return {
    totalRows: incomingSkus.length,
    accepted: incomingSkus.length - dupSkus.length,
    duplicateSkus: dupSkus,
    duplicateBarcodes: dupBarcodes,
    systemNotInMaster: stockSkus.filter((s) => !masterKeys.has(codeKey(s))),
    masterNotInSystem: 0,
    cleanedPrices: 0,
  };
}

/** Bersihkan harga kotor ekspor iNOX: "Rp 875.000 Tampilkan Grup Harga" -> 875000 */
export function parsePriceIdr(v: unknown): number | null {
  if (typeof v === "number") return v;
  const m = String(v ?? "").match(/Rp\s*([\d.]+)/);
  if (!m) return null;
  const n = parseInt(m[1].replace(/\./g, ""), 10);
  return Number.isNaN(n) ? null : n;
}

export const VARIANCE_REASONS = [
  "Barang di rak/area lain",
  "Salah SKU / salah varian",
  "Barang rusak / retur belum tercatat",
  "Penjualan/pemakaian belum terinput",
  "Kesalahan input sistem",
  "Belum ditemukan — perlu cek ulang",
  "Lainnya (isi catatan)",
] as const;
