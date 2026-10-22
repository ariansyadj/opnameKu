import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { PilihSesiDulu, formatTanggal } from "../shared";
import { MutasiClient, type BarisMutasi } from "./mutasi-client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function formatJamPendek(d: Date) {
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export default async function MutasiPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("OPERATOR", "ADMIN");
  const sp = await searchParams;
  const sesiId = typeof sp.sesi === "string" ? sp.sesi : "";
  if (!sesiId) return <PilihSesiDulu />;

  const sesi = await db.opnameSession.findUnique({ where: { id: sesiId } });
  if (!sesi) return <PilihSesiDulu />;
  const terkunci = sesi.status === "TERKUNCI";

  const mutasi = await db.mutation.findMany({
    where: { sessionId: sesiId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { product: true, operator: true },
  });

  const baris: BarisMutasi[] = mutasi.map((m) => ({
    id: m.id,
    produk: { nama: m.product.name, varian: m.product.variant ?? "", sku: m.product.sku },
    jenis: m.type,
    arah: m.direction as "MASUK" | "KELUAR",
    quantity: m.quantity,
    note: m.note,
    jam: formatJamPendek(m.createdAt),
    operator: m.operator.name,
  }));

  return (
    <MutasiClient
      sesiId={sesiId}
      labelSesi={`${sesi.branch} · ${formatTanggal(sesi.date)}`}
      terkunci={terkunci}
      statusSesi={sesi.status}
      baris={baris}
    />
  );
}
