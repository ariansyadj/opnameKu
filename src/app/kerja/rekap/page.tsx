import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { calcRekap, combinedSystemStock, normalizeSku } from "@/lib/domain";
import { Card, PageTitle, StatusBadge } from "@/components/ui";
import { PilihSesiDulu, formatTanggal } from "../shared";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

interface BarisRekap {
  sku: string;
  nama: string;
  varian: string;
  snapshot: number;
  mutasi: number;
  terkoreksi: number;
  fisik: number;
  selisih: number;
  status: "SESUAI" | "KURANG" | "LEBIH";
}

// Rekap ringkas operator: hanya yang berselisih (KURANG/LEBIH).
// Rumus sama dengan admin: Terkoreksi = Snapshot + Mutasi; Fisik = Scan + Jumlah.
export default async function RekapPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("OPERATOR", "ADMIN");
  const sp = await searchParams;
  const sesiId = typeof sp.sesi === "string" ? sp.sesi : "";
  if (!sesiId) return <PilihSesiDulu />;

  const sesi = await db.opnameSession.findUnique({ where: { id: sesiId } });
  if (!sesi) return <PilihSesiDulu />;

  const [snapshotItems, products, aliases, scans, qtys, mutasi] = await Promise.all([
    db.snapshotItem.findMany({ where: { snapshotId: sesi.snapshotId } }),
    db.product.findMany({ orderBy: { sku: "asc" } }),
    db.productAlias.findMany(),
    db.scanEntry.findMany({
      where: { sessionId: sesiId, voided: false, productId: { not: null } },
      select: { productId: true },
    }),
    db.qtyEntry.findMany({
      where: { sessionId: sesiId, voided: false },
      select: { productId: true, quantity: true },
    }),
    db.mutation.findMany({
      where: { sessionId: sesiId },
      select: { productId: true, direction: true, quantity: true },
    }),
  ]);

  // Stok sistem gabungan per SKU ternormalisasi.
  const stokSnapshot = new Map<string, number>();
  for (const item of snapshotItems) {
    const k = normalizeSku(item.sku);
    stokSnapshot.set(k, (stokSnapshot.get(k) ?? 0) + item.stock);
  }
  const aliasPerProduk = new Map<string, string[]>();
  for (const a of aliases) {
    const arr = aliasPerProduk.get(a.productId) ?? [];
    arr.push(a.code);
    aliasPerProduk.set(a.productId, arr);
  }

  const fisikMode1 = new Map<string, number>();
  for (const s of scans) {
    if (s.productId) fisikMode1.set(s.productId, (fisikMode1.get(s.productId) ?? 0) + 1);
  }
  const fisikMode2 = new Map<string, number>();
  for (const q of qtys) {
    fisikMode2.set(q.productId, (fisikMode2.get(q.productId) ?? 0) + q.quantity);
  }
  const mutMasuk = new Map<string, number>();
  const mutKeluar = new Map<string, number>();
  for (const m of mutasi) {
    const peta = m.direction === "MASUK" ? mutMasuk : mutKeluar;
    peta.set(m.productId, (peta.get(m.productId) ?? 0) + m.quantity);
  }

  let sesuai = 0;
  let kurang = 0;
  let lebih = 0;
  const berselisih: BarisRekap[] = [];

  for (const p of products) {
    const r = calcRekap({
      snapshot: combinedSystemStock(p.sku, aliasPerProduk.get(p.id) ?? [], stokSnapshot),
      mutasiMasuk: mutMasuk.get(p.id) ?? 0,
      mutasiKeluar: mutKeluar.get(p.id) ?? 0,
      fisikMode1: fisikMode1.get(p.id) ?? 0,
      fisikMode2: fisikMode2.get(p.id) ?? 0,
    });
    if (r.status === "SESUAI") {
      sesuai += 1;
    } else if (r.status === "KURANG") {
      kurang += 1;
      berselisih.push({
        sku: p.sku,
        nama: p.name,
        varian: p.variant ?? "",
        snapshot: r.terkoreksi - r.mutasi,
        mutasi: r.mutasi,
        terkoreksi: r.terkoreksi,
        fisik: r.fisik,
        selisih: r.selisih,
        status: r.status,
      });
    } else {
      lebih += 1;
      berselisih.push({
        sku: p.sku,
        nama: p.name,
        varian: p.variant ?? "",
        snapshot: r.terkoreksi - r.mutasi,
        mutasi: r.mutasi,
        terkoreksi: r.terkoreksi,
        fisik: r.fisik,
        selisih: r.selisih,
        status: r.status,
      });
    }
  }

  return (
    <div>
      <PageTitle
        title="Rekap Selisih"
        subtitle={`${sesi.branch} · ${formatTanggal(sesi.date)}`}
      />

      <Card className="mb-4 p-4">
        <p className="text-center text-sm font-semibold">
          <span className="text-green-800">{sesuai} sesuai</span>
          {" · "}
          <span className="text-yellow-800">{kurang} kurang</span>
          {" · "}
          <span className="text-red-800">{lebih} lebih</span>
        </p>
        <p className="mt-1 text-center text-xs text-gray-500">
          Yang sesuai disembunyikan — hanya yang berselisih ditampilkan.
        </p>
      </Card>

      {berselisih.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-lg font-bold text-green-800">🎉 Semua sesuai!</p>
          <p className="mt-1 text-sm text-gray-600">
            Tidak ada selisih antara data sistem dan hasil opname.
          </p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {berselisih.map((b) => (
            <li key={b.sku}>
              <Card className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {b.nama}
                      {b.varian ? <span className="text-gray-500"> · {b.varian}</span> : null}
                    </p>
                    <p className="font-mono text-xs text-gray-500">{b.sku}</p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1 text-center text-xs">
                  <div className="rounded bg-gray-100 px-1 py-1.5">
                    <p className="text-gray-500">Sistem</p>
                    <p className="font-bold">{b.snapshot}</p>
                  </div>
                  <div className="rounded bg-gray-100 px-1 py-1.5">
                    <p className="text-gray-500">Mutasi</p>
                    <p className="font-bold">
                      {b.mutasi > 0 ? `+${b.mutasi}` : b.mutasi}
                    </p>
                  </div>
                  <div className="rounded bg-gray-100 px-1 py-1.5">
                    <p className="text-gray-500">Fisik</p>
                    <p className="font-bold">{b.fisik}</p>
                  </div>
                  <div
                    className={`rounded px-1 py-1.5 ${
                      b.status === "KURANG" ? "bg-badge-kurang" : "bg-badge-lebih"
                    }`}
                  >
                    <p className="text-gray-600">Selisih</p>
                    <p className="font-bold">
                      {b.selisih > 0 ? `+${b.selisih}` : b.selisih}
                    </p>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-center text-xs text-gray-500">
        Perlu rekap lengkap + ekspor Excel? Minta admin — menu ada di area admin.{" "}
        <Link href="/kerja" className="font-semibold text-navy underline">
          Kembali ke daftar sesi
        </Link>
      </p>
    </div>
  );
}
