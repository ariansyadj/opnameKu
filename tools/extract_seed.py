#!/usr/bin/env python3
"""Ekstrak data contoh (seed) dari file konsep Excel opname ke public/seed/*.json.

Pemakaian:
    python3 tools/extract_seed.py "STOCK_OPNAME_September_2026_KWSN_Konsep.xlsx"

Menghasilkan: products.json, barcodes.json, stock-kwsn-2026-09.json,
scans-2026-09.json, expected-rekap.json (angka patokan untuk test di src/test/).
Angka app_expected dihitung dengan resolver aplikasi (normalisasi angka/teks),
BUKAN menelan hasil formula Excel.
"""
import collections
import json
import pathlib
import re
import sys

import openpyxl

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "STOCK_OPNAME_September_2026_KWSN_Konsep.xlsx")
out = pathlib.Path(__file__).resolve().parent.parent / "public" / "seed"
out.mkdir(parents=True, exist_ok=True)

wb = openpyxl.load_workbook(src, data_only=True)
m, s, d = wb["Master"], wb["Scan"], wb["Data Sistem"]


def clean(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


products, seen, dup, barcodes = [], set(), [], []
for r in range(3, m.max_row + 1):
    sku = clean(m.cell(r, 1).value)
    if not sku:
        continue
    if sku in seen:
        dup.append(sku)
        continue
    seen.add(sku)
    products.append({
        "sku": sku,
        "name": m.cell(r, 2).value or "",
        "variation": m.cell(r, 3).value or "",
        "system_stock_hint": m.cell(r, 4).value or 0,
    })
    if m.cell(r, 6).value not in (None, ""):
        barcodes.append({"barcode": clean(m.cell(r, 6).value), "sku": sku, "kind": "label"})

stock = []
for r in range(4, d.max_row + 1):
    sku = clean(d.cell(r, 1).value)
    if not sku or sku == "Total:":
        continue
    pm = re.search(r"Rp\s*([\d.]+)", str(d.cell(r, 6).value or ""))
    stock.append({
        "sku": sku, "name": d.cell(r, 2).value, "variation": str(d.cell(r, 3).value or "").replace("LCD-", ""),
        "category": d.cell(r, 4).value, "branch": d.cell(r, 5).value,
        "price": int(pm.group(1).replace(".", "")) if pm else None, "qty": d.cell(r, 7).value or 0,
    })

scans = []
for r in range(4, s.max_row + 1):
    raw = clean(s.cell(r, 1).value)
    if raw:
        scans.append({"raw": raw, "note_excel": s.cell(r, 8).value or None})

sku_set = {p["sku"] for p in products}
bmap = {b["barcode"]: b["sku"] for b in barcodes}
hint = {p["sku"]: p["system_stock_hint"] for p in products}
cnt, unres = collections.Counter(), collections.Counter()
for sc in scans:
    tgt = sc["raw"] if sc["raw"] in sku_set else bmap.get(sc["raw"])
    (cnt.update([tgt]) if tgt else unres.update([sc["raw"]]))
status = collections.Counter(
    "Sesuai" if cnt.get(k, 0) == q else "Lebih" if cnt.get(k, 0) > q else "Kurang"
    for k, q in hint.items()
)
expected = {
    "products_unique": len(products), "duplicate_skus": dup, "barcodes": len(barcodes),
    "stock_rows": len(stock), "stock_total_qty": sum(i["qty"] for i in stock),
    "scans_total": len(scans),
    "app_expected": {
        "scans_mapped": sum(cnt.values()), "scans_unresolved": sum(unres.values()),
        "unresolved_codes": dict(unres),
        "system_total_master_scope": sum(hint.values()),
        "scanned_total_master_scope": sum(cnt.values()),
        "diff_total": sum(cnt.values()) - sum(hint.values()),
        "status_counts": dict(status),
    },
}

(out / "products.json").write_text(json.dumps(products, ensure_ascii=False))
(out / "barcodes.json").write_text(json.dumps(barcodes, ensure_ascii=False))
(out / "stock-kwsn-2026-09.json").write_text(json.dumps(
    {"branch": "KWSN", "source": "Laporan Stok iNOX — file konsep September 2026", "items": stock}, ensure_ascii=False))
(out / "scans-2026-09.json").write_text(json.dumps(scans, ensure_ascii=False))
(out / "expected-rekap.json").write_text(json.dumps(expected, ensure_ascii=False, indent=1))
print(json.dumps(expected, ensure_ascii=False, indent=1))
