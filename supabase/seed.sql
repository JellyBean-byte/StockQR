-- ข้อมูลตัวอย่างสำหรับทดสอบระบบ (รหัสตัวเลขล้วน 1 QR = สินค้า 1 ชิ้น)
insert into public.items (sku, name, category, added_date, expiry_date, location, note)
values
  ('100001', 'สาย USB-C Fast Charge 1.5m', 'อุปกรณ์ไอที', current_date - 15, current_date + 350, 'ชั้น A-01', 'สีดำ รองรับ 60W'),
  ('100002', 'แบตเตอรี่สำรอง 10000mAh', 'อุปกรณ์ไอที', current_date - 30, current_date + 14, 'ชั้น A-02', 'ใกล้หมดประกัน/อายุเก็บ'),
  ('100003', 'ชุดปฐมพยาบาลพกพา กล่องที่ 1', 'เวชภัณฑ์', current_date - 90, current_date + 120, 'ตู้ยา B-01', 'ตรวจเช็คประจำเดือน'),
  ('100004', 'น้ำยาทำความสะอาดเลนส์ 100ml', 'อุปกรณ์สำนักงาน', current_date - 200, current_date - 5, 'ชั้น B-03', 'หมดอายุแล้ว รอคัดออก'),
  ('100005', 'สว่านไร้สาย 12V ชุดที่ 1', 'เครื่องมือช่าง', current_date - 10, null, 'โซน C-01', 'ไม่มีวันหมดอายุ พร้อมแบต 2 ก้อน')
on conflict (sku) do nothing;
