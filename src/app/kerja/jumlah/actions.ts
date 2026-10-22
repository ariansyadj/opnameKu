"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { resolveCodeToProduct } from "@/lib/domain";

// ─── Input Jumlah Mode 2: scan sekali + ketik jumlah fisik ───

export interface ProdukJumlah {
  id: string;
  sku: string;
  nama: string;
  varian: string;
  viaAlias: boolean;
}

export type HasilResolusi =
  | { status: "ok"; produk: ProdukJumlah; totalBerjalan: number }
  | { status: "takDikenal" }
  | { status: "error"; pesan: string };

async function operatorId() {
  const session = await requireRole("OPERATOR", "ADMIN");
  return (session.user as { id: string }).id;
}

async function sesiBerjalan(sessionId: string) {
  const sesi = await db.opnameSession.findUnique({ where: { id: sessionId } });
  if (!sesi) return { ok: false as const, pesan: "Sesi tidak ditemukan." };
  if (sesi.status !== "BERJALAN") {
    return {
      ok: false as const,
      pesan: "Sesi tidak dalam status BERJALAN — input ditolak.",
    };
  }
  return { ok: true as const };
}

async function totalBerjalan(sessionId: string, productId: string) {
  const agg = await db.qtyEntry.aggregate({
    where: { sessionId, productId, voided: false },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}

// Langkah 1: resolusi kode → produk. Kode yang tidak ada di Master ditolak.
export async function resolveUntukJumlah(
  sessionId: string,
  rawCode: string,
): Promise<HasilResolusi> {
  await operatorId();
  const cek = await sesiBerjalan(sessionId);
  if (!cek.ok) return { status: "error", pesan: cek.pesan };

  const kode = rawCode.trim();
  if (!kode) return { status: "error", pesan: "Kode kosong." };

  const products = await db.product.findMany({
    select: { id: true, sku: true, name: true, variant: true },
  });
  const aliases = await db.productAlias.findMany({
    select: { code: true, productId: true },
  });
  const hasil = resolveCodeToProduct(kode, products, aliases);
  if (!hasil) return { status: "takDikenal" };

  const p = products.find((x) => x.id === hasil.productId)!;
  const total = await totalBerjalan(sessionId, p.id);
  return {
    status: "ok",
    produk: {
      id: p.id,
      sku: p.sku,
      nama: p.name,
      varian: p.variant ?? "",
      viaAlias: hasil.viaAlias,
    },
    totalBerjalan: total,
  };
}

// Langkah 2: simpan jumlah.
export async function simpanJumlah(
  sessionId: string,
  productId: string,
  quantity: number,
): Promise<
  | { status: "ok"; sudahAda: boolean; totalBerjalan: number; nama: string }
  | { status: "error"; pesan: string }
> {
  const userId = await operatorId();
  const cek = await sesiBerjalan(sessionId);
  if (!cek.ok) return { status: "error", pesan: cek.pesan };

  const produk = await db.product.findUnique({ where: { id: productId } });
  if (!produk) {
    return { status: "error", pesan: "Produk belum ada di Master — tidak bisa disimpan." };
  }
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty <= 0) {
    return { status: "error", pesan: "Jumlah harus angka lebih dari 0." };
  }

  const sebelum = await totalBerjalan(sessionId, productId);
  await db.qtyEntry.create({
    data: { sessionId, productId, quantity: qty, operatorId: userId },
  });
  revalidatePath("/kerja/jumlah");
  return {
    status: "ok",
    sudahAda: sebelum > 0,
    totalBerjalan: sebelum + qty,
    nama: produk.name,
  };
}

// Batalkan satu baris input jumlah (void — data tidak dihapus).
export async function voidQty(entriId: string): Promise<{ ok: boolean; pesan?: string }> {
  await operatorId();
  const entri = await db.qtyEntry.findUnique({
    where: { id: entriId },
    include: { session: true },
  });
  if (!entri) return { ok: false, pesan: "Entri tidak ditemukan." };
  if (entri.session.status === "TERKUNCI") {
    return { ok: false, pesan: "Sesi terkunci — tidak bisa membatalkan." };
  }
  await db.qtyEntry.update({ where: { id: entriId }, data: { voided: true } });
  revalidatePath("/kerja/jumlah");
  return { ok: true };
}
