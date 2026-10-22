"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { resolveUntukJumlah, simpanJumlah, voidQty, type ProdukJumlah } from "./actions";
import { Card, PageTitle, PrimaryButton } from "@/components/ui";
import { ToastBar, type Toast } from "../toast";
import { beep } from "../beep";
import { formatJam } from "../shared";

export interface BarisJumlah {
  id: string;
  produk: { nama: string; varian: string; sku: string };
  quantity: number;
  jam: string;
  operator: string;
  dibatalkan: boolean;
}

interface Props {
  sesiId: string;
  labelSesi: string;
  terkunci: boolean;
  statusSesi: string;
  baris: BarisJumlah[];
}

export function JumlahClient({ sesiId, labelSesi, terkunci, statusSesi, baris }: Props) {
  const router = useRouter();
  const kodeRef = useRef<HTMLInputElement>(null);
  const jumlahRef = useRef<HTMLInputElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [produk, setProduk] = useState<(ProdukJumlah & { totalBerjalan: number }) | null>(null);

  useEffect(() => {
    kodeRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  function ulangKeKode() {
    setProduk(null);
    if (kodeRef.current) kodeRef.current.value = "";
    setTimeout(() => kodeRef.current?.focus(), 0);
  }

  async function onCariKode(e: React.FormEvent) {
    e.preventDefault();
    const kode = kodeRef.current?.value.trim() ?? "";
    if (!kode || sibuk) return;
    setSibuk(true);
    try {
      const hasil = await resolveUntukJumlah(sesiId, kode);
      if (hasil.status === "ok") {
        setProduk({ ...hasil.produk, totalBerjalan: hasil.totalBerjalan });
        beep(true);
        setTimeout(() => jumlahRef.current?.focus(), 0);
      } else if (hasil.status === "takDikenal") {
        beep(false);
        setToast({
          kind: "merah",
          teks: `Kode ${kode} belum ada di Master — tidak bisa diinput. Minta admin menambahkan dulu.`,
        });
      } else {
        beep(false);
        setToast({ kind: "merah", teks: hasil.pesan });
      }
    } finally {
      setSibuk(false);
    }
  }

  async function onSimpan(e: React.FormEvent) {
    e.preventDefault();
    if (!produk || sibuk) return;
    const qty = Number(jumlahRef.current?.value);
    setSibuk(true);
    try {
      const hasil = await simpanJumlah(sesiId, produk.id, qty);
      if (hasil.status === "ok") {
        beep(true);
        if (hasil.sudahAda) {
          setToast({
            kind: "kuning",
            teks: `Sudah ada ${hasil.totalBerjalan - qty} — ditambah ${qty}, total berjalan ${hasil.totalBerjalan}.`,
          });
        } else {
          setToast({
            kind: "sukses",
            teks: `✓ ${hasil.nama} — tersimpan ${qty}.`,
          });
        }
        router.refresh();
        ulangKeKode();
      } else {
        beep(false);
        setToast({ kind: "merah", teks: hasil.pesan });
      }
    } finally {
      setSibuk(false);
    }
  }

  async function onBatal(id: string) {
    if (!window.confirm("Batalkan input jumlah ini?")) return;
    const hasil = await voidQty(id);
    if (!hasil.ok) {
      setToast({ kind: "merah", teks: hasil.pesan ?? "Gagal membatalkan." });
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <PageTitle title="Input Jumlah — Mode 2" subtitle={labelSesi} />

      {terkunci ? (
        <Card className="mb-4 border-red-300 bg-badge-lebih p-4 text-sm font-medium text-red-900">
          Sesi berstatus {statusSesi} — tidak bisa menambah input.
        </Card>
      ) : produk ? (
        <Card className="mb-4 p-4">
          <div className="mb-1 flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-navy">{produk.nama}</p>
              <p className="text-sm text-gray-600">
                {produk.varian ? `${produk.varian} · ` : ""}
                <span className="font-mono">{produk.sku}</span>
                {produk.viaAlias ? " — alias dari SKU induk" : ""}
              </p>
              {produk.totalBerjalan > 0 ? (
                <p className="mt-1 rounded-lg bg-badge-kurang px-2 py-1 text-sm font-medium text-yellow-900">
                  Sudah ada {produk.totalBerjalan} di sesi ini — input baru akan ditambah.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={ulangKeKode}
              className="touch-target shrink-0 rounded-lg border border-line px-3 text-sm font-semibold text-gray-600"
            >
              Ganti
            </button>
          </div>
          <form onSubmit={onSimpan} className="mt-3">
            <label htmlFor="jumlah" className="mb-1 block text-sm font-medium text-gray-700">
              Jumlah fisik
            </label>
            <div className="flex gap-2">
              <input
                ref={jumlahRef}
                id="jumlah"
                name="jumlah"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                placeholder="0"
                className="touch-target w-full rounded-lg border border-line bg-white px-3 py-2.5 text-center text-2xl font-bold"
              />
              <PrimaryButton type="submit" disabled={sibuk} className="shrink-0 px-6 text-lg">
                {sibuk ? "…" : "Simpan"}
              </PrimaryButton>
            </div>
          </form>
        </Card>
      ) : (
        <form onSubmit={onCariKode} className="mb-4">
          <label htmlFor="kode-jumlah" className="mb-1 block text-sm font-medium text-gray-700">
            Scan / ketik kode produk, lalu cari
          </label>
          <div className="flex gap-2">
            <input
              ref={kodeRef}
              id="kode-jumlah"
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
      )}

      <h2 className="mb-2 font-bold text-navy">Input jumlah sesi ini</h2>
      {baris.length === 0 ? (
        <Card className="p-6 text-center text-gray-500">Belum ada input jumlah.</Card>
      ) : (
        <ul className="space-y-2">
          {baris.map((b) => (
            <li key={b.id}>
              <Card
                className={`flex items-center justify-between gap-2 p-3 ${b.dibatalkan ? "opacity-50" : ""}`}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {b.produk.nama}
                    {b.produk.varian ? (
                      <span className="text-gray-500"> · {b.produk.varian}</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-gray-500">
                    <span className="font-mono">{b.produk.sku}</span> · {formatJam(b.jam)} ·{" "}
                    {b.operator}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-lg bg-badge-sesuai px-3 py-1 text-lg font-bold text-green-900">
                    {b.quantity}
                  </span>
                  {!b.dibatalkan && !terkunci ? (
                    <button
                      type="button"
                      onClick={() => onBatal(b.id)}
                      className="touch-target rounded-lg border border-line bg-white px-3 text-sm font-semibold text-red-700"
                    >
                      Batal
                    </button>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ToastBar toast={toast} onTutup={() => setToast(null)} />
    </div>
  );
}
