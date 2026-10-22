import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { logout } from "@/app/actions";
import { BottomNav } from "./bottom-nav";


// Area kerja operator: mobile-first dengan bottom-nav.
export default async function KerjaLayout({ children }: { children: React.ReactNode }) {
  await requireRole("OPERATOR", "ADMIN");

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-navy text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-lg font-bold">
              O
            </span>
            <span className="font-semibold">OpnameKu · Operator</span>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="touch-target rounded-lg bg-white/15 px-3 text-sm font-semibold hover:bg-white/25"
            >
              Keluar
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pb-28 pt-4">{children}</main>

      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
