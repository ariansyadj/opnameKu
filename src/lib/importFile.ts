import * as XLSX from "xlsx";
import { normalizeCode, parsePriceIdr } from "./opname";

async function readRows(file: File): Promise<any[][]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }) as any[][];
}

function findHeader(rows: any[][], names: string[]): { row: number; cols: Record<string, number> } | null {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cells = (rows[r] ?? []).map((c) => String(c ?? "").trim().toLowerCase());
    const cols: Record<string, number> = {};
    let found = 0;
    for (const n of names) {
      const idx = cells.findIndex((c) => c.includes(n.toLowerCase()));
      if (idx >= 0) {
        cols[n] = idx;
        found++;
      }
    }
    if (found >= 2) return { row: r, cols };
  }
  return null;
}

export interface ParsedStock {
  branch: string;
  items: { sku: string; name: string; variation: string; category: string; price: number | null; qty: number }[];
  cleanedPrices: number;
}

/** Parse ekspor Laporan Stok iNOX (format sheet "Data Sistem" di file konsep). */
export async function parseStockReport(file: File): Promise<ParsedStock> {
  const rows = await readRows(file);
  const h = findHeader(rows, ["SKU", "Nama Produk", "Variasi", "Kategori", "Lokasi", "Harga Jual", "Stok Saat Ini"]);
  if (!h) throw new Error("Header Laporan Stok tidak ditemukan. Pastikan file ekspor iNOX berisi kolom SKU dan Stok Saat Ini.");
  const items: ParsedStock["items"] = [];
  let branch = "";
  let cleanedPrices = 0;
  for (let r = h.row + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const skuRaw = row[h.cols["SKU"]];
    if (skuRaw === undefined || skuRaw === null || String(skuRaw).trim() === "" || String(skuRaw).startsWith("Total")) continue;
    const priceRaw = h.cols["Harga Jual"] !== undefined ? row[h.cols["Harga Jual"]] : null;
    const price = parsePriceIdr(priceRaw);
    if (priceRaw && typeof priceRaw === "string" && priceRaw.includes("Tampilkan")) cleanedPrices++;
    if (!branch && h.cols["Lokasi"] !== undefined) branch = String(row[h.cols["Lokasi"]] ?? "");
    items.push({
      sku: normalizeCode(skuRaw),
      name: String(row[h.cols["Nama Produk"]] ?? ""),
      variation: String(row[h.cols["Variasi"]] ?? "").replace(/^LCD-/, ""),
      category: String(row[h.cols["Kategori"]] ?? ""),
      price,
      qty: Number(row[h.cols["Stok Saat Ini"]] ?? 0) || 0,
    });
  }
  return { branch: branch || "KWSN", items, cleanedPrices };
}

export interface ParsedMaster {
  products: { sku: string; name: string; variation: string }[];
  barcodes: { barcode: string; sku: string }[];
  duplicateSkus: string[];
}

/** Parse Master produk (SKU, Nama Produk, Variasi, Barcode 2 opsional). */
export async function parseMaster(file: File): Promise<ParsedMaster> {
  const rows = await readRows(file);
  const h = findHeader(rows, ["SKU", "Nama Produk", "Variasi"]);
  if (!h) throw new Error("Header Master tidak ditemukan (butuh kolom SKU, Nama Produk, Variasi).");
  const barcodeCol = (rows[h.row] ?? []).findIndex((c) => String(c ?? "").toLowerCase().includes("barcode"));
  const products: ParsedMaster["products"] = [];
  const barcodes: ParsedMaster["barcodes"] = [];
  const seen = new Set<string>();
  const duplicateSkus: string[] = [];
  for (let r = h.row + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const skuRaw = row[h.cols["SKU"]];
    if (skuRaw === undefined || skuRaw === null || String(skuRaw).trim() === "") continue;
    const sku = normalizeCode(skuRaw);
    if (seen.has(sku.toUpperCase())) {
      duplicateSkus.push(sku);
      continue;
    }
    seen.add(sku.toUpperCase());
    products.push({
      sku,
      name: String(row[h.cols["Nama Produk"]] ?? ""),
      variation: String(row[h.cols["Variasi"]] ?? ""),
    });
    if (barcodeCol >= 0 && row[barcodeCol] !== undefined && row[barcodeCol] !== null && String(row[barcodeCol]).trim() !== "") {
      barcodes.push({ barcode: normalizeCode(row[barcodeCol]), sku });
    }
  }
  return { products, barcodes, duplicateSkus };
}
