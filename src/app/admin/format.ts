// ─── Format tanggal/waktu tampilan area admin (zona WITA) ───

const fmtWaktu = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const fmtTanggal = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatWaktu(d: Date | string): string {
  return fmtWaktu.format(new Date(d));
}

export function formatTanggal(d: Date | string): string {
  return fmtTanggal.format(new Date(d));
}

// Tanggal kalender YYYY-MM-DD (untuk nama file ekspor).
export function formatTanggalIso(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
}
