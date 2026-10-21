-- OpnameKu — skema Postgres untuk Supabase
-- Jalankan di Supabase Dashboard → SQL Editor.
-- Login memakai Supabase Auth; peran dibaca dari tabel profiles (email harus sama
-- dengan email user Auth). Buat user pertama di Authentication, lalu:
--   insert into profiles (email, name, role) values ('email@anda', 'Nama', 'admin');

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null default '',
  role text not null check (role in ('admin','operator','viewer')) default 'operator',
  created_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null default '',
  variation text not null default '',
  category text not null default ''
);

create table if not exists barcodes (
  id uuid primary key default gen_random_uuid(),
  barcode text not null,
  sku text not null references products(sku) on update cascade,
  kind text not null default 'label' check (kind in ('utama','label','ean','manual')),
  unique (barcode)
);

create table if not exists snapshots (
  id uuid primary key default gen_random_uuid(),
  branch text not null,
  source_name text not null default '',
  imported_by text not null default '',
  imported_at timestamptz not null default now()
);

create table if not exists stock_items (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references snapshots(id) on delete cascade,
  sku text not null,
  qty numeric not null default 0,
  price numeric,
  unique (snapshot_id, sku)
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  branch text not null,
  area text not null default '',
  date date not null,
  mode text not null default 'blind' check (mode in ('blind','terbuka')),
  status text not null default 'draft' check (status in ('draft','berjalan','review','terkunci')),
  snapshot_id uuid references snapshots(id),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  locked_at timestamptz,
  lock_note text
);

create table if not exists scans (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  raw_barcode text not null,
  sku text, -- null = belum teridentifikasi (antrean identifikasi)
  scanned_by text not null default '',
  scanned_at timestamptz not null default now(),
  input_method text not null default 'scanner' check (input_method in ('scanner','kamera','manual')),
  manual_reason text,
  voided boolean not null default false, -- batal BUKAN hapus: audit tetap utuh
  void_reason text,
  note text
);
create index if not exists scans_session_idx on scans(session_id);
create index if not exists scans_sku_idx on scans(session_id, sku);

create table if not exists variance_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  sku text not null,
  reason text not null default '',
  note text not null default '',
  by text not null default '',
  at timestamptz not null default now(),
  unique (session_id, sku)
);

create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null default '',
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);

-- RLS: aktifkan, dengan kebijakan dasar "user login boleh membaca/menulis".
-- Perketat per peran di sisi aplikasi (profiles.role) — untuk produksi multi-cabang,
-- tambahkan kebijakan per cabang sesuai kebutuhan.
alter table profiles enable row level security;
alter table products enable row level security;
alter table barcodes enable row level security;
alter table snapshots enable row level security;
alter table stock_items enable row level security;
alter table sessions enable row level security;
alter table scans enable row level security;
alter table variance_notes enable row level security;
alter table audit_log enable row level security;

do $$
declare t text;
begin
  foreach t in array array['profiles','products','barcodes','snapshots','stock_items','sessions','scans','variance_notes','audit_log']
  loop
    execute format('create policy "auth_all_%s" on %I for all to authenticated using (true) with check (true)', t, t);
  end loop;
end $$;
