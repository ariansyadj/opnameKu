import Link from "next/link";
import { db } from "@/lib/db";
import { combinedSystemStock, normalizeSku } from "@/lib/domain";
import { Card, PageTitle, PrimaryButton, TextInput, Field } from "@/components/ui";
import { TombolHapus } from "../hapus-konfirmasi";
import {
  tambahProduk,
  ubahProduk,
  tambahAlias,
  hapusAlias,
  hapusProduk,
} from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PESAN_GAGAL: Record<string, string> = {
  "sku-kosong": "SKU tidak boleh kosong.",
  "sku-dobel": "SKU sudah ada di Master Produk.",
  "nama-kosong": "Nama produk tidak boleh kosong.",
  "kode-kosong": "Kode alias tidak boleh kosong.",
  "posisi-salah": "Posisi barcode harus 2, 3, atau 4.",
  "alias-dobel": "Kode alias sudah dipakai produk lain.",
  "alias-sama-sku": "Kode alias sama dengan SKU produk lain.",
  "produk-dipakai": "Produk tidak bisa dihapus karena sudah dipakai di entri scan / jumlah / mutasi.",
};

export default async function MasterPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const gagal = typeof sp.gagal === "string" ? PESAN_GAGAL[sp.gagal] : undefined;

  const where = q
    ? {
        OR: [
          { sku: { contains: q } },
          { name: { contains: q } },
        ],
      }
    : undefined;

  const [products, snapshotTerakhir] = await Promise.all([
    db.product.findMany({
      where,
      include: { aliases: { orderBy: { position: "asc" } } },
      orderBy: { sku: "asc" },
    }),
    db.snapshot.findFirst({ orderBy: { downloadedAt: "desc" } }),
  ]);

  // Peta stok snapshot terbaru untuk kolom Stok Sistem (gabungan).
  const petaStok = new Map<string, number>();
  if (snapshotTerakhir) {
    const items = await db.snapshotItem.findMany({
      where: { snapshotId: snapshotTerakhir.id },
      select: { sku: true, stock: true },
    });
    for (const it of items) {
      const k = normalizeSku(it.sku);
      petaStok.set(k, (petaStok.get(k) ?? 0) + it.stock);
    }
  }

  return (
    <div>
      <PageTitle
        title="Master Produk"
        subtitle="Daftar SKU induk beserta barcode 2/3/4 dan stok sistem dari snapshot terbaru."
      />

      {gagal ? (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {gagal}
        </div>
      ) : null}

      {/* Cari */}
      <Card className="mb-4 p-4">
        <form method="get" action="/admin/master" className="flex gap-2">
          <TextInput
            name="q"
            defaultValue={q}
            placeholder="Cari SKU atau nama produk…"
            aria-label="Cari SKU atau nama"
          />
          <PrimaryButton type="submit">Cari</PrimaryButton>
          {q ? (
            <Link
              href="/admin/master"
              className="touch-target inline-flex items-center rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-gray-700"
            >
              Reset
            </Link>
          ) : null}
        </form>
        <p className="mt-2 text-xs text-gray-500">
          Menampilkan {products.length} produk
          {snapshotTerakhir ? ` · stok sistem dari “${snapshotTerakhir.name}”` : " · belum ada snapshot"}
        </p>
      </Card>

      {/* Tambah produk */}
      <Card className="mb-4 p-4">
        <h2 className="mb-3 font-semibold text-navy">Tambah Produk</h2>
        <form action={tambahProduk} className="grid gap-3 md:grid-cols-4">
          <Field label="SKU">
            <TextInput name="sku" required placeholder="cth: INX0984-6" />
          </Field>
          <Field label="Nama">
            <TextInput name="nama" required placeholder="cth: LCD iPhone XR GX" />
          </Field>
          <Field label="Variasi (opsional)">
            <TextInput name="variasi" placeholder="cth: OLED GX" />
          </Field>
          <div className="flex items-end">
            <PrimaryButton type="submit">Tambah</PrimaryButton>
          </div>
        </form>
      </Card>

      {/* Tabel produk */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="bg-navy text-left text-white">
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Nama</th>
                <th className="px-3 py-2.5">Variasi</th>
                <th className="px-3 py-2.5">Barcode 2</th>
                <th className="px-3 py-2.5">Barcode 3</th>
                <th className="px-3 py-2.5">Barcode 4</th>
                <th className="px-3 py-2.5 text-right">Stok Sistem</th>
                <th className="px-3 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const kode = (pos: number) =>
                  p.aliases.find((a) => a.position === pos)?.code ?? "—";
                const stokSistem = combinedSystemStock(
                  p.sku,
                  p.aliases.map((a) => a.code),
                  petaStok,
                );
                return (
                  <tr key={p.id} className="border-t border-line align-top">
                    <td className="px-3 py-2.5 font-mono font-semibold">{p.sku}</td>
                    <td className="px-3 py-2.5">{p.name}</td>
                    <td className="px-3 py-2.5">{p.variant ?? "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{kode(2)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{kode(3)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{kode(4)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{stokSistem}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col gap-2">
                        {/* Ubah nama/variasi */}
                        <details className="text-xs">
                          <summary className="cursor-pointer font-medium text-navy underline">
                            Ubah
                          </summary>
                          <form
                            action={ubahProduk.bind(null, p.id)}
                            className="mt-2 flex min-w-[220px] flex-col gap-2 rounded-lg border border-line bg-paper p-2"
                          >
                            <Field label="Nama">
                              <TextInput name="nama" required defaultValue={p.name} />
                            </Field>
                            <Field label="Variasi">
                              <TextInput name="variasi" defaultValue={p.variant ?? ""} />
                            </Field>
                            <PrimaryButton type="submit" className="py-1.5 text-sm">
                              Simpan
                            </PrimaryButton>
                          </form>
                        </details>
                        {/* Tambah alias */}
                        <details className="text-xs">
                          <summary className="cursor-pointer font-medium text-navy underline">
                            + Barcode
                          </summary>
                          <form
                            action={tambahAlias.bind(null, p.id)}
                            className="mt-2 flex min-w-[220px] flex-col gap-2 rounded-lg border border-line bg-paper p-2"
                          >
                            <Field label="Kode barcode">
                              <TextInput name="code" required placeholder="Kode barcode" />
                            </Field>
                            <Field label="Posisi">
                              <select
                                name="position"
                                className="w-full rounded-lg border border-line bg-white px-3 py-2.5"
                                defaultValue="2"
                              >
                                <option value="2">Barcode 2</option>
                                <option value="3">Barcode 3</option>
                                <option value="4">Barcode 4</option>
                              </select>
                            </Field>
                            <PrimaryButton type="submit" className="py-1.5 text-sm">
                              Tambah
                            </PrimaryButton>
                          </form>
                        </details>
                        {/* Daftar alias + hapus */}
                        {p.aliases.length > 0 ? (
                          <ul className="text-xs text-gray-600">
                            {p.aliases.map((a) => (
                              <li key={a.id} className="flex items-center gap-2 py-0.5">
                                <span className="font-mono">
                                  B{a.position}: {a.code}
                                </span>
                                <TombolHapus
                                  aksi={hapusAlias.bind(null, a.id)}
                                  label="×"
                                  pesan={`Hapus alias ${a.code} (Barcode ${a.position}) dari ${p.sku}?`}
                                  className="px-1.5 py-0.5 text-[11px]"
                                />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <TombolHapus
                          aksi={hapusProduk.bind(null, p.id)}
                          label="Hapus produk"
                          pesan={`Hapus produk ${p.sku} dari Master? Hanya bisa bila belum dipakai di entri/mutasi.`}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-500">
                    {q ? "Tidak ada produk yang cocok." : "Belum ada produk di Master."}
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
