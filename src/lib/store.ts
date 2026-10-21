// Lapisan data OpnameKu.
// - MODE DEMO (tanpa env Supabase): semua data di localStorage browser, akun demo aktif.
//   Cocok untuk mencoba workflow sekarang juga. Data tidak berpindah perangkat.
// - MODE SUPABASE (env terisi): login Supabase Auth, data di Postgres (supabase/schema.sql).
// Antarmuka keduanya sama persis: list/insert/update/remove per tabel.

import { supabase, SUPABASE_ENABLED } from "./supabase";

export type TableName =
  | "profiles"
  | "products"
  | "barcodes"
  | "snapshots"
  | "stock_items"
  | "sessions"
  | "scans"
  | "variance_notes"
  | "audit_log";

export interface Store {
  list<T = any>(table: TableName): Promise<T[]>;
  insert<T = any>(table: TableName, row: Record<string, any>): Promise<T>;
  update<T = any>(table: TableName, id: string, patch: Record<string, any>): Promise<T>;
  remove(table: TableName, id: string): Promise<void>;
}

export function uid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

const LS_KEY = "opnameku_db_v1";

type Db = Record<string, any[]>;

function loadDb(): Db {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "{}") as Db;
  } catch {
    return {};
  }
}
function saveDb(db: Db) {
  localStorage.setItem(LS_KEY, JSON.stringify(db));
}

class LocalStore implements Store {
  async list<T = any>(table: TableName): Promise<T[]> {
    return (loadDb()[table] ?? []) as T[];
  }
  async insert<T = any>(table: TableName, row: Record<string, any>): Promise<T> {
    const db = loadDb();
    const full = { id: row.id ?? uid(table), ...row };
    db[table] = [...(db[table] ?? []), full];
    saveDb(db);
    return full as T;
  }
  async update<T = any>(table: TableName, id: string, patch: Record<string, any>): Promise<T> {
    const db = loadDb();
    db[table] = (db[table] ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r));
    saveDb(db);
    return db[table].find((r) => r.id === id) as T;
  }
  async remove(table: TableName, id: string): Promise<void> {
    const db = loadDb();
    db[table] = (db[table] ?? []).filter((r) => r.id !== id);
    saveDb(db);
  }
}

class SupabaseStore implements Store {
  async list<T = any>(table: TableName): Promise<T[]> {
    const { data, error } = await supabase!.from(table).select("*");
    if (error) throw error;
    return (data ?? []) as T[];
  }
  async insert<T = any>(table: TableName, row: Record<string, any>): Promise<T> {
    const { data, error } = await supabase!.from(table).insert(row).select().single();
    if (error) throw error;
    return data as T;
  }
  async update<T = any>(table: TableName, id: string, patch: Record<string, any>): Promise<T> {
    const { data, error } = await supabase!.from(table).update(patch).eq("id", id).select().single();
    if (error) throw error;
    return data as T;
  }
  async remove(table: TableName, id: string): Promise<void> {
    const { error } = await supabase!.from(table).delete().eq("id", id);
    if (error) throw error;
  }
}

export const store: Store = SUPABASE_ENABLED ? new SupabaseStore() : new LocalStore();
export const MODE = SUPABASE_ENABLED ? "supabase" : "demo";

// Akun demo — HANYA untuk mode demo lokal. Di mode Supabase akun dibuat di Supabase Auth.
export const DEMO_USERS = [
  { email: "admin@opnameku.local", password: "admin123", name: "Admin Opname", role: "admin" as const },
  { email: "operator@opnameku.local", password: "operator123", name: "Operator Scan", role: "operator" as const },
  { email: "viewer@opnameku.local", password: "viewer123", name: "Viewer Rekap", role: "viewer" as const },
];

export interface CurrentUser {
  email: string;
  name: string;
  role: "admin" | "operator" | "viewer";
}

export async function audit(actor: string, action: string, detail: string) {
  try {
    await store.insert("audit_log", {
      id: uid("audit"),
      actor,
      action,
      detail,
      at: new Date().toISOString(),
    });
  } catch {
    // audit tidak boleh menggagalkan pekerjaan utama
  }
}
