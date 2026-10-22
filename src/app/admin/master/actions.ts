"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeSku } from "@/lib/domain";

async function pastikanAdmin() {
  await requireRole("ADMIN");
}

function teks(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

const skemaProduk = z.object({
  sku: z.string().min(1, "SKU wajib diisi"),
  nama: z.string().min(1, "Nama wajib diisi"),
  variasi: z.string().optional(),
});

// ─── Tambah produk baru ───
export async function tambahProduk(formData: FormData) {
  await pastikanAdmin();
  const v = skemaProduk.parse({
    sku: teks(formData.get("sku")),
    nama: teks(formData.get("nama")),
    variasi: teks(formData.get("variasi")),
  });
  const sku = normalizeSku(v.sku);
  if (!sku) redirect("/admin/master?gagal=sku-kosong");
  const dobel = await db.product.findUnique({ where: { sku } });
  if (dobel) redirect("/admin/master?gagal=sku-dobel");
  await db.product.create({
    data: { sku, name: v.nama, variant: v.variasi || null },
  });
  revalidatePath("/admin/master");
}

// ─── Ubah nama / variasi produk ───
export async function ubahProduk(id: string, formData: FormData) {
  await pastikanAdmin();
  const nama = teks(formData.get("nama"));
  if (!nama) redirect("/admin/master?gagal=nama-kosong");
  const variasi = teks(formData.get("variasi"));
  await db.product.update({
    where: { id },
    data: { name: nama, variant: variasi || null },
  });
  revalidatePath("/admin/master");
}

// ─── Tambah alias barcode 2/3/4 ───
export async function tambahAlias(productId: string, formData: FormData) {
  await pastikanAdmin();
  const code = normalizeSku(teks(formData.get("code")));
  if (!code) redirect("/admin/master?gagal=kode-kosong");
  const position = parseInt(teks(formData.get("position")), 10);
  if (![2, 3, 4].includes(position)) redirect("/admin/master?gagal=posisi-salah");

  const [aliasDobel, skuSama] = await Promise.all([
    db.productAlias.findUnique({ where: { code } }),
    db.product.findUnique({ where: { sku: code } }),
  ]);
  if (aliasDobel) redirect("/admin/master?gagal=alias-dobel");
  if (skuSama && skuSama.id !== productId) redirect("/admin/master?gagal=alias-sama-sku");

  await db.productAlias.create({ data: { productId, code, position } });
  revalidatePath("/admin/master");
}

// ─── Hapus alias ───
export async function hapusAlias(id: string) {
  await pastikanAdmin();
  await db.productAlias.delete({ where: { id } });
  revalidatePath("/admin/master");
}

// ─── Hapus produk — hanya bila belum dipakai di entri/mutasi ───
export async function hapusProduk(id: string) {
  await pastikanAdmin();
  const [scan, qty, mutasi] = await Promise.all([
    db.scanEntry.count({ where: { productId: id } }),
    db.qtyEntry.count({ where: { productId: id } }),
    db.mutation.count({ where: { productId: id } }),
  ]);
  if (scan + qty + mutasi > 0) redirect("/admin/master?gagal=produk-dipakai");
  await db.product.delete({ where: { id } });
  revalidatePath("/admin/master");
}
