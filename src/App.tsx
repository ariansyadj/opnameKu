import { useState } from "react";
import type { CurrentUser } from "./lib/store";
import { MODE } from "./lib/store";
import type { OpnameSession } from "./lib/opname";
import Login from "./views/Login";
import Dashboard from "./views/Dashboard";
import Master from "./views/Master";
import SessionView from "./views/SessionView";
import Users from "./views/Users";

type Page = "sesi" | "master" | "akun";

export default function App() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [page, setPage] = useState<Page>("sesi");
  const [open, setOpen] = useState<OpnameSession | null>(null);

  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="layout">
      <header>
        <div className="brand">📦 OpnameKu <span className="badge">{MODE === "demo" ? "mode demo (lokal)" : "supabase"}</span></div>
        <nav>
          <button className={page === "sesi" ? "nav active" : "nav"} onClick={() => { setPage("sesi"); setOpen(null); }}>Sesi Opname</button>
          <button className={page === "master" ? "nav active" : "nav"} onClick={() => setPage("master")}>Master & Impor</button>
          {user.role === "admin" && (
            <button className={page === "akun" ? "nav active" : "nav"} onClick={() => setPage("akun")}>Akun</button>
          )}
        </nav>
        <div className="userbox">
          <span>{user.name} · <span className="badge">{user.role}</span></span>
          <button onClick={() => { setUser(null); setOpen(null); }}>Keluar</button>
        </div>
      </header>
      <main>
        {open ? (
          <SessionView user={user} session={open} back={() => setOpen(null)} />
        ) : page === "sesi" ? (
          <Dashboard user={user} openSession={setOpen} />
        ) : page === "master" ? (
          <Master user={user} />
        ) : (
          <Users user={user} />
        )}
      </main>
      <footer className="muted">
        OpnameKu — aplikasi opname dari workflow Excel konsep September 2026. Aplikasi ini tidak menulis apa pun ke iNOX; penyesuaian stok tetap dilakukan di iNOX dengan konfirmasi pemilik.
      </footer>
    </div>
  );
}
