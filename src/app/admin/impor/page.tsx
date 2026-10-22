import { db } from "@/lib/db";
import { Card, PageTitle, PrimaryButton, TextInput, Field } from "@/components/ui";
import { formatWaktu } from "../format";
import { imporSnapshot } from "./actions";

const PESAN_GAGAL: Record<string, string> = {
  "file-kosong": "Pilih dulu file .xlsx yang mau diimpor.",
  "file-rusak": "File tidak bisa dibaca sebagai Excel.",
  "tanpa-sheet": "File Excel tidak punya sheet yang bisa dibaca.",
  "tanpa-header": "Tidak ketemu baris header (cari kolom berisi kata “SKU”/“Kode”).",
  "tanpa-kolom-sku": "Kolom SKU/Kode tidak ketemu di baris header.",
  "tanpa-baris": "Tidak ada baris data yang bisa diimpor.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ImporPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const gagalKode = typeof sp.gagal === "string" ? sp.gagal : "";
  const gagal = gagalKode ? (PESAN_GAGAL[gagalKode] ?? "Impor gagal.") : undefined;
  const ok = typeof sp.ok === "string" ? parseInt(sp.ok, 10) : NaN;

  const riwayat = await db.snapshot.findMany({
    orderBy: { downloadedAt: "desc" },
    include: { _count: { select: { items: true } } },
  });

  return (
    <div>
      <PageTitle
        title="Impor Snapshot"
        subtitle="Unggah file .xlsx laporan stok iNOX menjadi Data Sistem (snapshot)."
      />

      {!Number.isNaN(ok) ? (
        <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          Impor berhasil — {ok} baris tersimpan sebagai snapshot baru.
        </div>
      ) : null}
      {gagal ? (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {gagal}
        </div>
      ) : null}

      <Card className="mb-6 p-4">
        <h2 className="mb-3 font-semibold text-navy">Unggah File</h2>
        <form action={imporSnapshot} className="grid gap-3 md:grid-cols-3">
          <Field label="File .xlsx">
            <input
              type="file"
              name="file"
              accept=".xlsx,.xls"
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
            />
          </Field>
          <Field label="Cabang (opsional)">
            <TextInput name="branch" placeholder="cth: KWSN" />
          </Field>
          <div className="flex items-end">
            <PrimaryButton type="submit">Impor</PrimaryButton>
          </div>
        </form>
        <p className="mt-3 text-xs text-gray-500">
          Header terdeteksi otomatis: baris pertama yang memuat kata “SKU”/“Kode”. Kolom dikenali
          dari kata kunci: SKU/Kode, Nama/Barang/Produk, Harga, Stok/Qty/Jumlah/Saldo.
        </p>
      </Card>

      <h2 className="mb-3 font-semibold text-navy">Riwayat Snapshot</h2>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="bg-navy text-left text-white">
                <th className="px-3 py-2.5">Nama File</th>
                <th className="px-3 py-2.5">Cabang</th>
                <th className="px-3 py-2.5">Jam Download</th>
                <th className="px-3 py-2.5 text-right">Jumlah Baris</th>
              </tr>
            </thead>
            <tbody>
              {riwayat.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-3 py-2.5 font-medium">{s.name}</td>
                  <td className="px-3 py-2.5">{s.branch ?? "—"}</td>
                  <td className="px-3 py-2.5">{formatWaktu(s.downloadedAt)}</td>
                  <td className="px-3 py-2.5 text-right">{s._count.items}</td>
                </tr>
              ))}
              {riwayat.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                    Belum ada snapshot yang diimpor.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
