import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildRekap, buildResolver, normalizeCode, parsePriceIdr, type ScanEvent } from "../lib/opname";

const seedDir = join(dirname(fileURLToPath(import.meta.url)), "../../public/seed");
const products = JSON.parse(readFileSync(join(seedDir, "products.json"), "utf8"));
const aliases = JSON.parse(readFileSync(join(seedDir, "barcodes.json"), "utf8"));
const stock = JSON.parse(readFileSync(join(seedDir, "stock-kwsn-2026-09.json"), "utf8"));
const rawScans = JSON.parse(readFileSync(join(seedDir, "scans-2026-09.json"), "utf8"));
const expected = JSON.parse(readFileSync(join(seedDir, "expected-rekap.json"), "utf8"));

// Rekonstruksi sesi September 2026 seperti aplikasi akan melakukannya:
// stok sistem sesi = kolom Stok Sistem Master di Excel konsep (system_stock_hint),
// scan di-resolve ulang oleh resolver aplikasi (bukan menelan hasil formula Excel).
const stockItems = products.map((p: any) => ({ sku: p.sku, qty: p.system_stock_hint || 0 }));
const resolver = buildResolver(products, aliases);
const scans: ScanEvent[] = rawScans.map((s: any, i: number) => ({
  id: `seed-${i}`,
  session_id: "seed-sept-2026",
  raw_barcode: s.raw,
  sku: resolver.resolve(s.raw),
  scanned_by: "arsip-excel",
  scanned_at: "2026-09-25T00:00:00.000Z",
  input_method: "scanner" as const,
}));

describe("normalisasi barcode (celah angka vs teks di Excel)", () => {
  it("menyamakan angka Excel, teks, dan .0", () => {
    expect(normalizeCode(8994463691436)).toBe("8994463691436");
    expect(normalizeCode("8994463691436.0")).toBe("8994463691436");
    expect(normalizeCode(" 8994463691436 ")).toBe("8994463691436");
  });
  it("membersihkan harga kotor iNOX", () => {
    expect(parsePriceIdr("Rp 875.000 Tampilkan Grup Harga")).toBe(875000);
  });
});

describe("rekap sesi September 2026 (data asli file konsep)", () => {
  const rekap = buildRekap(products, stockItems, scans);

  it("semua 2.084 scan terhitung — tidak ada batas baris seperti COUNTIF Excel", () => {
    expect(rekap.totalScans).toBe(expected.scans_total);
    expect(rekap.activeScans).toBe(expected.scans_total);
  });

  it("EAN aksesoris yang hilang di Excel kini terpetakan; sisa tak dikenal hanya 5", () => {
    const mapped = scans.filter((s) => s.sku).length;
    expect(mapped).toBe(expected.app_expected.scans_mapped);
    expect(rekap.unresolved.reduce((a, u) => a + u.count, 0)).toBe(expected.app_expected.scans_unresolved);
    expect(resolver.resolve("8994463691436")).toBe("INX1555");
    expect(resolver.resolve("8994463691443")).toBe("INX1556");
  });

  it("total & status cocok dengan hitungan ulang independen dari data mentah", () => {
    const masterRows = rekap.rows.filter((r) => r.inMaster);
    expect(masterRows.reduce((a, r) => a + r.system, 0)).toBe(expected.app_expected.system_total_master_scope);
    expect(masterRows.reduce((a, r) => a + r.scanned, 0)).toBe(expected.app_expected.scanned_total_master_scope);
    const counts = { Sesuai: 0, Kurang: 0, Lebih: 0 } as Record<string, number>;
    for (const r of masterRows) counts[r.status]++;
    expect(counts).toEqual(expected.app_expected.status_counts);
  });

  it("snapshot Data Sistem (706 baris) juga utuh sebagai sumber stok alternatif", () => {
    expect(stock.items.length).toBe(expected.stock_rows);
  });
});
