import { useEffect, useState } from "react";
import { audit, MODE, store, uid, type CurrentUser } from "../lib/store";

// Manajemen akun.
// - Mode demo: akun tersimpan lokal (untuk uji peran). JANGAN pakai password asli di mode ini.
// - Mode Supabase: akun login dibuat di Supabase Auth (Dashboard Supabase → Authentication),
//   halaman ini mengelola profil + perannya di tabel profiles.
export default function Users({ user }: { user: CurrentUser }) {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("operator");
  const [msg, setMsg] = useState("");

  async function load() {
    setProfiles(await store.list("profiles"));
  }
  useEffect(() => { load(); }, []);

  if (user.role !== "admin") return <p>Hanya admin yang bisa mengelola akun.</p>;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    await store.insert("profiles", { id: uid("prof"), email: email.trim().toLowerCase(), name: name.trim(), role });
    await audit(user.email, "akun.tambah_profil", `${email} sebagai ${role}`);
    setEmail(""); setName("");
    setMsg(MODE === "supabase"
      ? "Profil tersimpan. Buat juga user login-nya di Dashboard Supabase → Authentication dengan email yang sama."
      : "Profil tersimpan (mode demo: login demo tetap memakai akun contoh di halaman masuk).");
    load();
  }

  return (
    <div className="card">
      <h2>Akun & Peran</h2>
      <p className="muted">
        <strong>Admin</strong>: kelola master, impor, buat & kunci sesi, petakan barcode asing, kelola akun.{" "}
        <strong>Operator</strong>: scan dan input (pada sesi blind, stok sistem disembunyikan dari operator).{" "}
        <strong>Viewer</strong>: hanya melihat rekap & ekspor.
      </p>
      {msg && <p className="notice">{msg}</p>}
      <form onSubmit={add} className="row wrap">
        <input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input placeholder="Nama" value={name} onChange={(e) => setName(e.target.value)} required />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="admin">admin</option>
          <option value="operator">operator</option>
          <option value="viewer">viewer</option>
        </select>
        <button className="primary">+ Akun</button>
      </form>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Email</th><th>Nama</th><th>Peran</th></tr></thead>
          <tbody>
            {profiles.map((p) => (
              <tr key={p.id}><td>{p.email}</td><td>{p.name}</td><td><span className="badge">{p.role}</span></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {profiles.length === 0 && <p className="muted">Belum ada profil tambahan.</p>}
    </div>
  );
}
