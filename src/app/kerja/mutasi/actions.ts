"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { resolveCodeToProduct } from "@/lib/domain";

// ─── Mutasi stok sesi ini ─────────────────────────────────────

export const JENIS_MUTASI = [
  { label: "Penjualan", value: "PENJUALAN" },
  { label: "Pembelian", value: "PEMBELIAN" },
  { label: "Transfer Masuk", value: "TRANSFER_MASUK" },
  { label: "Transfer Keluar", value: "TRANSFER_KELUAR" },
  { label: "Penyesuaian", value: "PENYESUAIAN" },
  { label: "Retur Masuk", value: "RETUR_MASUK" },
  { label: "Retur Keluar", value: "RETUR_KELUAR" },
  { label: "Pemakaian Teknisi", value: "PEMAKAIAN_TEKNISI" },
  { label: "Lainnya", value: "LAINNYA" },
] as const;

export type JenisMutasi = (typeof JENIS_MUTASI)[number]["value"];
export type ArahMutasi = "MASUK" | "KELUAR";

export interface ProdukMutasi {
  id: string;
  sku: string;
  nama: string;
  varian: string;
  viaAlias: boolean;
}

async function operatorId() {
  const session = await requireRole("OPERATOR", "ADMIN");
  return (session.user as { id: string }).id;
}

// Resolusi kode/SKU → produk (alias menunjuk ke SKU induk).
export async function resolveUntukMutasi(
  rawCode: string,
): Promise<{ status: "ok"; produk: ProdukMutasi } | { status: "takDikenal" }> {
  await operatorId();
  const kode = rawCode.trim();
  if (!kode) return { status: "takDikenal" };
  const products = await db.product.findMany({
    select: { id: true, sku: true, name: true, variant: true },
  });
  const aliases = await db.productAlias.findMany({
    select: { code: true, productId: true },
  });
  const hasil = resolveCodeToProduct(kode, products, aliases);
  if (!hasil) return { status: "takDikenal" };
  const p = products.find((x) => x.id === hasil.productId)!;
  return {
    status: "ok",
    produk: {
      id: p.id,
      sku: p.sku,
      nama: p.name,
      varian: p.variant ?? "",
      viaAlias: hasil.viaAlias,
    },
  };
}

export interface InputMutasi {
  sessionId: string;
  productId: string;
  type: JenisMutasi;
  direction: ArahMutasi;
  quantity: number;
  note?: string;
}

export async function buatMutasi(
  input: InputMutasi,
): Promise<{ status: "ok"; nama: string } | { status: "error"; pesan: string }> {
  const userId = await operatorId();

  const sesi = await db.opnameSession.findUnique({ where: { id: input.sessionId } });
  if (!sesi) return { status: "error", pesan: "Sesi tidak ditemukan." };
  if (sesi.status === "TERKUNCI") {
    return { status: "error", pesan: "Sesi terkunci — mutasi ditolak." };
  }

  const produk = await db.product.findUnique({ where: { id: input.productId } });
  if (!produk) {
    return { status: "error", pesan: "Produk belum ada di Master — tidak bisa disimpan." };
  }
  const qty = Math.floor(Number(input.quantity));
  if (!Number.isFinite(qty) || qty <= 0) {
    return { status: "error", pesan: "Jumlah harus angka lebih dari 0." };
  }
  if (!JENIS_MUTASI.some((j) => j.value === input.type)) {
    return { status: "error", pesan: "Jenis transaksi tidak dikenal." };
  }
  if (input.direction !== "MASUK" && input.direction !== "KELUAR") {
    return { status: "error", pesan: "Arah harus Masuk atau Keluar." };
  }

  await db.mutation.create({
    data: {
      sessionId: input.sessionId,
      productId: input.productId,
      type: input.type,
      direction: input.direction,
      quantity: qty,
      note: input.note?.trim() || null,
      operatorId: userId,
    },
  });
  revalidatePath("/kerja/mutasi");
  return { status: "ok", nama: produk.name };
}

// Hapus mutasi (hard delete — skema tidak punya void untuk mutasi).
export async function hapusMutasi(id: string): Promise<{ ok: boolean; pesan?: string }> {
  await operatorId();
  const m = await db.mutation.findUnique({
    where: { id },
    include: { session: true },
  });
  if (!m) return { ok: false, pesan: "Mutasi tidak ditemukan." };
  if (m.session && m.session.status === "TERKUNCI") {
    return { ok: false, pesan: "Sesi terkunci — tidak bisa menghapus." };
  }
  await db.mutation.delete({ where: { id } });
  revalidatePath("/kerja/mutasi");
  return { ok: true };
}
