-- ============================================================
-- StockQR Database Schema for Supabase (PostgreSQL)
-- รูปแบบ: 1 QR Code = สินค้า 1 ชิ้น (รหัสตัวเลขล้วน, มีวันที่เพิ่ม-วันหมดอายุ)
-- วิธีใช้: เปิด Supabase Dashboard -> SQL Editor -> Paste -> Run
-- ============================================================

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique check (sku ~ '^[0-9]+$'),
  name text not null,
  category text not null default 'ทั่วไป',
  added_date date not null default current_date,
  expiry_date date,
  location text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_items_sku on public.items (sku);
create index if not exists idx_items_category on public.items (category);
create index if not exists idx_items_name on public.items (name);
create index if not exists idx_items_expiry_date on public.items (expiry_date);

-- Trigger อัปเดต updated_at อัตโนมัติ
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_items_updated_at on public.items;
create trigger trg_items_updated_at
before update on public.items
for each row
execute function public.handle_updated_at();

-- Row Level Security (RLS) และสิทธิ์ตาราง
alter table public.items enable row level security;

drop policy if exists "Allow public access to items" on public.items;
create policy "Allow public access to items"
on public.items
for all
to anon, authenticated
using (true)
with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.items to anon, authenticated;
