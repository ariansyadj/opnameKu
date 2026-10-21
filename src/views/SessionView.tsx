import { useEffect, useMemo, useRef, useState } from "react";
import { audit, store, uid, type CurrentUser } from "../lib/store";
import {
  buildRekap,
  buildResolver,
  isRapidDuplicate,
  VARIANCE_REASONS,
  type BarcodeAlias,
  type OpnameSession,
  type Product,
  type ScanEvent,
  type StockItem,
} from "../lib/opname";
import { exportRekapExcel } from "../lib/exportExcel";

type Tab = "scan" | "rekap" | "asing" | "kelola";

function beep(ok: boolean) {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = ok ? 880 : 220;
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    o.start(); o.stop(ctx.currentTime + (ok ? 0.09 : 0.25));
  } catch { /* suara hanya bonus */ }
}

export default function SessionView({
  user,
  session,
  back,
}: {
  user: CurrentUser;
  session: OpnameSession;
  back: () => void;
}) {
  const [tab, setTab] = useState<Tab>("scan");
  const [products, setProducts] = useState<Product[]>([]);
  const [aliases, setAliases] = useState<BarcodeAlias[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [scans, setScans] = useState<ScanEvent[]>([]);
  const [notes, setNotes] = useState<Record<string, any>>({});
  const [sess, setSess] = useState<OpnameSession>(session);
  const [auditLog, setAuditLog] = useState<any[]>([]);

  async function load() {
    const [prods, als, allStock, allScans, allNotes, allAudit] = await Promise.all([
      store.list<any>("products"),
      store.list<any>("barcodes"),
      store.list<any>("stock_items"),
      store.list<any>("scans"),
      store.list<any>("variance_notes"),
      store.list<any>("audit_log"),
    ]);
    setProducts(prods);
    setAliases(als);
    setStockItems(session.snapshot_id ? allStock.filter((i) => i.snapshot_id === session.snapshot_id) : []);
    setScans(allScans.filter((s) => s.session_id === session.id));
    const n: Record<string, any> = {};
    for (const vn of allNotes.filter((x) => x.session_id === session.id)) n[vn.sku] = vn;
    setNotes(n);
    setAuditLog(allAudit.slice(-30).reverse());
    const fresh = (await store.list<any>("sessions")).find((s) => s.id === session.id);
    if (fresh) setSess(fresh);
  }
  useEffect(() => { load(); }, []);

  const resolver = useMemo(() => buildResolver(products, aliases), [products, aliases]);
  const rekap = useMemo(() => buildRekap(products, stockItems, scans), [products, stockItems, scans]);
  const prodBySku = useMemo(() => new Map(products.map((p) => [p.sku, p])), [products]);
  const sysBySku = useMemo(() => new Map(stockItems.map((i) => [i.sku, i.qty])), [stockItems]);
  const canScan = sess.status === "berjalan" && user.role !== "viewer";
  const hideSystem = sess.mode === "blind" && user.role === "operator";

  return (
    <div>
      <button onClick={back}>← Semua sesi</button>
      <h2>{sess.name}</h2>
      <p className="muted">
        {sess.branch}{sess.area ? ` · ${sess.area}` : ""} · {sess.date} · mode {sess.mode} ·{" "}
        <span className={`badge status-${sess.status}`}>{sess.status}</span> · dibuat oleh {sess.created_by}
        {sess.snapshot_id ? "" : " · ⚠️ sesi ini belum punya snapshot stok sistem — rekap hanya berisi hasil scan"}
      </p>
      <div className="stat-row">
        <div className="stat"><strong>{rekap.activeScans}</strong><span>scan aktif</span></div>
        <div className="stat"><strong>{rekap.totals.system}</strong><span>total sistem</span></div>
        <div className="stat"><strong>{rekap.totals.scanned}</strong><span>total fisik (terpetakan)</span></div>
        <div className="stat"><strong>{rekap.totals.diff > 0 ? "+" : ""}{rekap.totals.diff}</strong><span>selisih bersih</span></div>
        <div className="stat"><strong>{rekap.statusCounts.Sesuai} / {rekap.statusCounts.Kurang} / {rekap.statusCounts.Lebih}</strong><span>sesuai / kurang / lebih</span></div>
        <div className="stat warn"><strong>{rekap.unresolved.reduce((a, u) => a + u.count, 0)}</strong><span>belum teridentifikasi</span></div>
      </div>

      <div className="tabs">
        {(["scan", "rekap", "asing", "kelola"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "tab active" : "tab"} onClick={() => setTab(t)}>
            {t === "scan" ? "Scan" : t === "rekap" ? "Rekap" : t === "asing" ? `Tak Dikenal (${rekap.unresolved.length})` : "Kelola & Audit"}
          </button>
        ))}
      </div>

      {tab === "scan" && (
        <ScanTab
          user={user} sess={sess} canScan={canScan} hideSystem={hideSystem}
          resolver={resolver} scans={scans} prodBySku={prodBySku} sysBySku={sysBySku}
          onChanged={load}
        />
      )}
      {tab === "rekap" && (
        <RekapTab user={user} sess={sess} rekap={rekap} notes={notes} onChanged={load} />
      )}
      {tab === "asing" && (
        <AsingTab user={user} sess={sess} rekap={rekap} products={products} scans={scans} onChanged={load} />
      )}
      {tab === "kelola" && (
        <KelolaTab user={user} sess={sess} unresolvedCount={rekap.unresolved.reduce((a, u) => a + u.count, 0)} auditLog={auditLog} onChanged={load} />
      )}
    </div>
  );
}

function ScanTab({ user, sess, canScan, hideSystem, resolver, scans, prodBySku, sysBySku, onChanged }: any) {
  const [raw, setRaw] = useState("");
  const [method, setMethod] = useState<"scanner" | "kamera" | "manual">("scanner");
  const [manualReason, setManualReason] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const active = (scans as ScanEvent[]).filter((s) => !s.voided).slice().reverse();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const code = raw.trim();
    if (!code) return;
    if (method === "manual" && !manualReason.trim()) {
      setFeedback({ ok: false, text: "Input manual wajib isi alasan (barcode rusak/tidak ada, dll)." });
      return;
    }
    const prev = active[0];
    if (isRapidDuplicate(prev, code, Date.now()) && !window.confirm(`Barcode sama discan lagi dalam <1 detik (${code}). Ini bisa double-fire scanner. Tetap catat?`)) {
      setRaw("");
      return;
    }
    const sku = resolver.resolve(code);
    const ev: ScanEvent = {
      id: uid("scan"),
      session_id: sess.id,
      raw_barcode: code,
      sku,
      scanned_by: user.email,
      scanned_at: new Date().toISOString(),
      input_method: method,
      manual_reason: method === "manual" ? manualReason.trim() : undefined,
    };
    await store.insert("scans", ev);
    beep(Boolean(sku));
    if (sku) {
      const p = prodBySku.get(sku);
      const countSoFar = active.filter((s) => s.sku === sku).length + 1;
      setFeedback({
        ok: true,
        text: hideSystem
          ? `✓ ${sku} — ${p?.name ?? ""} ${p?.variation ?? ""} · terhitung ${countSoFar}`
          : `✓ ${sku} — ${p?.name ?? ""} ${p?.variation ?? ""} · fisik ${countSoFar} / sistem ${sysBySku.get(sku) ?? 0}`,
      });
    } else {
      setFeedback({ ok: false, text: `⚠️ Barcode ${code} TIDAK dikenal — tercatat di antrean "Tak Dikenal", tidak hilang. Petakan ke SKU di tab Tak Dikenal.` });
    }
    setRaw("");
    inputRef.current?.focus();
    onChanged();
  }

  async function voidScan(s: ScanEvent) {
    const reason = window.prompt(`Batalkan scan ${s.raw_barcode} (${s.sku ?? "tak dikenal"})? Scan tidak dihapus — ditandai batal demi audit. Alasan:`);
    if (!reason) return;
    await store.update("scans", s.id, { voided: true, void_reason: reason });
    await audit(user.email, "scan.batalkan", `${sess.name}: ${s.raw_barcode} — ${reason}`);
    onChanged();
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h3>Scan barcode</h3>
        {!canScan && <p className="notice">Sesi berstatus <b>{sess.status}</b> — scan hanya aktif saat status <b>berjalan</b>{user.role === "viewer" ? " dan peran viewer tidak bisa scan" : ""}. Ubah status di tab Kelola & Audit.</p>}
        <form onSubmit={submit}>
          <input
            ref={inputRef}
            className="scan-input"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="Arahkan scanner ke sini, atau ketik kode lalu Enter"
            disabled={!canScan}
            autoFocus
          />
          <div className="row">
            <select value={method} onChange={(e) => setMethod(e.target.value as any)} disabled={!canScan}>
              <option value="scanner">Scanner barcode</option>
              <option value="kamera">Kamera HP</option>
              <option value="manual">Ketik manual</option>
            </select>
            {method === "manual" && (
              <input placeholder="Alasan input manual (wajib)" value={manualReason} onChange={(e) => setManualReason(e.target.value)} />
            )}
            <button className="primary" disabled={!canScan}>Catat scan</button>
          </div>
        </form>
        {feedback && <p className={feedback.ok ? "notice ok" : "notice warn"}>{feedback.text}</p>}
        <p className="muted">
          Setiap scan tersimpan dengan waktu + nama operator otomatis — tidak ada lagi kolom Waktu Scan kosong.
          Scan yang sama &lt;1 detik diberi peringatan double-fire. Salah scan? Batalkan dari daftar — riwayatnya tetap ada.
        </p>
      </div>
      <div className="card">
        <h3>Scan terakhir</h3>
        <div className="scan-list">
          {active.slice(0, 25).map((s: ScanEvent) => (
            <div key={s.id} className="scan-item">
              <div>
                <strong>{s.sku ?? s.raw_barcode}</strong>{" "}
                <span className="muted">{s.sku ? prodBySku.get(s.sku)?.name ?? "" : "TAK DIKENAL"} · {new Date(s.scanned_at).toLocaleTimeString("id-ID")} · {s.scanned_by}{s.input_method === "manual" ? ` · manual: ${s.manual_reason}` : ""}</span>
              </div>
              {canScan && <button onClick={() => voidScan(s)}>Batalkan</button>}
            </div>
          ))}
          {active.length === 0 && <p className="muted">Belum ada scan.</p>}
        </div>
      </div>
    </div>
  );
}

function RekapTab({ user, sess, rekap, notes, onChanged }: any) {
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [q, setQ] = useState("");
  const rows = rekap.rows.filter(
    (r: any) => (!onlyDiff || r.diff !== 0) && (!q || r.sku.toLowerCase().includes(q.toLowerCase()) || r.name.toLowerCase().includes(q.toLowerCase())),
  );

  async function saveNote(sku: string, reason: string, note: string) {
    const existing = notes[sku];
    if (existing) await store.update("variance_notes", existing.id, { reason, note, by: user.email, at: new Date().toISOString() });
    else await store.insert("variance_notes", { id: uid("var"), session_id: sess.id, sku, reason, note, by: user.email, at: new Date().toISOString() });
    onChanged();
  }

  async function doExport() {
    const noteMap: Record<string, string> = {};
    for (const [sku, n] of Object.entries<any>(notes)) noteMap[sku] = [n.reason, n.note].filter(Boolean).join(" — ");
    const blob = await exportRekapExcel({ sessionName: sess.name, branch: sess.branch, date: sess.date, rekap, varianceNotes: noteMap });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Rekap-Opname-${sess.branch}-${sess.date}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
    await audit(user.email, "rekap.ekspor_excel", sess.name);
  }

  return (
    <div className="card">
      <div className="row between wrap">
        <h3>Rekap live — {rows.length} SKU</h3>
        <div className="row">
          <label className="row"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> hanya selisih</label>
          <input placeholder="Cari…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="primary" onClick={doExport}>Ekspor Excel (format baku)</button>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>SKU</th><th>Produk</th><th>Variasi</th><th>Sistem</th><th>Fisik</th><th>Selisih</th><th>Status</th><th>Sumber</th><th>Penjelasan selisih (wajib bila beda)</th></tr></thead>
          <tbody>
            {rows.slice(0, 500).map((r: any) => (
              <tr key={r.sku} className={r.status === "Sesuai" ? "" : r.status === "Kurang" ? "row-kurang" : "row-lebih"}>
                <td>{r.sku}</td><td>{r.name || <span className="muted">(tidak ada di Master)</span>}</td><td>{r.variation}</td>
                <td>{r.system}</td><td>{r.scanned}</td><td>{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
                <td><span className={`badge st-${r.status}`}>{r.status}</span></td>
                <td className="muted">{r.inMaster ? "Master" : "—"}{r.inSystem ? " + Sistem" : " (sistem: tidak ada baris)"}</td>
                <td>
                  {r.diff !== 0 ? (
                    <NoteEditor sku={r.sku} current={notes[r.sku]} onSave={saveNote} disabled={sess.status === "terkunci"} />
                  ) : <span className="muted">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 500 && <p className="muted">Menampilkan 500 pertama — persempit filter.</p>}
      <p className="muted">Baris adalah gabungan Master + Data Sistem: SKU yang hanya ada di salah satu sisi tetap tampil dengan tanda sumbernya — tidak ada lagi SKU yang hilang diam-diam seperti di Excel.</p>
    </div>
  );
}

function NoteEditor({ sku, current, onSave, disabled }: any) {
  const [reason, setReason] = useState(current?.reason ?? "");
  const [note, setNote] = useState(current?.note ?? "");
  return (
    <div className="row wrap">
      <select value={reason} onChange={(e) => setReason(e.target.value)} disabled={disabled}>
        <option value="">— pilih alasan —</option>
        {VARIANCE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <input placeholder="Catatan" value={note} onChange={(e) => setNote(e.target.value)} disabled={disabled} />
      <button disabled={disabled || !reason} onClick={() => onSave(sku, reason, note)}>Simpan</button>
      {current?.by && <span className="muted">oleh {current.by}</span>}
    </div>
  );
}

function AsingTab({ user, sess, rekap, products, scans, onChanged }: any) {
  const [targets, setTargets] = useState<Record<string, string>>({});
  async function assign(barcode: string) {
    const sku = targets[barcode];
    if (!sku) return;
    const exists = (await store.list<any>("barcodes")).some((b) => b.barcode.toUpperCase() === barcode.toUpperCase());
    if (!exists) await store.insert("barcodes", { id: uid("bc"), barcode, sku, kind: "manual" });
    for (const s of scans.filter((x: ScanEvent) => !x.voided && !x.sku && x.raw_barcode === barcode))
      await store.update("scans", s.id, { sku });
    await audit(user.email, "asing.petakan", `${barcode} -> ${sku} (sesi ${sess.name})`);
    onChanged();
  }
  async function markForeign(barcode: string) {
    if (!window.confirm(`Tandai semua scan ${barcode} sebagai BUKAN produk (dibatalkan dengan alasan)?`)) return;
    for (const s of scans.filter((x: ScanEvent) => !x.voided && !x.sku && x.raw_barcode === barcode))
      await store.update("scans", s.id, { voided: true, void_reason: "Bukan produk / barang asing (dikonfirmasi di antrean identifikasi)" });
    await audit(user.email, "asing.tandai_asing", `${barcode} (sesi ${sess.name})`);
    onChanged();
  }
  return (
    <div className="card">
      <h3>Antrean identifikasi — barcode tak dikenal</h3>
      <p className="muted">Di Excel, scan seperti ini hilang dari rekap. Di sini scan tetap tercatat dan menunggu dipetakan SEKALI ke SKU yang benar — setelah itu barcode ini dikenal permanen di semua sesi berikutnya.</p>
      {rekap.unresolved.length === 0 && <p>🎉 Tidak ada barcode tak dikenal.</p>}
      {rekap.unresolved.map((u: any) => (
        <div key={u.barcode} className="scan-item">
          <div><strong>{u.barcode}</strong> <span className="muted">×{u.count} scan</span></div>
          <div className="row">
            <input list="sku-list-asing" placeholder="SKU tujuan" value={targets[u.barcode] ?? ""} onChange={(e) => setTargets({ ...targets, [u.barcode]: e.target.value })} />
            <button className="primary" onClick={() => assign(u.barcode)}>Petakan</button>
            <button onClick={() => markForeign(u.barcode)}>Bukan produk</button>
          </div>
        </div>
      ))}
      <datalist id="sku-list-asing">
        {products.map((p: Product) => <option key={p.sku} value={p.sku}>{p.name} {p.variation}</option>)}
      </datalist>
    </div>
  );
}

function KelolaTab({ user, sess, unresolvedCount, auditLog, onChanged }: any) {
  async function setStatus(status: string) {
    if (status === "terkunci") {
      if (user.role !== "admin") return alert("Hanya admin yang bisa mengunci sesi.");
      let lock_note = "";
      if (unresolvedCount > 0) {
        const n = window.prompt(`Masih ada ${unresolvedCount} scan belum teridentifikasi. Mengunci tetap boleh, tapi alasannya wajib dicatat:`);
        if (!n) return;
        lock_note = n;
      } else if (!window.confirm("Kunci sesi ini? Setelah terkunci, scan dan catatan tidak bisa diubah.")) return;
      await store.update("sessions", sess.id, { status, locked_at: new Date().toISOString(), lock_note });
    } else {
      await store.update("sessions", sess.id, { status });
    }
    await audit(user.email, "sesi.status", `${sess.name} -> ${status}`);
    onChanged();
  }
  const flow = ["draft", "berjalan", "review", "terkunci"];
  const next = flow[flow.indexOf(sess.status) + 1];
  return (
    <div className="grid-2">
      <div className="card">
        <h3>Status sesi</h3>
        <p>Alur: draft → berjalan (scan aktif) → review (scan berhenti, periksa rekap & selisih) → terkunci (final, hanya admin).</p>
        <p>Status sekarang: <span className={`badge status-${sess.status}`}>{sess.status}</span></p>
        {sess.locked_at && <p className="muted">Terkunci {new Date(sess.locked_at).toLocaleString("id-ID")}{sess.lock_note ? ` — catatan kunci: ${sess.lock_note}` : ""}</p>}
        {next && user.role !== "viewer" && (
          <button className="primary" onClick={() => setStatus(next)}>
            Lanjut ke: {next}
          </button>
        )}
      </div>
      <div className="card">
        <h3>Jejak audit terakhir</h3>
        {auditLog.length === 0 && <p className="muted">Belum ada catatan.</p>}
        {auditLog.map((a: any) => (
          <div key={a.id} className="scan-item">
            <span className="muted">{new Date(a.at).toLocaleString("id-ID")}</span>
            <span><strong>{a.action}</strong> — {a.detail} <span className="muted">oleh {a.actor}</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}
