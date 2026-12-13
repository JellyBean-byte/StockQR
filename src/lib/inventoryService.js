import { supabase, isSupabaseConfigured } from './supabase.js';
import { getTodayInputValue, addDaysToToday } from './format.js';

const STORAGE_ITEMS_KEY = 'stockqr_demo_items_v2';

function buildDefaultDemoItems() {
  return [
    {
      id: 'demo-1',
      sku: '100001',
      name: 'สาย USB-C Fast Charge 1.5m',
      category: 'อุปกรณ์ไอที',
      added_date: addDaysToToday(-15),
      expiry_date: addDaysToToday(350),
      location: 'ชั้น A-01',
      note: 'สีดำ รองรับ 60W',
      created_at: new Date(Date.now() - 86400000 * 15).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 4).toISOString()
    },
    {
      id: 'demo-2',
      sku: '100002',
      name: 'แบตเตอรี่สำรอง 10000mAh',
      category: 'อุปกรณ์ไอที',
      added_date: addDaysToToday(-30),
      expiry_date: addDaysToToday(14),
      location: 'ชั้น A-02',
      note: 'ใกล้หมดอายุการเก็บรักษา',
      created_at: new Date(Date.now() - 86400000 * 30).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 2).toISOString()
    },
    {
      id: 'demo-3',
      sku: '100003',
      name: 'ชุดปฐมพยาบาลพกพา กล่องที่ 1',
      category: 'เวชภัณฑ์',
      added_date: addDaysToToday(-90),
      expiry_date: addDaysToToday(120),
      location: 'ตู้ยา B-01',
      note: 'ตรวจเช็คประจำเดือน',
      created_at: new Date(Date.now() - 86400000 * 90).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 6).toISOString()
    },
    {
      id: 'demo-4',
      sku: '100004',
      name: 'น้ำยาทำความสะอาดเลนส์ 100ml',
      category: 'อุปกรณ์สำนักงาน',
      added_date: addDaysToToday(-200),
      expiry_date: addDaysToToday(-5),
      location: 'ชั้น B-03',
      note: 'หมดอายุแล้ว รอคัดออก',
      created_at: new Date(Date.now() - 86400000 * 200).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 5).toISOString()
    },
    {
      id: 'demo-5',
      sku: '100005',
      name: 'สว่านไร้สาย 12V ชุดที่ 1',
      category: 'เครื่องมือช่าง',
      added_date: addDaysToToday(-10),
      expiry_date: null,
      location: 'โซน C-01',
      note: 'ไม่มีวันหมดอายุ พร้อมแบต 2 ก้อน',
      created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
      updated_at: new Date(Date.now() - 1800000).toISOString()
    }
  ];
}

function readLocalItems() {
  const raw = localStorage.getItem(STORAGE_ITEMS_KEY);
  if (!raw) {
    const defaults = buildDefaultDemoItems();
    localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(defaults));
    return defaults;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return buildDefaultDemoItems();
  }
}

function writeLocalItems(items) {
  localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(items));
}

function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function validateItemPayload(payload) {
  const sku = String(payload.sku ?? '').trim();
  const name = String(payload.name ?? '').trim();
  const category = String(payload.category ?? 'ทั่วไป').trim() || 'ทั่วไป';
  const added_date = String(payload.added_date ?? '').trim() || getTodayInputValue();
  const rawExpiry = String(payload.expiry_date ?? '').trim();
  const expiry_date = rawExpiry || null;
  const location = String(payload.location ?? '').trim();
  const note = String(payload.note ?? '').trim();

  if (!sku) {
    throw new Error('กรุณากรอกรหัสสินค้า');
  }
  if (!/^[0-9]+$/.test(sku)) {
    throw new Error('รหัสสินค้าต้องเป็นตัวเลขล้วนๆ (0-9) เท่านั้น');
  }
  if (!name) {
    throw new Error('กรุณากรอกชื่อสินค้า');
  }

  return {
    sku,
    name,
    category,
    added_date,
    expiry_date,
    location,
    note
  };
}

export async function listItems() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }
  return readLocalItems().sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );
}

export async function getItemBySku(sku) {
  const target = String(sku ?? '').trim();
  if (!target) return null;

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('sku', target)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  const items = readLocalItems();
  return items.find((item) => item.sku === target) || null;
}

export async function createItem(payload) {
  const clean = validateItemPayload(payload);

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.from('items').insert(clean).select().single();
    if (error) {
      if (error.code === '23505') {
        throw new Error(`รหัสสินค้า "${clean.sku}" มีอยู่ในระบบแล้ว`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  const items = readLocalItems();
  if (items.some((i) => i.sku === clean.sku)) {
    throw new Error(`รหัสสินค้า "${clean.sku}" มีอยู่ในระบบแล้ว`);
  }

  const now = new Date().toISOString();
  const created = {
    id: makeId(),
    ...clean,
    created_at: now,
    updated_at: now
  };
  writeLocalItems([created, ...items]);
  return created;
}

export async function updateItem(id, payload) {
  const clean = validateItemPayload(payload);

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('items')
      .update(clean)
      .eq('id', id)
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        throw new Error(`รหัสสินค้า "${clean.sku}" ซ้ำกับสินค้าอื่น`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  const items = readLocalItems();
  if (items.some((i) => i.id !== id && i.sku === clean.sku)) {
    throw new Error(`รหัสสินค้า "${clean.sku}" ซ้ำกับสินค้าอื่น`);
  }

  const now = new Date().toISOString();
  let updatedItem = null;
  const nextItems = items.map((item) => {
    if (item.id !== id) return item;
    updatedItem = { ...item, ...clean, updated_at: now };
    return updatedItem;
  });
  if (!updatedItem) throw new Error('ไม่พบสินค้าที่ต้องการแก้ไข');
  writeLocalItems(nextItems);
  return updatedItem;
}

export async function deleteItem(id) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('items').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }

  const items = readLocalItems().filter((item) => item.id !== id);
  writeLocalItems(items);
}

export function resetDemoData() {
  localStorage.removeItem(STORAGE_ITEMS_KEY);
}
