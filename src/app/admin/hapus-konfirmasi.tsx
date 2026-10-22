"use client";

import { useState } from "react";

// Tombol hapus dengan dialog konfirmasi bawaan browser.
export function TombolHapus({
  aksi,
  label = "Hapus",
  pesan,
  className = "",
}: {
  aksi: () => Promise<unknown>;
  label?: string;
  pesan: string;
  className?: string;
}) {
  const [sibuk, setSibuk] = useState(false);
  return (
    <button
      type="button"
      disabled={sibuk}
      onClick={async () => {
        if (!window.confirm(pesan)) return;
        setSibuk(true);
        try {
          await aksi();
        } finally {
          setSibuk(false);
        }
      }}
      className={`touch-target rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 ${className}`}
    >
      {sibuk ? "Menghapus…" : label}
    </button>
  );
}
