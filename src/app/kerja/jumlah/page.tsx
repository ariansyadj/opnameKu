import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { PilihSesiDulu, formatTanggal } from "../shared";
import { JumlahClient, type BarisJumlah } from "./jumlah-client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function JumlahPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("OPERATOR", "ADMIN");
  const sp = await searchParams;
  const sesiId = typeof sp.sesi === "string" ? sp.sesi : "";
  if (!sesiId) return <PilihSesiDulu />;

  const sesi = await db.opnameSession.findUnique({ where: { id: sesiId } });
  if (!sesi) return <PilihSesiDulu />;
  const terkunci = sesi.status !== "BERJALAN";

  const entri = await db.qtyEntry.findMany({
    where: { sessionId: sesiId },
    orderBy: { scannedAt: "desc" },
    take: 50,
    include: { product: true, operator: true },
  });

  const baris: BarisJumlah[] = entri.map((e) => ({
    id: e.id,
    produk: { nama: e.product.name, varian: e.product.variant ?? "", sku: e.product.sku },
    quantity: e.quantity,
    jam: e.scannedAt.toISOString(),
    operator: e.operator.name,
    dibatalkan: e.voided,
  }));

  return (
    <JumlahClient
      sesiId={sesiId}
      labelSesi={`${sesi.branch} · ${formatTanggal(sesi.date)}`}
      terkunci={terkunci}
      statusSesi={sesi.status}
      baris={baris}
    />
  );
}
