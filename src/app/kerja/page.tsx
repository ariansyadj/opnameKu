import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { Card, PageTitle, StatusBadge } from "@/components/ui";
import { formatTanggal } from "./shared";

// Daftar sesi: BERJALAN bisa dipilih untuk kerja, REVIEW hanya lihat rekap.
export default async function KerjaPage() {
  await requireRole("OPERATOR", "ADMIN");

  const sessions = await db.opnameSession.findMany({
    where: { status: { in: ["BERJALAN", "REVIEW"] } },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { scanEntries: { where: { voided: false } } },
      },
    },
  });

  return (
    <div>
      <PageTitle
        title="Pilih Sesi Opname"
        subtitle="Sesi yang sedang berjalan — ketuk Pilih untuk mulai scan."
      />

      {sessions.length === 0 ? (
        <Card className="p-6 text-center text-gray-600">
          Belum ada sesi yang berjalan.
          <br />
          Minta admin membuat sesi opname dulu.
        </Card>
      ) : (
        <ul className="space-y-3">
          {sessions.map((s) => {
            const berjalan = s.status === "BERJALAN";
            return (
              <li key={s.id}>
                <Card className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-navy">{s.branch}</span>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-1 text-sm text-gray-600">
                      {formatTanggal(s.date)} · {s._count.scanEntries} item ter-scan
                    </p>
                  </div>
                  {berjalan ? (
                    <Link
                      href={`/kerja/scan?sesi=${s.id}`}
                      className="touch-target inline-flex shrink-0 items-center justify-center rounded-lg bg-navy px-5 font-semibold text-white"
                    >
                      Pilih
                    </Link>
                  ) : (
                    <Link
                      href={`/kerja/rekap?sesi=${s.id}`}
                      className="touch-target inline-flex shrink-0 items-center justify-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-navy"
                    >
                      Lihat rekap
                    </Link>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
