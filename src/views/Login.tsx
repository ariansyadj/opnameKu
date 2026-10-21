import { useState } from "react";
import { DEMO_USERS, MODE, type CurrentUser } from "../lib/store";
import { supabase } from "../lib/supabase";

export default function Login({ onLogin }: { onLogin: (u: CurrentUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (MODE === "supabase") {
      const { data, error } = await supabase!.auth.signInWithPassword({ email, password });
      if (error) return setError("Login gagal: " + error.message);
      // Peran dibaca dari tabel profiles; bila belum ada, default operator.
      const { data: prof } = await supabase!.from("profiles").select("*").eq("email", email).maybeSingle();
      onLogin({
        email,
        name: prof?.name ?? data.user.email ?? email,
        role: (prof?.role as CurrentUser["role"]) ?? "operator",
      });
      return;
    }
    const found = DEMO_USERS.find((u) => u.email === email.trim().toLowerCase() && u.password === password);
    if (!found) return setError("Email atau password salah (mode demo: pakai akun di bawah).");
    onLogin({ email: found.email, name: found.name, role: found.role });
  }

  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <h1>📦 OpnameKu</h1>
        <p className="muted">Stock opname iNOX — scan, rekap, dan audit dalam satu alur.</p>
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoFocus />
        </label>
        <label>
          Password
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" type="submit">
          Masuk
        </button>
        {MODE === "demo" && (
          <div className="demo-box">
            <strong>Mode demo — akun contoh:</strong>
            {DEMO_USERS.map((u) => (
              <div key={u.email}>
                {u.email} / {u.password} <span className="badge">{u.role}</span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
