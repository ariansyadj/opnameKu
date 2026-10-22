import { db } from "@/lib/db";
import { syncStatusFor } from "@/lib/domain";
import { Card, PageTitle, PrimaryButton, StatusBadge } from "@/components/ui";
import { formatWaktu } from "../format";
import { tambahYangBaru } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function SinkronPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const snapshots = await db.snapshot.findMany({
    orderBy: { downloadedAt: "desc" },
    include: { _count: { select: { items: true } } },
  });

  const diminta = typeof sp.snapshot === "string" ? sp.snapshot : "";
  const aktif = snapshots.find((s) => s.id === diminta) ?? snapshots[0] ?? null;
  const ditambah = typeof sp.ditambah === "string" ? parseInt(sp.ditambah, 10) : NaN;

  let baris: { sku: string; nama: string; stok: number; status: ReturnType<typeof syncStatusFor> }[] = [];
  let jumlahBaru = 0;
  if (aktif) {
    const [items, products, aliases] = await Promise.all([
      db.snapshotItem.findMany({
        where: { snapshotId: aktif.id },
        orderBy: { sku: "asc" },
        select: { sku: true, name: true, stock: true },
      }),
      db.product.findMany({ select: { id: true, sku: true } }),
      db.productAlias.findMany({ select: { code: true, productId: true, position: true } }),
    ]);
    baris = items.map((it) => ({ sku: it.sku, nama: it.name, stok: it.stock, status: syncStatusFor(it.sku, products, aliases) }));
    jumlahBaru = baris.filter((b) => b.status.kind === "BARU").length;
  }

  return (
    <div>
      <PageTitle
        title="Sinkron Master"
        subtitle="Bandingkan isi snapshot (Data Sistem) dengan Master Produk, lalu tambahkan yang BARU."
      />

      {!Number.isNaN(ditambah) ? (
        <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          Berhasil menambahkan {ditambah} SKU baru ke Master Produk.
        </div>
      ) : null}

      {/* Pilih snapshot */}
      <Card className="mb-4 p-4">
        <form method="get" action="/admin/sinkron" className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Snapshot</label>
            <select
              name="snapshot"
              defaultValue={aktif?.id ?? ""}
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5"
            >
              {snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatWaktu(s.downloadedAt)} · {s._count.items} baris
                </option>
              ))}
            </select>
          </div>
          <PrimaryButton type="submit">Tampilkan</PrimaryButton>
        </form>
      </Card>

      {aktif ? (
        <>
          <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-gray-600">
              Ditemukan <strong className="text-navy">{jumlahBaru}</strong> SKU{" "}
              <StatusBadge status="BARU">BARU</StatusBadge> dari {baris.length} baris snapshot.
            </p>
            <form action={tambahYangBaru.bind(null, aktif.id)}>
              <PrimaryButton type="submit" disabled={jumlahBaru === 0}>
                Tambahkan yang BARU ke Master
              </PrimaryButton>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="bg-navy text-left text-white">
                    <th className="px-3 py-2.5">SKU Snapshot</th>
                    <th className="px-3 py-2.5">Nama di Snapshot</th>
                    <th className="px-3 py-2.5 text-right">Stok</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {baris.map((b, i) => (
                    <tr key={`${b.sku}-${i}`} className="border-t border-line">
                      <td className="px-3 py-2 font-mono">{b.sku}</td>
                      <td className="px-3 py-2">{b.nama}</td>
                      <td className="px-3 py-2 text-right">{b.stok}</td>
                      <td className="px-3 py-2">
                        {b.status.kind === "BARU" ? (
                          <StatusBadge status="BARU">BARU</StatusBadge>
                        ) : b.status.kind === "SUDAH_ADA" ? (
                          <StatusBadge status="SUDAH ADA">SUDAH ADA</StatusBadge>
                        ) : (
                          <StatusBadge status="ALIAS">
                            SEBAGAI BARCODE {b.status.position ?? "?"} · {b.status.productSku || "—"}
                          </StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                  {baris.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                        Snapshot ini tidak punya baris.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-6 text-center text-gray-500">
          Belum ada snapshot. Impor dulu lewat menu <strong>Impor Snapshot</strong>.
        </Card>
      )}
    </div>
  );
}
