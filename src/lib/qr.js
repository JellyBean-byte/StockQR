import QRCode from 'qrcode';

/**
 * สร้าง URL ปลายทางของสินค้าที่จะฝังลงใน QR Code
 * เมื่อสแกนด้วยกล้องมือถือปกติจะเปิดหน้าสินค้าเพื่อปรับสต็อกได้ทันที
 */
export function buildItemUrl(sku, baseUrl) {
  const cleanBase = (baseUrl || (typeof window !== 'undefined' ? window.location.origin : ''))
    .trim()
    .replace(/\/+$/, '');
  return `${cleanBase}/item/${encodeURIComponent(sku.trim())}`;
}

/**
 * แปลงข้อความที่สแกนได้จาก QR Code (รองรับทั้ง URL เต็ม และรหัส SKU ตรงๆ)
 */
export function parseScannedCode(rawText) {
  const text = (rawText || '').trim();
  if (!text) return '';

  // รองรับ URL รูปแบบ https://.../item/SKU-001 หรือ https://.../?item=SKU-001
  try {
    const parsed = new URL(text);
    const itemParam = parsed.searchParams.get('item');
    if (itemParam) return decodeURIComponent(itemParam).trim();

    const match = parsed.pathname.match(/\/item\/([^/?#]+)/i);
    if (match && match[1]) {
      return decodeURIComponent(match[1]).trim();
    }
  } catch {
    // ไม่ใช่ URL — เช็กรูปแบบ path สั้น หรือถือว่าเป็น SKU ตรงๆ
    const pathMatch = text.match(/\/item\/([^/?#]+)/i);
    if (pathMatch && pathMatch[1]) {
      return decodeURIComponent(pathMatch[1]).trim();
    }
  }

  return text;
}

/**
 * สร้าง SVG string ของ QR Code (คมชัดระดับ Vector เหมาะมากสำหรับพิมพ์สติกเกอร์ A4)
 */
export async function generateQrSvg(text, options = {}) {
  return QRCode.toString(text, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#ffffff'
    },
    ...options
  });
}

/**
 * สร้าง DataURL (PNG) สำหรับดาวน์โหลดรูป QR แยกชิ้น
 */
export async function generateQrDataUrl(text, width = 400) {
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M'
  });
}
