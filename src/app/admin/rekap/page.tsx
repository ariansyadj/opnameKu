import { db } from "@/lib/db";
import { Card, PageTitle, PrimaryButton, StatusBadge } from "@/components/ui";
import { formatTanggal } from "../format";
import { getRekap } from "../lib-rekap";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function RekapPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const daftarSesi = await db.opnameSession.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, branch: true, date: true, status: true },
  });
  const sesiId = typeof sp.sesi === "string" ? sp.sesi : (daftarSesi[0]?.id ?? "");
  const hasil = sesiId ? await getRekap(sesiId) : null;

  const total = hasil
    ? hasil.baris.reduce(
        (a, b) => ({
          snapshot: a.snapshot + b.snapshot,
          mutasi: a.mutasi + b.hasil.mutasi,
          terkoreksi: a.terkoreksi + b.hasil.terkoreksi,
          fisik: a.fisik + b.hasil.fisik,
          selisih: a.selisih + b.hasil.selisih,
        }),
        { snapshot: 0, mutasi: 0, terkoreksi: 0, fisik: 0, selisih: 0 },
      )
    : null;

  return (
    <div>
      <PageTitle
        title="Rekap Opname"
        subtitle="Perbandingan Data Sistem vs hasil fisik per produk untuk satu sesi."
      />

      {/* Pilih sesi */}
      <Card className="mb-4 p-4">
        <form method="get" action="/admin/rekap" className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Sesi</label>
            <select
              name="sesi"
              defaultValue={sesiId}
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5"
            >
              {daftarSesi.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.branch} · {formatTanggal(s.date)} · {s.status}
                </option>
              ))}
            </select>
          </div>
          <PrimaryButton type="submit">Tampilkan</PrimaryButton>
          {hasil ? (
            <a
              href={`/api/rekap/${hasil.sesi.id}/export`}
              className="touch-target inline-flex items-center justify-center rounded-lg border border-navy px-4 py-2.5 font-semibold text-navy hover:bg-navy hover:text-white"
            >
              Ekspor Excel
            </a>
          ) : null}
        </form>
      </Card>

      {hasil ? (
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-paper px-4 py-2 text-sm text-gray-600">
            Sesi <strong className="text-navy">{hasil.sesi.branch}</strong> ·{" "}
            {formatTanggal(hasil.sesi.date)} · Snapshot “{hasil.sesi.snapshotName}” ·{" "}
            <StatusBadge status={hasil.sesi.status}>{hasil.sesi.status}</StatusBadge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="bg-navy text-left text-white">
                  <th className="px-3 py-2.5">Produk (SKU + Nama)</th>
                  <th className="px-3 py-2.5 text-right">Snapshot</th>
                  <th className="px-3 py-2.5 text-right">Mutasi</th>
                  <th className="px-3 py-2.5 text-right">Stok Terkoreksi</th>
                  <th className="px-3 py-2.5 text-right">Fisik</th>
                  <th className="px-3 py-2.5 text-right">Selisih</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {hasil.baris.map((b) => (
                  <tr key={b.productId} className="border-t border-line">
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold">{b.sku}</span>
                      <br />
                      <span className="text-gray-600">{b.name}</span>
                      {b.variant ? (
                        <span className="text-gray-400"> · {b.variant}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right">{b.snapshot}</td>
                    <td
                      className="px-3 py-2 text-right"
                      title={`Masuk ${b.mutasiMasuk} − Keluar ${b.mutasiKeluar}`}
                    >
                      {b.hasil.mutasi > 0 ? `+${b.hasil.mutasi}` : b.hasil.mutasi}
                    </td>
                    <td className="px-3 py-2 text-right">{b.hasil.terkoreksi}</td>
                    <td
                      className="px-3 py-2 text-right"
                      title={`Mode 1: ${b.fisikMode1} · Mode 2: ${b.fisikMode2}`}
                    >
                      {b.hasil.fisik}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        b.hasil.selisih < 0
                          ? "text-yellow-700"
                          : b.hasil.selisih > 0
                            ? "text-red-700"
                            : "text-green-700"
                      }`}
                    >
                      {b.hasil.selisih > 0 ? `+${b.hasil.selisih}` : b.hasil.selisih}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={b.hasil.status}>{b.hasil.status}</StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
              {total ? (
                <tfoot>
                  <tr className="border-t-2 border-navy bg-yellow-100 font-bold">
                    <td className="px-3 py-2.5">TOTAL</td>
                    <td className="px-3 py-2.5 text-right">{total.snapshot}</td>
                    <td className="px-3 py-2.5 text-right">
                      {total.mutasi > 0 ? `+${total.mutasi}` : total.mutasi}
                    </td>
                    <td className="px-3 py-2.5 text-right">{total.terkoreksi}</td>
                    <td className="px-3 py-2.5 text-right">{total.fisik}</td>
                    <td className="px-3 py-2.5 text-right">
                      {total.selisih > 0 ? `+${total.selisih}` : total.selisih}
                    </td>
                    <td className="px-3 py-2.5" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </Card>
      ) : (
        <Card className="p-6 text-center text-gray-500">
          {daftarSesi.length === 0
            ? "Belum ada sesi opname. Buat dulu lewat menu Sesi Opname."
            : "Sesi tidak ditemukan."}
        </Card>
      )}
    </div>
  );
}
