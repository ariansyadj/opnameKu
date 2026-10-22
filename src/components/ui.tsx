import type { ReactNode } from "react";

// ─── Primitif UI kecil bersama ─────────────────────────────────

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-line bg-white shadow-sm ${className}`}>{children}</div>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h1 className="text-xl font-bold text-navy">{title}</h1>
      {subtitle ? <p className="text-sm text-gray-500">{subtitle}</p> : null}
    </div>
  );
}

export function PrimaryButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`touch-target inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 font-semibold text-white hover:bg-navy-dark disabled:opacity-50 ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border border-line bg-white px-3 py-2.5 ${props.className ?? ""}`}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  );
}

// ─── Lencana status — warna sama persis dengan Excel supaya tim tak perlu belajar ulang ───
const badgeColors: Record<string, string> = {
  SESUAI: "bg-badge-sesuai text-green-900",
  KURANG: "bg-badge-kurang text-yellow-900",
  LEBIH: "bg-badge-lebih text-red-900",
  BARU: "bg-badge-lebih text-red-900",
  "SUDAH ADA": "bg-badge-sesuai text-green-900",
  ALIAS: "bg-blue-100 text-blue-900",
  BERJALAN: "bg-blue-100 text-blue-900",
  REVIEW: "bg-badge-kurang text-yellow-900",
  TERKUNCI: "bg-gray-200 text-gray-700",
};

export function StatusBadge({ status, children }: { status: string; children?: ReactNode }) {
  const color = badgeColors[status] ?? "bg-gray-100 text-gray-800";
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}`}>
      {children ?? status}
    </span>
  );
}
