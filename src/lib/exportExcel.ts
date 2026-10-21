import ExcelJS from "exceljs";
import type { RekapResult } from "./opname";

// Ekspor mengikuti FORMAT BAKU perbandingan stok yang ditetapkan user (21-10-2026):
// judul/header biru 1F4E79, Sesuai hijau E2EFDA, Kurang kuning FFF2CC,
// Lebih merah muda FCE4E4, baris TOTAL kuning, border B0B0B0, freeze A5,
// plus sheet Rekap ringkasan.

const BLUE = "1F4E79";
const GREEN = "E2EFDA";
const YELLOW = "FFF2CC";
const PINK = "FCE4E4";
const BORDER = { style: "thin" as const, color: { argb: "FFB0B0B0" } };
const ALL_BORDERS = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };

export async function exportRekapExcel(opts: {
  sessionName: string;
  branch: string;
  date: string;
  rekap: RekapResult;
  varianceNotes?: Record<string, string>;
}): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Perbandingan");
  ws.mergeCells("A2:H2");
  ws.getCell("A1").value = `PERBANDINGAN STOK OPNAME — ${opts.sessionName.toUpperCase()} [Cabang: ${opts.branch}]`;
  ws.getCell("A1").font = { size: 13, bold: true, color: { argb: "FF" + BLUE } };
  ws.getCell("A2").value =
    `Sumber fisik: scan barcode aplikasi OpnameKu (tercatat per operator + waktu). ` +
    `Sumber sistem: snapshot Laporan Stok iNOX yang dipakai sesi ini. Diekspor ${new Date().toLocaleString("id-ID")}.`;
  ws.getCell("A2").alignment = { wrapText: true, vertical: "top" };
  ws.getRow(2).height = 30;

  const headers = ["No", "SKU", "Produk", "Variasi", "Stok Sistem", "Hasil Scan (Fisik)", "Selisih (Fisik − Sistem)", "Status", "Catatan Selisih"];
  const hr = ws.getRow(4);
  headers.forEach((h, i) => {
    const c = hr.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + BLUE } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = ALL_BORDERS;
  });
  hr.height = 36;

  let r = 5;
  opts.rekap.rows.forEach((row, idx) => {
    const excelRow = ws.getRow(r++);
    const vals = [idx + 1, row.sku, row.name, row.variation, row.system, row.scanned, row.diff, row.status === "Sesuai" ? "COCOK" : row.status === "Kurang" ? "FISIK KURANG" : "FISIK LEBIH", opts.varianceNotes?.[row.sku] ?? ""];
    vals.forEach((v, i) => {
      const c = excelRow.getCell(i + 1);
      c.value = v as any;
      c.border = ALL_BORDERS;
      c.alignment = { vertical: "top", wrapText: i === 2 || i === 3 || i === 8 };
    });
    const statusCell = excelRow.getCell(8);
    statusCell.font = { bold: true };
    statusCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF" + (row.status === "Sesuai" ? GREEN : row.status === "Kurang" ? YELLOW : PINK) },
    };
  });

  const totalRow = ws.getRow(r);
  totalRow.getCell(1).value = "";
  totalRow.getCell(2).value = "TOTAL";
  totalRow.getCell(5).value = opts.rekap.totals.system;
  totalRow.getCell(6).value = opts.rekap.totals.scanned;
  totalRow.getCell(7).value = opts.rekap.totals.diff;
  for (let i = 1; i <= 9; i++) {
    const c = totalRow.getCell(i);
    c.font = { bold: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + YELLOW } };
    c.border = ALL_BORDERS;
  }

  const widths = [5, 18, 34, 20, 12, 14, 14, 15, 42];
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: "frozen", ySplit: 4 }];

  const rekap = wb.addWorksheet("Rekap");
  rekap.getCell("A1").value = `REKAP OPNAME — ${opts.sessionName}`;
  rekap.getCell("A1").font = { size: 13, bold: true, color: { argb: "FF" + BLUE } };
  rekap.getColumn(1).width = 34;
  rekap.getColumn(2).width = 110;
  const lines: [string, string][] = [
    ["Tanggal opname", opts.date],
    ["Cabang", opts.branch],
    ["Jumlah SKU dibandingkan", String(opts.rekap.rows.length)],
    ["Total stok sistem", String(opts.rekap.totals.system)],
    ["Total hasil scan (fisik)", String(opts.rekap.totals.scanned)],
    ["Selisih bersih", String(opts.rekap.totals.diff)],
    ["Status — Sesuai", String(opts.rekap.statusCounts.Sesuai)],
    ["Status — Kurang", String(opts.rekap.statusCounts.Kurang)],
    ["Status — Lebih", String(opts.rekap.statusCounts.Lebih)],
    ["Scan belum teridentifikasi", opts.rekap.unresolved.map((u) => `${u.barcode} ×${u.count}`).join(", ") || "Tidak ada"],
    ["Cara membaca", "Kurang = fisik di lokasi opname lebih sedikit dari total sistem cabang (bisa berarti barang ada di area lain). Lebih = fisik melebihi total sistem cabang (perlu dicek)."],
  ];
  lines.forEach(([a, b], i) => {
    const row = rekap.getRow(i + 3);
    row.getCell(1).value = a;
    row.getCell(1).font = { bold: true };
    row.getCell(1).alignment = { wrapText: true, vertical: "top" };
    row.getCell(2).value = b;
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
