import { requireRole } from "@/lib/session";
import { getRekap } from "@/app/admin/lib-rekap";
import { formatTanggalIso } from "@/app/admin/format";
import { bangunXlsx, type SelEkspor } from "../../ooxml";

// GET /api/rekap/[id]/export — unduh rekap sesi sebagai .xlsx berstyle.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await requireRole("ADMIN", "OPERATOR", "VIEWER");
  const { id } = await params;

  const hasil = await getRekap(id);
  if (!hasil) {
    return new Response("Sesi tidak ditemukan.", { status: 404 });
  }
  const { sesi, baris } = hasil;

  const gayaStatus = (s: string) =>
    s === "SESUAI" ? ("sesuai" as const) : s === "KURANG" ? ("kurang" as const) : ("lebih" as const);

  const data: SelEkspor[][] = baris.map((b, i) => {
    const g = gayaStatus(b.hasil.status);
    return [
      { nilai: i + 1, gaya: g },
      { nilai: b.sku, gaya: g },
      { nilai: b.name + (b.variant ? ` (${b.variant})` : ""), gaya: g },
      { nilai: b.snapshot, gaya: g },
      { nilai: b.hasil.mutasi, gaya: g },
      { nilai: b.hasil.terkoreksi, gaya: g },
      { nilai: b.hasil.fisik, gaya: g },
      { nilai: b.hasil.selisih, gaya: g },
      { nilai: b.hasil.status, gaya: g },
    ];
  });

  // Baris TOTAL kuning di bawah.
  const t = (f: (b: (typeof baris)[number]) => number) => baris.reduce((a, b) => a + f(b), 0);
  data.push([
    { nilai: "TOTAL", gaya: "total" },
    { nilai: "", gaya: "total" },
    { nilai: "", gaya: "total" },
    { nilai: t((b) => b.snapshot), gaya: "total" },
    { nilai: t((b) => b.hasil.mutasi), gaya: "total" },
    { nilai: t((b) => b.hasil.terkoreksi), gaya: "total" },
    { nilai: t((b) => b.hasil.fisik), gaya: "total" },
    { nilai: t((b) => b.hasil.selisih), gaya: "total" },
    { nilai: "", gaya: "total" },
  ]);

  const buf = bangunXlsx(
    ["No", "SKU", "Nama Produk", "Snapshot", "Mutasi", "Stok Terkoreksi", "Fisik", "Selisih", "Status"],
    data,
    [5, 18, 36, 10, 10, 15, 10, 10, 10],
  );

  const namaAman = (s: string) => s.replace(/[^\w.\-]+/g, "_");
  const namaFile = namaAman(`rekap-${sesi.branch}-${formatTanggalIso(sesi.date)}.xlsx`);

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${namaFile}"`,
    },
  });
}
