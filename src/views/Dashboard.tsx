import { useEffect, useState } from "react";
import { audit, MODE, store, uid, type CurrentUser } from "../lib/store";
import { buildResolver, type OpnameSession } from "../lib/opname";

export default function Dashboard({
  user,
  openSession,
}: {
  user: CurrentUser;
  openSession: (s: OpnameSession) => void;
}) {
  const [sessions, setSessions] = useState<OpnameSession[]>([]);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [name, setName] = useState("");
  const [branch, setBranch] = useState("KWSN");
  const [area, setArea] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<"blind" | "terbuka">("blind");
  const [snapshotId, setSnapshotId] = useState("");
  const canCreate = user.role !== "viewer";

  async function load() {
    setSessions(await store.list("sessions"));
    setSnapshots(await store.list("snapshots"));
  }
  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const s: OpnameSession = {
      id: uid("ses"),
      name: name.trim(),
      branch,
      area: area.trim(),
      date,
      mode,
      status: "draft",
      snapshot_id: snapshotId || null,
      created_by: user.email,
      created_at: new Date().toISOString(),
    };
    await store.insert("sessions", s);
    await audit(user.email, "sesi.buat", `${s.name} (${s.branch}) mode ${s.mode}`);
    setName("");
    setMsg("Sesi dibuat. Buka sesi lalu mulai scan.");
    load();
  }

  // Muat arsip September 2026 dari file konsep Excel (seed di public/seed).
  async function loadSeed() {
    setMsg("Memuat data arsip September 2026…");
    const products = await (await fetch("seed/products.json")).json();
    const barcodes = await (await fetch("seed/barcodes.json")).json();
    const stockFile = await (await fetch("seed/stock-kwsn-2026-09.json")).json();
    const rawScans = await (await fetch("seed/scans-2026-09.json")).json();

    const existing = await store.list<any>("products");
    if (existing.length === 0) {
      for (const p of products)
        await store.insert("products", { id: uid("prod"), sku: p.sku, name: p.name ?? "", variation: p.variation ?? "", category: "" });
      for (const b of barcodes) await store.insert("barcodes", { id: uid("bc"), barcode: b.barcode, sku: b.sku, kind: b.kind });
    }
    const snap = await store.insert<any>("snapshots", {
      id: uid("snap"),
      branch: "KWSN",
      source_name: "STOCK_OPNAME_September_2026_KWSN_Konsep.xlsx (Master)",
      imported_by: user.email,
      imported_at: new Date().toISOString(),
    });
    for (const p of products)
      await store.insert("stock_items", { id: uid("stk"), snapshot_id: snap.id, sku: p.sku, qty: p.system_stock_hint || 0, price: null });

    const session: OpnameSession = {
      id: uid("ses"),
      name: "Opname September 2026 — KWSN (arsip Excel)",
      branch: "KWSN",
      area: "",
      date: "2026-09-25",
      mode: "terbuka",
      status: "review",
      snapshot_id: snap.id,
      created_by: user.email,
      created_at: new Date().toISOString(),
    };
    await store.insert("sessions", session);
    const resolver = buildResolver(products, barcodes);
    for (const s of rawScans)
      await store.insert("scans", {
        id: uid("scan"),
        session_id: session.id,
        raw_barcode: s.raw,
        sku: resolver.resolve(s.raw),
        scanned_by: "arsip-excel",
        scanned_at: "2026-09-25T01:00:00.000Z",
        input_method: "scanner",
        note: s.note_excel ?? undefined,
      });
    await audit(user.email, "seed.muat_arsip", `September 2026: ${products.length} produk, ${rawScans.length} scan, snapshot ${stockFile.items.length} baris Data Sistem`);
    setMsg("Arsip September 2026 termuat. Buka sesinya untuk melihat Rekap — bandingkan dengan angka Excel lama (sistem 1.806 / scan 1.779 / selisih −27) dan lihat bedanya.");
    load();
  }

  return (
    <div>
      <h2>Sesi Opname</h2>
      {msg && <p className="notice">{msg}</p>}
      <div className="grid-2">
        <div className="card">
          <h3>Buat sesi baru</h3>
          <form onSubmit={create} className="form-col">
            <label>Nama sesi<input value={name} onChange={(e) => setName(e.target.value)} required disabled={!canCreate} placeholder="cth: Opname Oktober 2026 — KWSN" /></label>
            <div className="row">
              <label>Cabang
                <select value={branch} onChange={(e) => setBranch(e.target.value)} disabled={!canCreate}>
                  {["KWSN", "MDC", "LLF", "SDNKG"].map((b) => <option key={b}>{b}</option>)}
                </select>
              </label>
              <label>Tanggal<input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!canCreate} /></label>
              <label>Area / Rak (opsional)<input value={area} onChange={(e) => setArea(e.target.value)} disabled={!canCreate} placeholder="cth: SPR-A1" /></label>
            </div>
            <label>Snapshot stok sistem
              <select value={snapshotId} onChange={(e) => setSnapshotId(e.target.value)} disabled={!canCreate}>
                <option value="">— pilih snapshot (impor dulu di Master) —</option>
                {snapshots.map((s) => <option key={s.id} value={s.id}>{s.branch} · {s.source_name} · {new Date(s.imported_at).toLocaleString("id-ID")}</option>)}
              </select>
            </label>
            <label>Mode hitung
              <select value={mode} onChange={(e) => setMode(e.target.value as any)} disabled={!canCreate}>
                <option value="blind">Blind — operator TIDAK melihat stok sistem (hitung murni, anti bias)</option>
                <option value="terbuka">Terbuka — stok sistem terlihat saat scan</option>
              </select>
            </label>
            <button className="primary" disabled={!canCreate}>Buat sesi</button>
            {!canCreate && <p className="muted">Peran viewer hanya bisa melihat.</p>}
          </form>
        </div>
        <div className="card">
          <h3>Data contoh / arsip</h3>
          <p className="muted">
            Muat arsip opname September 2026 dari file konsep Excel (1.244 produk, 120 barcode alias, 2.084 scan)
            sebagai sesi contoh. Ini cara tercepat membuktikan beda hitungan aplikasi vs Excel.
          </p>
          <button onClick={loadSeed} disabled={!canCreate}>Muat arsip September 2026</button>
          {MODE === "demo" && <p className="muted">Mode demo: data tersimpan di browser ini saja.</p>}
        </div>
      </div>

      <div className="card">
        <h3>Daftar sesi ({sessions.length})</h3>
        {sessions.length === 0 && <p className="muted">Belum ada sesi.</p>}
        <div className="table-scroll">
          <table>
            <thead><tr><th>Nama</th><th>Cabang</th><th>Area</th><th>Tanggal</th><th>Mode</th><th>Status</th><th>Dibuat oleh</th><th></th></tr></thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td><td>{s.branch}</td><td>{s.area || "—"}</td><td>{s.date}</td>
                  <td>{s.mode}</td><td><span className={`badge status-${s.status}`}>{s.status}</span></td>
                  <td className="muted">{s.created_by}</td>
                  <td><button onClick={() => openSession(s)}>Buka</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
