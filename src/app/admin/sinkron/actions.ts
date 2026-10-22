"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeSku, syncStatusFor } from "@/lib/domain";

// Tambahkan semua SKU berstatus BARU ke Master (append-only).
// SKU yang sudah ada / sudah jadi alias tidak pernah diubah atau dihapus.
export async function tambahYangBaru(snapshotId: string) {
  await requireRole("ADMIN");
  const [items, products, aliases] = await Promise.all([
    db.snapshotItem.findMany({
      where: { snapshotId },
      select: { sku: true, name: true },
    }),
    db.product.findMany({ select: { id: true, sku: true } }),
    db.productAlias.findMany({ select: { code: true, productId: true, position: true } }),
  ]);

  // Kumpulkan SKU BARU, deduplikasi dalam file yang sama (pakai nama pertama).
  const baru = new Map<string, string>();
  for (const it of items) {
    const sku = normalizeSku(it.sku);
    if (!sku || baru.has(sku)) continue;
    const status = syncStatusFor(sku, products, aliases);
    if (status.kind === "BARU") baru.set(sku, it.name?.trim() || sku);
  }

  if (baru.size > 0) {
    await db.product.createMany({
      data: [...baru.entries()].map(([sku, name]) => ({ sku, name })),
    });
  }

  revalidatePath("/admin/sinkron");
  revalidatePath("/admin/master");
  redirect(`/admin/sinkron?snapshot=${snapshotId}&ditambah=${baru.size}`);
}
