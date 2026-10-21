import { useEffect, useRef, useState } from "react";
import { audit, store, uid, type CurrentUser } from "../lib/store";
import { parseMaster, parseStockReport } from "../lib/importFile";
import { validateImport, type BarcodeAlias, type Product } from "../lib/opname";

export default function Master({ user }: { user: CurrentUser }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [aliases, setAliases] = useState<BarcodeAlias[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newVar, setNewVar] = useState("");
  const [aliasBarcode, setAliasBarcode] = useState("");
  const [aliasSku, setAliasSku] = useState("");
  const masterFile = useRef<HTMLInputElement>(null);
  const stockFile = useRef<HTMLInputElement>(null);
  const canEdit = user.role !== "viewer";

  async function load() {
    setProducts(await store.list("products"));
    setAliases(await store.list("barcodes"));
  }
  useEffect(() => {
    load();
  }, []);

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (products.some((p) => p.sku.toUpperCase() === newSku.trim().toUpperCase()))
      return setMsg(`SKU ${newSku} sudah ada di master — duplikat ditolak.`);
    await store.insert("products", { id: uid("prod"), sku: newSku.trim(), name: newName.trim(), variation: newVar.trim(), category: "" });
    await audit(user.email, "master.tambah_produk", newSku);
    setNewSku(""); setNewName(""); setNewVar("");
    setMsg("Produk ditambahkan.");
    load();
  }

  async function addAlias(e: React.FormEvent) {
    e.preventDefault();
    const existing = aliases.find((a) => a.barcode.toUpperCase() === aliasBarcode.trim().toUpperCase());
    if (existing && existing.sku !== aliasSku) return setMsg(`Barcode ${aliasBarcode} sudah menunjuk ke ${existing.sku} — konflik harus diselesaikan admin.`);
    await store.insert("barcodes", { id: uid("bc"), barcode: aliasBarcode.trim(), sku: aliasSku, kind: "manual" });
    await audit(user.email, "master.tambah_barcode", `${aliasBarcode} -> ${aliasSku}`);
    setAliasBarcode("");
    setMsg("Barcode alias ditambahkan.");
    load();
  }

  async function onMasterFile(f: File) {
    try {
      const parsed = await parseMaster(f);
      const report = validateImport(
        parsed.products.map((p) => p.sku),
        parsed.barcodes,
        [],
        products,
      );
      let added = 0;
      for (const p of parsed.products) {
        if (!products.some((x) => x.sku.toUpperCase() === p.sku.toUpperCase())) {
          await store.insert("products", { id: uid("prod"), ...p, category: "" });
          added++;
        }
      }
      for (const b of parsed.barcodes) {
        if (!aliases.some((a) => a.barcode.toUpperCase() === b.barcode.toUpperCase()))
          await store.insert("barcodes", { id: uid("bc"), barcode: b.barcode, sku: b.sku, kind: "label" });
      }
      await audit(user.email, "master.impor", `${f.name}: +${added} produk`);
      setMsg(
        `Impor master selesai: ${added} produk baru, ${parsed.barcodes.length} barcode. ` +
          (parsed.duplicateSkus.length ? `SKU duplikat di file (dilewati): ${parsed.duplicateSkus.join(", ")}. ` : "") +
          (report.duplicateBarcodes.length ? `Barcode konflik: ${report.duplicateBarcodes.join(", ")}.` : ""),
      );
      load();
    } catch (err: any) {
      setMsg("Gagal impor: " + err.message);
    }
  }

  async function onStockFile(f: File) {
    try {
      const parsed = await parseStockReport(f);
      const snap = await store.insert<any>("snapshots", {
        id: uid("snap"),
        branch: parsed.branch,
        source_name: f.name,
        imported_by: user.email,
        imported_at: new Date().toISOString(),
      });
      for (const it of parsed.items)
        await store.insert("stock_items", { id: uid("stk"), snapshot_id: snap.id, sku: it.sku, qty: it.qty, price: it.price });
      // SKU sistem yang belum ada di master dilaporkan — bukan disembunyikan.
      const masterKeys = new Set(products.map((p) => p.sku.toUpperCase()));
      const notInMaster = parsed.items.filter((i) => !masterKeys.has(i.sku.toUpperCase())).map((i) => i.sku);
      await audit(user.email, "sistem.impor_snapshot", `${f.name}: ${parsed.items.length} baris, cabang ${parsed.branch}`);
      setMsg(
        `Snapshot stok sistem tersimpan: ${parsed.items.length} baris (cabang ${parsed.branch}). ` +
          (parsed.cleanedPrices ? `${parsed.cleanedPrices} harga kotor format iNOX dibersihkan otomatis. ` : "") +
          (notInMaster.length ? `⚠️ ${notInMaster.length} SKU sistem belum ada di Master: ${notInMaster.slice(0, 10).join(", ")}${notInMaster.length > 10 ? ", …" : ""} — tambahkan ke Master agar ikut ter-opname.` : "Semua SKU sistem ada di Master."),
      );
    } catch (err: any) {
      setMsg("Gagal impor: " + err.message);
    }
  }

  const filtered = products.filter(
    (p) => !q || p.sku.toLowerCase().includes(q.toLowerCase()) || p.name.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div>
      <h2>Master Produk & Stok Sistem</h2>
      {msg && <p className="notice">{msg}</p>}
      <div className="grid-2">
        <div className="card">
          <h3>Impor dari iNOX</h3>
          <p className="muted">Master produk (SKU, Nama, Variasi, Barcode 2) dan Laporan Stok (untuk snapshot stok sistem per cabang). Format .xlsx / .csv ekspor iNOX.</p>
          <div className="row">
            <button disabled={!canEdit} onClick={() => masterFile.current?.click()}>Impor Master…</button>
            <button disabled={!canEdit} onClick={() => stockFile.current?.click()}>Impor Laporan Stok…</button>
          </div>
          <input ref={masterFile} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => e.target.files?.[0] && onMasterFile(e.target.files[0])} />
          <input ref={stockFile} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => e.target.files?.[0] && onStockFile(e.target.files[0])} />
          <p className="muted">Snapshot tidak menimpa sesi lama — setiap sesi menunjuk ke satu snapshot, jadi angka sistem saat opname berlangsung tidak berubah di tengah jalan.</p>
        </div>
        <div className="card">
          <h3>Tambah manual</h3>
          <form onSubmit={addProduct} className="row wrap">
            <input placeholder="SKU" value={newSku} onChange={(e) => setNewSku(e.target.value)} required disabled={!canEdit} />
            <input placeholder="Nama produk" value={newName} onChange={(e) => setNewName(e.target.value)} required disabled={!canEdit} />
            <input placeholder="Variasi" value={newVar} onChange={(e) => setNewVar(e.target.value)} disabled={!canEdit} />
            <button className="primary" disabled={!canEdit}>+ Produk</button>
          </form>
          <form onSubmit={addAlias} className="row wrap">
            <input placeholder="Barcode alias" value={aliasBarcode} onChange={(e) => setAliasBarcode(e.target.value)} required disabled={!canEdit} />
            <input placeholder="SKU tujuan" value={aliasSku} onChange={(e) => setAliasSku(e.target.value)} required list="sku-list" disabled={!canEdit} />
            <datalist id="sku-list">{products.map((p) => <option key={p.sku} value={p.sku} />)}</datalist>
            <button disabled={!canEdit}>+ Barcode</button>
          </form>
          <p className="muted">Satu SKU boleh punya banyak barcode (label toko, EAN pabrik, dll). Barcode yang menunjuk ke dua SKU berbeda akan ditolak sebagai konflik.</p>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h3>Produk ({products.length}) · Barcode alias ({aliases.length})</h3>
          <input placeholder="Cari SKU / nama…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>SKU</th><th>Nama Produk</th><th>Variasi</th><th>Barcode alias</th></tr></thead>
            <tbody>
              {filtered.slice(0, 300).map((p) => (
                <tr key={p.sku}>
                  <td>{p.sku}</td><td>{p.name}</td><td>{p.variation}</td>
                  <td className="muted">{aliases.filter((a) => a.sku === p.sku).map((a) => a.barcode).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length > 300 && <p className="muted">Menampilkan 300 pertama — persempit pencarian.</p>}
      </div>
    </div>
  );
}
