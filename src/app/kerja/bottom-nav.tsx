"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// Bottom-nav mobile-first: 5 tab, target sentuh ≥44px.
// Sesi aktif dibaca dari search param `sesi`; bila tak ada, tab mengarah ke /kerja.
const TABS = [
  { key: "sesi", label: "Sesi", href: "/kerja" },
  { key: "scan", label: "Scan", href: "/kerja/scan" },
  { key: "jumlah", label: "Jumlah", href: "/kerja/jumlah" },
  { key: "mutasi", label: "Mutasi", href: "/kerja/mutasi" },
  { key: "rekap", label: "Rekap", href: "/kerja/rekap" },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sesi = searchParams.get("sesi");

  function tabHref(tab: (typeof TABS)[number]) {
    if (tab.key === "sesi") return "/kerja";
    return sesi ? `${tab.href}?sesi=${encodeURIComponent(sesi)}` : "/kerja";
  }

  function isActive(tab: (typeof TABS)[number]) {
    if (tab.key === "sesi") return pathname === "/kerja";
    return pathname === tab.href;
  }

  return (
    <nav
      aria-label="Navigasi operator"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5">
        {TABS.map((tab) => {
          const active = isActive(tab);
          return (
            <Link
              key={tab.key}
              href={tabHref(tab)}
              aria-current={active ? "page" : undefined}
              className={`touch-target flex items-center justify-center border-t-4 px-1 text-sm font-semibold ${
                active
                  ? "border-navy bg-badge-sesuai text-navy"
                  : "border-transparent text-gray-500 hover:text-navy"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
