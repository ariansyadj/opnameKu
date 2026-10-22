import { db } from "@/lib/db";
import { Card, PageTitle } from "@/components/ui";
import { formatWaktu } from "./format";
import { getRekap } from "./lib-rekap";

function Kartu({ judul, isi, catatan }: { judul: string; isi: string; catatan?: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-gray-500">{judul}</p>
      <p className="mt-1 text-2xl font-bold text-navy">{isi}</p>
      {catatan ? <p className="mt-1 text-xs text-gray-500">{catatan}</p> : null}
    </Card>
  );
}

export default async function DashboardAdmin() {
  const [jumlahSku, snapshotTerakhir, sesiBerjalan] = await Promise.all([
    db.product.count(),
    db.snapshot.findFirst({ orderBy: { downloadedAt: "desc" } }),
    db.opnameSession.findMany({
      where: { status: "BERJALAN" },
      orderBy: { createdAt: "desc" },
      select: { id: true, branch: true },
    }),
  ]);

  // Baris berselisih yang belum direview: sesi terbaru berstatus BERJALAN/REVIEW.
  const sesiAktif = await db.opnameSession.findFirst({
    where: { status: { in: ["BERJALAN", "REVIEW"] } },
    orderBy: { createdAt: "desc" },
  });
  let barisSelisih = 0;
  let sesiAktifLabel = "—";
  if (sesiAktif) {
    sesiAktifLabel = `${sesiAktif.branch} (${sesiAktif.status})`;
    const hasil = await getRekap(sesiAktif.id);
    if (hasil) barisSelisih = hasil.baris.filter((b) => b.hasil.selisih !== 0).length;
  }

  return (
    <div>
      <PageTitle
        title="Dashboard Admin"
        subtitle="Ringkasan data master, snapshot, dan sesi opname."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kartu judul="SKU di Master Produk" isi={String(jumlahSku)} />
        <Kartu
          judul="Snapshot Terakhir"
          isi={snapshotTerakhir ? snapshotTerakhir.name : "Belum ada"}
          catatan={snapshotTerakhir ? `Diunduh ${formatWaktu(snapshotTerakhir.downloadedAt)}` : undefined}
        />
        <Kartu
          judul="Sesi Berjalan"
          isi={String(sesiBerjalan.length)}
          catatan={
            sesiBerjalan.length > 0
              ? sesiBerjalan.map((s) => s.branch).join(", ")
              : undefined
          }
        />
        <Kartu
          judul="Baris Berselisih (belum direview)"
          isi={String(barisSelisih)}
          catatan={sesiAktif ? `Sesi ${sesiAktifLabel}` : "Tidak ada sesi aktif"}
        />
      </div>
    </div>
  );
}
