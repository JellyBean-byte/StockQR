-- ============================================================
-- Migration สำหรับฐานข้อมูลเดิมที่เคยรัน schema รุ่นแรกไปแล้ว
-- วิธีใช้: เปิด Supabase Dashboard -> SQL Editor -> Paste -> Run
-- ============================================================

-- 1) เพิ่มคอลัมน์วันที่เพิ่มสินค้า และวันหมดอายุสินค้า
alter table public.items
  add column if not exists added_date date not null default current_date,
  add column if not exists expiry_date date;

-- 2) ลบคอลัมน์จำนวนสินค้า / หน่วย / แจ้งเตือนสต็อกใกล้หมด (เพราะ 1 QR = สินค้า 1 ชิ้น)
alter table public.items
  drop column if exists quantity,
  drop column if exists unit,
  drop column if exists min_stock;

-- 3) ลบตารางและฟังก์ชันเพิ่ม/ลดสต็อกเดิมที่ไม่ได้ใช้แล้ว
drop function if exists public.adjust_stock(uuid, text, integer, integer, text);
drop table if exists public.stock_logs;

-- 4) เพิ่ม index สำหรับค้นหาวันหมดอายุ
create index if not exists idx_items_expiry_date on public.items (expiry_date);

-- 5) บังคับให้รหัสสินค้า (sku) เป็นตัวเลขล้วน
-- หมายเหตุ: หากมีข้อมูลเก่าที่รหัสไม่ใช่ตัวเลขล้วน ให้ลบหรือแก้รหัสเดิมก่อนรันบรรทัดด้านล่าง
-- alter table public.items drop constraint if exists items_sku_numeric_check;
-- alter table public.items add constraint items_sku_numeric_check check (sku ~ '^[0-9]+$');

-- 6) สิทธิ์การใช้งานตาราง
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.items to anon, authenticated;
