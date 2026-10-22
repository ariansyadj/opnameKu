"use client";

export type ToastKind = "sukses" | "kuning" | "merah";
export interface Toast {
  kind: ToastKind;
  teks: string;
}

const styles: Record<ToastKind, string> = {
  sukses: "bg-badge-sesuai text-green-900 border-green-300",
  kuning: "bg-badge-kurang text-yellow-900 border-yellow-300",
  merah: "bg-badge-lebih text-red-900 border-red-300",
};

// Pesan singkat mengambang di atas bottom-nav. Tutup otomatis oleh pemanggil.
export function ToastBar({ toast, onTutup }: { toast: Toast | null; onTutup: () => void }) {
  if (!toast) return null;
  return (
    <div className="fixed inset-x-0 bottom-20 z-30 mx-auto max-w-2xl px-4">
      <div
        role="status"
        className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium shadow-lg ${styles[toast.kind]}`}
      >
        <span>{toast.teks}</span>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup pesan"
          className="touch-target shrink-0 rounded px-1 font-bold"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
