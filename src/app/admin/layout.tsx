import type { ReactNode } from "react";
import { requireRole } from "@/lib/session";
import Nav from "./nav";


export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("ADMIN");
  return (
    <div className="min-h-screen bg-paper md:flex">
      <Nav />
      <main className="w-full flex-1 px-4 py-4 md:px-8 md:py-6">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
