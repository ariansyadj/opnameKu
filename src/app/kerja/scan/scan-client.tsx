"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { scanCode, voidScan, type InfoProduk } from "./actions";
import { Card, PageTitle, PrimaryButton } from "@/components/ui";
import { ToastBar, type Toast } from "../toast";
import { beep } from "../beep";
import { formatJam } from "../shared";

export interface BarisScan {
  id: string;
  kode: string;
  produk: { nama: string; varian: string; viaAlias: boolean } | null;
  jumlahBerjalan: number; // jumlah berjalan produk ini (belum void)
  jam: string; // ISO
  operator: string;
  dibatalkan: boolean;
}

export interface AntreanTakDikenal {
  kode: string;
  jumlah: number;
  jamTerakhir: string;
}

interface Props {
  sesiId: string;
  labelSesi: string;
  terkunci: boolean;
  statusSesi: string;
  baris: BarisScan[];
  antrean: AntreanTakDikenal[];
}

export function ScanClient({ sesiId, labelSesi, terkunci, statusSesi, baris, antrean }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const fokus = () => inputRef.current?.focus();

  useEffect(() => {
    fokus();
    // Jaga fokus bila pengguna kembali ke tab/aplikasi.
    const onVis = () => {
      if (document.visibilityState === "visible") fokus();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Toast hilang sendiri setelah beberapa detik.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const el = inputRef.current;
    const kode = el?.value.trim() ?? "";
    if (!kode || sibuk) {
      fokus();
      return;
    }
    setSibuk(true);
    let hasil;
    try {
      hasil = await scanCode(sesiId, kode);
    } finally {
      setSibuk(false);
      if (el) el.value = "";
      fokus();
    }

    if (hasil.status === "ok") {
      beep(true);
      setToast({
        kind: "sukses",
        teks: `✓ ${hasil.produk.nama}${hasil.produk.varian ? ` (${hasil.produk.varian})` : ""} — jumlah ${hasil.produk.jumlah}`,
      });
      router.refresh();
    } else if (hasil.status === "dobel") {
      beep(false);
      setToast({
        kind: "kuning",
        teks: `Scan dobel diabaikan: ${hasil.kode} sudah di-scan barusan (jumlah ${hasil.produk.jumlah}).`,
      });
    } else if (hasil.status === "takDikenal") {
      beep(false);
      setToast({
        kind: "merah",
        teks: `Kode tak dikenal: ${hasil.kode} — masuk antrean identifikasi.`,
      });
      router.refresh();
    } else {
      beep(false);
      setToast({ kind: "merah", teks: hasil.pesan });
    }
  }

  async function onBatal(id: string) {
    if (!window.confirm("Batalkan scan ini?")) return;
    const hasil = await voidScan(id);
    if (!hasil.ok) {
      setToast({ kind: "merah", teks: hasil.pesan ?? "Gagal membatalkan." });
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <PageTitle title="Scan — Mode 1" subtitle={labelSesi} />

      {terkunci ? (
        <Card className="mb-4 border-red-300 bg-badge-lebih p-4 text-sm font-medium text-red-900">
          Sesi berstatus {statusSesi} — tidak bisa menambah scan.
        </Card>
      ) : (
        <form onSubmit={onSubmit} className="mb-4">
          <label htmlFor="kode-scan" className="mb-1 block text-sm font-medium text-gray-700">
            Scan / ketik kode lalu Enter
          </label>
          <input
            ref={inputRef}
            id="kode-scan"
            name="kode"
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={sibuk}
            placeholder="Tahan di sini, scan barcode…"
            className="touch-target w-full rounded-xl border-2 border-navy bg-white px-4 py-4 text-center text-2xl font-bold tracking-wide"
          />
          <PrimaryButton type="submit" disabled={sibuk} className="mt-2 w-full text-lg">
            {sibuk ? "Menyimpan…" : "Simpan (Enter)"}
          </PrimaryButton>
        </form>
      )}

      {antrean.length > 0 ? (
        <Card className="mb-4 border-red-300 p-4">
          <h2 className="mb-2 font-bold text-red-900">
            ⚠ Kode tak dikenal — antrean identifikasi ({antrean.length})
          </h2>
          <ul className="space-y-1 text-sm">
            {antrean.map((a) => (
              <li
                key={a.kode}
                className="flex items-center justify-between rounded-lg bg-badge-lebih px-3 py-2"
              >
                <span className="font-mono font-semibold">{a.kode}</span>
                <span className="text-red-900">
                  {a.jumlah}× · {formatJam(a.jamTerakhir)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <h2 className="mb-2 font-bold text-navy">20 scan terakhir</h2>
      {baris.length === 0 ? (
        <Card className="p-6 text-center text-gray-500">
          Belum ada scan di sesi ini. Mulai scan dari kolom di atas.
        </Card>
      ) : (
        <ul className="space-y-2">
          {baris.map((b) => (
            <li key={b.id}>
              <Card
                className={`flex items-center justify-between gap-2 p-3 ${b.dibatalkan ? "opacity-50" : ""}`}
              >
                <div className="min-w-0">
                  {b.produk ? (
                    <>
                      <p className="truncate font-semibold">
                        {b.produk.nama}
                        {b.produk.varian ? (
                          <span className="text-gray-500"> · {b.produk.varian}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-gray-500">
                        <span className="font-mono">{b.kode}</span>
                        {b.produk.viaAlias ? " (alias)" : ""} · jumlah {b.jumlahBerjalan} ·{" "}
                        {formatJam(b.jam)} · {b.operator}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-mono font-semibold text-red-800">{b.kode}</p>
                      <p className="text-xs text-red-700">
                        tak dikenal · {formatJam(b.jam)} · {b.operator}
                      </p>
                    </>
                  )}
                </div>
                {!b.dibatalkan && !terkunci ? (
                  <button
                    type="button"
                    onClick={() => onBatal(b.id)}
                    className="touch-target shrink-0 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-red-700"
                  >
                    Batal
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

// Re-ekspor tipe agar page.tsx bisa memakainya tanpa mengimpor actions.
export type { InfoProduk };
