"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  JENIS_MUTASI,
  buatMutasi,
  hapusMutasi,
  resolveUntukMutasi,
  type ArahMutasi,
  type JenisMutasi,
  type ProdukMutasi,
} from "./actions";
import { Card, Field, PageTitle, PrimaryButton, TextInput } from "@/components/ui";
import { ToastBar, type Toast } from "../toast";
import { beep } from "../beep";

export interface BarisMutasi {
  id: string;
  produk: { nama: string; varian: string; sku: string };
  jenis: string;
  arah: ArahMutasi;
  quantity: number;
  note: string | null;
  jam: string;
  operator: string;
}

const LABEL_JENIS: Record<string, string> = Object.fromEntries(
  JENIS_MUTASI.map((j) => [j.value, j.label]),
);

interface Props {
  sesiId: string;
  labelSesi: string;
  terkunci: boolean;
  statusSesi: string;
  baris: BarisMutasi[];
}

export function MutasiClient({ sesiId, labelSesi, terkunci, statusSesi, baris }: Props) {
  const router = useRouter();
  const kodeRef = useRef<HTMLInputElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [produk, setProduk] = useState<ProdukMutasi | null>(null);
  const [jenis, setJenis] = useState<JenisMutasi>("PENJUALAN");
  const [arah, setArah] = useState<ArahMutasi>("KELUAR");

  useEffect(() => {
    kodeRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  async function onCariKode(e: React.FormEvent) {
    e.preventDefault();
    const kode = kodeRef.current?.value.trim() ?? "";
    if (!kode || sibuk) return;
    setSibuk(true);
    try {
      const hasil = await resolveUntukMutasi(kode);
      if (hasil.status === "ok") {
        setProduk(hasil.produk);
        beep(true);
      } else {
        beep(false);
        setProduk(null);
        setToast({
          kind: "merah",
          teks: `Kode ${kode} belum ada di Master — mutasi tidak bisa disimpan.`,
        });
      }
    } finally {
      setSibuk(false);
    }
  }

  async function onSimpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!produk || sibuk) return;
    const form = new FormData(e.currentTarget);
    const quantity = Number(form.get("quantity"));
    const note = String(form.get("note") ?? "");
    setSibuk(true);
    try {
      const hasil = await buatMutasi({
        sessionId: sesiId,
        productId: produk.id,
        type: jenis,
        direction: arah,
        quantity,
        note,
      });
      if (hasil.status === "ok") {
        beep(true);
        setToast({
          kind: "sukses",
          teks: `✓ Mutasi tersimpan: ${hasil.nama} — ${LABEL_JENIS[jenis]} ${arah === "MASUK" ? "+" : "−"}${quantity}.`,
        });
        setProduk(null);
        e.currentTarget.reset();
        setJenis("PENJUALAN");
        setArah("KELUAR");
        router.refresh();
        setTimeout(() => kodeRef.current?.focus(), 0);
      } else {
        beep(false);
        setToast({ kind: "merah", teks: hasil.pesan });
      }
    } finally {
      setSibuk(false);
    }
  }

  async function onHapus(id: string) {
    if (!window.confirm("Hapus mutasi ini? Data dihapus permanen.")) return;
    const hasil = await hapusMutasi(id);
    if (!hasil.ok) {
      setToast({ kind: "merah", teks: hasil.pesan ?? "Gagal menghapus." });
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <PageTitle title="Mutasi Stok" subtitle={labelSesi} />

      {terkunci ? (
        <Card className="mb-4 border-red-300 bg-badge-lebih p-4 text-sm font-medium text-red-900">
          Sesi berstatus {statusSesi} — tidak bisa menambah mutasi.
        </Card>
      ) : (
        <Card className="mb-4 p-4">
          <form onSubmit={onCariKode} className="mb-3">
            <label htmlFor="kode-mutasi" className="mb-1 block text-sm font-medium text-gray-700">
              Kode / SKU produk
            </label>
            <div className="flex gap-2">
              <input
                ref={kodeRef}
                id="kode-mutasi"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={sibuk}
                placeholder="Kode / SKU…"
                className="touch-target w-full rounded-lg border border-line bg-white px-3 py-2.5 text-lg"
              />
              <PrimaryButton type="submit" disabled={sibuk} className="shrink-0">
                {sibuk ? "…" : "Cari"}
              </PrimaryButton>
            </div>
          </form>

          {produk ? (
            <form onSubmit={onSimpan} className="space-y-3 border-t border-line pt-3">
              <div className="rounded-lg bg-badge-sesuai px-3 py-2">
                <p className="font-bold text-green-900">{produk.nama}</p>
                <p className="text-sm text-green-900">
                  {produk.varian ? `${produk.varian} · ` : ""}
                  <span className="font-mono">{produk.sku}</span>
                  {produk.viaAlias ? " — alias dari SKU induk" : ""}
                </p>
              </div>

              <Field label="Jenis transaksi">
                <select
                  value={jenis}
                  onChange={(e) => setJenis(e.target.value as JenisMutasi)}
                  className="touch-target w-full rounded-lg border border-line bg-white px-3"
                >
                  {JENIS_MUTASI.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Arah">
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Arah mutasi">
                  {(["MASUK", "KELUAR"] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={arah === a}
                      onClick={() => setArah(a)}
                      className={`touch-target rounded-lg border px-3 font-semibold ${
                        arah === a
                          ? a === "MASUK"
                            ? "border-green-600 bg-badge-sesuai text-green-900"
                            : "border-red-600 bg-badge-lebih text-red-900"
                          : "border-line bg-white text-gray-600"
                      }`}
                    >
                      {a === "MASUK" ? "＋ Masuk" : "－ Keluar"}
                    </button>
                  ))}
                </div>
              </Field>

              <div className="grid grid-cols-2 gap-2">
                <Field label="Jumlah">
                  <TextInput
                    name="quantity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    required
                    placeholder="0"
                    className="touch-target text-center text-xl font-bold"
                  />
                </Field>
                <Field label="Keterangan / nota (opsional)">
                  <TextInput name="note" placeholder="No. nota…" className="touch-target" />
                </Field>
              </div>

              <PrimaryButton type="submit" disabled={sibuk} className="w-full text-lg">
                {sibuk ? "Menyimpan…" : "Simpan Mutasi"}
              </PrimaryButton>
            </form>
          ) : null}
        </Card>
      )}

      <h2 className="mb-2 font-bold text-navy">Mutasi sesi ini (terbaru dulu)</h2>
      {baris.length === 0 ? (
        <Card className="p-6 text-center text-gray-500">Belum ada mutasi.</Card>
      ) : (
        <ul className="space-y-2">
          {baris.map((b) => (
            <li key={b.id}>
              <Card className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {b.produk.nama}
                    <span
                      className={`ml-2 font-bold ${b.arah === "MASUK" ? "text-green-700" : "text-red-700"}`}
                    >
                      {b.arah === "MASUK" ? "+" : "−"}
                      {b.quantity}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500">
                    {LABEL_JENIS[b.jenis] ?? b.jenis} ·{" "}
                    <span className="font-mono">{b.produk.sku}</span>
                    {b.note ? ` · ${b.note}` : ""} · {b.operator}
                  </p>
                </div>
                {!terkunci ? (
                  <button
                    type="button"
                    onClick={() => onHapus(b.id)}
                    className="touch-target shrink-0 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-red-700"
                  >
                    Hapus
                  </button>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ToastBar toast={toast} onTutup={() => setToast(null)} />
    </div>
  );
}
