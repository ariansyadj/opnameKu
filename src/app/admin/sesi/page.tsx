import { db } from "@/lib/db";
import { Card, PageTitle, PrimaryButton, TextInput, Field, StatusBadge } from "@/components/ui";
import { formatTanggal } from "../format";
import { buatSesi, keReview, kunciSesi } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PESAN_GAGAL: Record<string, string> = {
  "snapshot-tak-ada": "Snapshot yang dipilih tidak ditemukan.",
  "tanggal-salah": "Format tanggal tidak valid.",
};

export default async function SesiPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const gagal = typeof sp.gagal === "string" ? (PESAN_GAGAL[sp.gagal] ?? "Gagal.") : undefined;

  const [daftarSesi, snapshots] = await Promise.all([
    db.opnameSession.findMany({
      orderBy: { createdAt: "desc" },
      include: { snapshot: { select: { name: true } } },
    }),
    db.snapshot.findMany({ orderBy: { downloadedAt: "desc" }, select: { id: true, name: true } }),
  ]);

  return (
    <div>
      <PageTitle
        title="Sesi Opname"
        subtitle="Kelola sesi opname per cabang dan tanggal, masing-masing menunjuk ke satu snapshot."
      />

      {gagal ? (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {gagal}
        </div>
      ) : null}

      {/* Buat sesi baru */}
      <Card className="mb-6 p-4">
        <h2 className="mb-3 font-semibold text-navy">Buat Sesi Baru</h2>
        <form action={buatSesi} className="grid gap-3 md:grid-cols-4">
          <Field label="Cabang">
            <TextInput name="branch" required placeholder="cth: KWSN" />
          </Field>
          <Field label="Tanggal">
            <TextInput name="tanggal" type="date" required />
          </Field>
          <Field label="Snapshot (Data Sistem)">
            <select
              name="snapshotId"
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5"
              defaultValue={snapshots[0]?.id ?? ""}
            >
              {snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <PrimaryButton type="submit" disabled={snapshots.length === 0}>
              Buat Sesi
            </PrimaryButton>
          </div>
        </form>
        {snapshots.length === 0 ? (
          <p className="mt-2 text-xs text-red-700">
            Belum ada snapshot — impor dulu lewat menu Impor Snapshot.
          </p>
        ) : null}
      </Card>

      {/* Daftar sesi */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="bg-navy text-left text-white">
                <th className="px-3 py-2.5">Cabang</th>
                <th className="px-3 py-2.5">Tanggal</th>
                <th className="px-3 py-2.5">Snapshot</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {daftarSesi.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-3 py-2.5 font-semibold">{s.branch}</td>
                  <td className="px-3 py-2.5">{formatTanggal(s.date)}</td>
                  <td className="px-3 py-2.5">{s.snapshot.name}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={s.status}>{s.status}</StatusBadge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-2">
                      {s.status === "BERJALAN" ? (
                        <form action={keReview.bind(null, s.id)}>
                          <button
                            type="submit"
                            className="touch-target rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-navy hover:bg-paper"
                          >
                            Ke Review
                          </button>
                        </form>
                      ) : null}
                      {s.status !== "TERKUNCI" ? (
                        <form action={kunciSesi.bind(null, s.id)}>
                          <button
                            type="submit"
                            className="touch-target rounded-lg border border-gray-400 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Kunci
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {daftarSesi.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-500">
                    Belum ada sesi opname.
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
