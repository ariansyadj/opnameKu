import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeSku } from "@/lib/domain";
import { PilihSesiDulu, formatTanggal } from "../shared";
import { ScanClient, type BarisScan, type AntreanTakDikenal } from "./scan-client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ScanPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("OPERATOR", "ADMIN");
  const sp = await searchParams;
  const sesiId = typeof sp.sesi === "string" ? sp.sesi : "";
  if (!sesiId) return <PilihSesiDulu />;

  const sesi = await db.opnameSession.findUnique({ where: { id: sesiId } });
  if (!sesi) {
    return <PilihSesiDulu />;
  }
  const terkunci = sesi.status !== "BERJALAN";

  // 20 scan terakhir sesi ini (termasuk yang sudah dibatalkan, untuk audit).
  const [entri, aliases] = await Promise.all([
    db.scanEntry.findMany({
      where: { sessionId: sesiId },
      orderBy: { scannedAt: "desc" },
      take: 20,
      include: { product: true, operator: true },
    }),
    db.productAlias.findMany({ select: { code: true, productId: true } }),
  ]);

  // Jumlah berjalan per produk (belum void) — dipakai di tiap baris.
  const hitung = await db.scanEntry.groupBy({
    by: ["productId"],
    where: { sessionId: sesiId, voided: false, productId: { not: null } },
    _count: { _all: true },
  });
  const petaJumlah = new Map<string, number>();
  for (const h of hitung) {
    if (h.productId) petaJumlah.set(h.productId, h._count._all);
  }

  const baris: BarisScan[] = entri.map((e) => {
    const kodeNorm = normalizeSku(e.code);
    const viaAlias =
      !!e.product &&
      normalizeSku(e.product.sku) !== kodeNorm &&
      aliases.some(
        (a) => a.productId === e.productId && normalizeSku(a.code) === kodeNorm,
      );
    return {
      id: e.id,
      kode: e.code,
      produk: e.product
        ? { nama: e.product.name, varian: e.product.variant ?? "", viaAlias }
        : null,
      jumlahBerjalan: e.productId ? (petaJumlah.get(e.productId) ?? 0) : 0,
      jam: e.scannedAt.toISOString(),
      operator: e.operator.name,
      dibatalkan: e.voided,
    };
  });

  // Antrean kode tak dikenal: kelompokkan per kode (belum void).
  const takDikenal = await db.scanEntry.findMany({
    where: { sessionId: sesiId, voided: false, productId: null },
    orderBy: { scannedAt: "desc" },
    take: 200,
    select: { code: true, scannedAt: true },
  });
  const petaAntrean = new Map<string, { jumlah: number; jamTerakhir: string }>();
  for (const t of takDikenal) {
    const ada = petaAntrean.get(t.code);
    if (ada) {
      ada.jumlah += 1;
    } else {
      petaAntrean.set(t.code, { jumlah: 1, jamTerakhir: t.scannedAt.toISOString() });
    }
  }
  const antrean: AntreanTakDikenal[] = [...petaAntrean.entries()].map(([kode, v]) => ({
    kode,
    jumlah: v.jumlah,
    jamTerakhir: v.jamTerakhir,
  }));

  return (
    <ScanClient
      sesiId={sesiId}
      labelSesi={`${sesi.branch} · ${formatTanggal(sesi.date)}`}
      terkunci={terkunci}
      statusSesi={sesi.status}
      baris={baris}
      antrean={antrean}
    />
  );
}
