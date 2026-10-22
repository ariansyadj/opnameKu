"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions";

const MENU = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/master", label: "Master Produk" },
  { href: "/admin/sinkron", label: "Sinkron" },
  { href: "/admin/impor", label: "Impor Snapshot" },
  { href: "/admin/sesi", label: "Sesi Opname" },
  { href: "/admin/rekap", label: "Rekap" },
  { href: "/admin/pengguna", label: "Pengguna" },
];

function IsiMenu({ saatIni, tutup }: { saatIni: string; tutup: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 p-3">
      {MENU.map((m) => {
        const aktif = saatIni === m.href;
        return (
          <Link
            key={m.href}
            href={m.href}
            onClick={tutup}
            className={`touch-target rounded-lg px-3 py-2.5 text-sm font-medium ${
              aktif ? "bg-white/20 text-white" : "text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            {m.label}
          </Link>
        );
      })}
      <div className="mt-auto pt-4">
        <form action={logout}>
          <button
            type="submit"
            className="touch-target w-full rounded-lg border border-white/40 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
          >
            Keluar
          </button>
        </form>
      </div>
    </nav>
  );
}

export default function Nav() {
  const [buka, setBuka] = useState(false);
  const pathname = usePathname();
  const tutup = () => setBuka(false);

  return (
    <>
      {/* Bar atas khusus HP */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-navy px-4 py-3 text-white md:hidden">
        <span className="font-bold">OpnameKu · Admin</span>
        <button
          type="button"
          onClick={() => setBuka(true)}
          className="touch-target rounded-lg border border-white/40 px-4 py-2 text-sm font-semibold"
          aria-label="Buka menu"
        >
          Menu
        </button>
      </header>

      {/* Sidebar desktop */}
      <aside className="hidden w-56 shrink-0 flex-col bg-navy text-white md:flex md:min-h-screen">
        <div className="px-4 pb-2 pt-5">
          <span className="text-lg font-bold">OpnameKu · Admin</span>
        </div>
        <IsiMenu saatIni={pathname} tutup={tutup} />
      </aside>

      {/* Menu geser khusus HP */}
      {buka ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-label="Menu admin">
          <div className="absolute inset-0 bg-black/40" onClick={tutup} />
          <aside className="absolute left-0 top-0 flex h-full w-64 flex-col bg-navy text-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="font-bold">Menu Admin</span>
              <button
                type="button"
                onClick={tutup}
                className="touch-target rounded-lg border border-white/40 px-3 py-1.5 text-sm"
                aria-label="Tutup menu"
              >
                Tutup
              </button>
            </div>
            <IsiMenu saatIni={pathname} tutup={tutup} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
