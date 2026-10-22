"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as XLSX from "xlsx";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeSku, cleanPrice } from "@/lib/domain";

function selString(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

// Cari baris header: baris pertama yang punya sel berisi kata "sku" atau "kode".
function cariHeader(aoa: unknown[][]): number {
  for (let r = 0; r < aoa.length; r++) {
    const baris = aoa[r] ?? [];
    for (const sel of baris) {
      const t = selString(sel).toLowerCase();
      if (t.includes("sku") || t.includes("kode")) return r;
    }
  }
  return -1;
}

// Petakan kolom dari teks header (fleksibel, tidak peka huruf besar/kecil).
function petakanKolom(header: unknown[]): {
  sku: number;
  nama: number;
  harga: number;
  stok: number;
} {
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

export async function imporSnapshot(formData: FormData) {
  await requireRole("ADMIN");
  const file = formData.get("file");
  const branch = selString(formData.get("branch")) || null;
  if (!(file instanceof File) || file.size === 0) redirect("/admin/impor?gagal=file-kosong");

  const buf = Buffer.from(await file.arrayBuffer());
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer" });
  } catch {
    redirect("/admin/impor?gagal=file-rusak");
  }
  const namaSheet = wb.SheetNames[0];
  const ws = namaSheet ? wb.Sheets[namaSheet] : undefined;
  if (!ws) redirect("/admin/impor?gagal=tanpa-sheet");

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, raw: true });
  const idxHeader = cariHeader(aoa);
  if (idxHeader < 0) redirect("/admin/impor?gagal=tanpa-header");
  const kolom = petakanKolom(aoa[idxHeader] ?? []);
  if (kolom.sku < 0) redirect("/admin/impor?gagal=tanpa-kolom-sku");

  const items: { sku: string; name: string; price: number | null; stock: number }[] = [];
  for (let r = idxHeader + 1; r < aoa.length; r++) {
    const baris = aoa[r] ?? [];
    const sku = normalizeSku(baris[kolom.sku] as string | number | null | undefined);
    if (!sku) continue;
    const nama = kolom.nama >= 0 ? selString(baris[kolom.nama]) : "";
    const price = kolom.harga >= 0 ? cleanPrice(baris[kolom.harga] as string | number | null | undefined) : null;
    const stock = kolom.stok >= 0 ? (cleanPrice(baris[kolom.stok] as string | number | null | undefined) ?? 0) : 0;
    items.push({ sku, name: nama || sku, price, stock });
  }
  if (items.length === 0) redirect("/admin/impor?gagal=tanpa-baris");

  const snapshot = await db.snapshot.create({
    data: { name: file.name, downloadedAt: new Date(), branch },
  });
  // createMany per 500 baris agar aman di SQLite.
  for (let i = 0; i < items.length; i += 500) {
    await db.snapshotItem.createMany({
      data: items.slice(i, i + 500).map((it) => ({ ...it, snapshotId: snapshot.id })),
    });
  }

  revalidatePath("/admin/impor");
  revalidatePath("/admin/sinkron");
  redirect(`/admin/impor?ok=${items.length}`);
}
