"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeSku, resolveCodeToProduct } from "@/lib/domain";

// ─── Scan Mode 1: satu kode = satu unit ───────────────────────

export interface InfoProduk {
  id: string;
  nama: string;
  varian: string;
  viaAlias: boolean;
  jumlah: number; // jumlah berjalan produk ini di sesi (belum void)
}

export type HasilScan =
  | { status: "ok"; jam: string; produk: InfoProduk }
  | { status: "dobel"; kode: string; produk: InfoProduk }
  | { status: "takDikenal"; kode: string; jam: string }
  | { status: "error"; pesan: string };

async function operatorId() {
  const session = await requireRole("OPERATOR", "ADMIN");
  return (session.user as { id: string }).id;
}

export async function scanCode(
  sessionId: string,
  rawCode: string,
  _operatorId?: string,
): Promise<HasilScan> {
  const userId = await operatorId();

  const sesi = await db.opnameSession.findUnique({ where: { id: sessionId } });
  if (!sesi) return { status: "error", pesan: "Sesi tidak ditemukan." };
  if (sesi.status !== "BERJALAN") {
    return {
      status: "error",
      pesan: "Sesi tidak dalam status BERJALAN — scan ditolak.",
    };
  }

  const kode = rawCode.trim();
  if (!kode) return { status: "error", pesan: "Kode kosong." };

  const products = await db.product.findMany({
    select: { id: true, sku: true, name: true, variant: true },
  });
  const aliases = await db.productAlias.findMany({
    select: { code: true, productId: true },
  });
  const hasil = resolveCodeToProduct(kode, products, aliases);

  // Kode tak dikenal → catat dengan productId null (antrean identifikasi).
  if (!hasil) {
    const entri = await db.scanEntry.create({
      data: { sessionId, code: kode, productId: null, operatorId: userId },
    });
    revalidatePath("/kerja/scan");
    return { status: "takDikenal", kode, jam: entri.scannedAt.toISOString() };
  }

  const produk = products.find((p) => p.id === hasil.productId)!;
  const infoDasar = {
    id: produk.id,
    nama: produk.name,
    varian: produk.variant ?? "",
    viaAlias: hasil.viaAlias,
  };

  // Cek dobel: scan terakhir (belum void) produk yang sama oleh operator
  // yang sama < 800 ms → tolak, jangan catat.
  const terakhir = await db.scanEntry.findFirst({
    where: { sessionId, productId: hasil.productId, operatorId: userId, voided: false },
    orderBy: { scannedAt: "desc" },
  });
  if (terakhir && Date.now() - new Date(terakhir.scannedAt).getTime() < 800) {
    const jumlah = await db.scanEntry.count({
      where: { sessionId, productId: hasil.productId, voided: false },
    });
    return { status: "dobel", kode, produk: { ...infoDasar, jumlah } };
  }

  const entri = await db.scanEntry.create({
    data: { sessionId, code: kode, productId: hasil.productId, operatorId: userId },
  });
  const jumlah = await db.scanEntry.count({
    where: { sessionId, productId: hasil.productId, voided: false },
  });
  revalidatePath("/kerja/scan");
  return {
    status: "ok",
    jam: entri.scannedAt.toISOString(),
    produk: { ...infoDasar, jumlah },
  };
}

// Batalkan satu baris scan (void — data tidak dihapus).
export async function voidScan(entriId: string): Promise<{ ok: boolean; pesan?: string }> {
  await operatorId();
  const entri = await db.scanEntry.findUnique({
    where: { id: entriId },
    include: { session: true },
  });
  if (!entri) return { ok: false, pesan: "Entri tidak ditemukan." };
  if (entri.session.status === "TERKUNCI") {
    return { ok: false, pesan: "Sesi terkunci — tidak bisa membatalkan." };
  }
  await db.scanEntry.update({ where: { id: entriId }, data: { voided: true } });
  revalidatePath("/kerja/scan");
  return { ok: true };
}

