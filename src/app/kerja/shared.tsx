import Link from "next/link";
import { Card } from "@/components/ui";

// Ditampilkan halaman kerja bila search param `sesi` belum dipilih.
export function PilihSesiDulu() {
  return (
    <Card className="p-6 text-center">
      <p className="mb-4 text-gray-600">
        Pilih dulu sesi opname yang mau dikerjakan.
      </p>
      <Link
        href="/kerja"
        className="touch-target inline-flex items-center justify-center rounded-lg bg-navy px-4 font-semibold text-white"
      >
        Pilih Sesi
      </Link>
    </Card>
  );
}

export function formatTanggal(d: Date) {
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatJam(iso: string) {
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
