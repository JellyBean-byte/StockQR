<script>
  import { buildItemUrl, generateQrSvg, generateQrDataUrl } from '../lib/qr.js';
  import { formatShortDate } from '../lib/format.js';

  let { item, onClose, onOpenDetail, onSendToPrint } = $props();

  let showName = $state(true);
  let showExpiry = $state(true);
  let showLocation = $state(false);
  let showCutGuide = $state(true);

  let qrSvg = $state('');
  let downloading = $state(false);

  const itemUrl = $derived(item ? buildItemUrl(item.sku) : '');

  $effect(() => {
    const url = itemUrl;
    if (!url) {
      qrSvg = '';
      return;
    }
    let cancelled = false;
    generateQrSvg(url, { margin: 0 })
      .then((svg) => {
        if (!cancelled) qrSvg = svg;
      })
      .catch(() => {
        if (!cancelled) qrSvg = '';
      });
    return () => {
      cancelled = true;
    };
  });

  /**
   * ตัดบรรทัดข้อความให้พอดีความกว้างสูงสุด (สูงสุด maxLines บรรทัด)
   */
  function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
    const clean = String(text || '').trim();
    if (!clean) return [];

    const lines = [];
    let current = '';

    // รองรับทั้งภาษาอังกฤษ (มีเว้นวรรค) และภาษาไทย (ไม่มีเว้นวรรค)
    const chars = Array.from(clean);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const test = current + ch;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (lines.length === maxLines - 1) {
          // บรรทัดสุดท้าย ใส่ … หากข้อความยาวเกิน
          let trimmed = current;
          while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
          }
          lines.push(`${trimmed}…`);
          return lines;
        }
        // ถ้ามีช่องว่างใกล้ท้ายบรรทัดให้ตัดตรงช่องว่างเพื่อความสวยงาม
        const lastSpace = current.lastIndexOf(' ');
        if (lastSpace > current.length * 0.45) {
          lines.push(current.slice(0, lastSpace).trim());
          current = current.slice(lastSpace + 1) + ch;
        } else {
          lines.push(current.trim());
          current = ch === ' ' ? '' : ch;
        }
      }
    }

    if (current.trim()) {
      lines.push(current.trim());
    }
    return lines.slice(0, maxLines);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function handleDownloadStickerPng() {
    if (!item || !itemUrl || downloading) return;
    downloading = true;
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      // สัดส่วนสติกเกอร์มาตรฐาน 63.5 × 33.9 mm ที่ความละเอียดสูง (คมชัดสำหรับพิมพ์)
      const W = 1270;
      const H = 678;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      // พื้นหลังสีขาวล้วน
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      // เส้นประขอบตัด (หากเปิดไว้)
      const inset = 20;
      if (showCutGuide) {
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 10]);
        ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
        ctx.restore();
      }

      // วาด QR Code ด้านซ้าย
      const qrDataUrl = await generateQrDataUrl(itemUrl, 600);
      const qrImg = await loadImage(qrDataUrl);
      const padX = 56;
      const qrSize = H - 116;
      const qrX = padX;
      const qrY = Math.round((H - qrSize) / 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;

      // เตรียมข้อความด้านขวาให้จัดกึ่งกลางแนวตั้งสวยงามเหมือนสติกเกอร์ตอนพิมพ์
      const textX = qrX + qrSize + 44;
      const maxTextWidth = W - textX - padX;
      const blocks = [];

      blocks.push({
        font: '700 56px "JetBrains Mono", ui-monospace, monospace',
        color: '#0f172a',
        lineHeight: 68,
        lines: [item.sku]
      });

      if (showName && item.name) {
        const nameFont = '600 44px "IBM Plex Sans Thai", sans-serif';
        ctx.font = nameFont;
        blocks.push({
          font: nameFont,
          color: '#1e293b',
          lineHeight: 56,
          lines: wrapTextLines(ctx, item.name, maxTextWidth, 2)
        });
      }

      if (showExpiry && item.expiry_date) {
        const expFont = '500 38px "JetBrains Mono", ui-monospace, monospace';
        blocks.push({
          font: expFont,
          color: '#475569',
          lineHeight: 48,
          lines: [`EXP: ${formatShortDate(item.expiry_date)}`]
        });
      }

      const locText = item.location || item.category;
      if (showLocation && locText) {
        const locFont = '500 36px "IBM Plex Sans Thai", sans-serif';
        ctx.font = locFont;
        blocks.push({
          font: locFont,
          color: '#475569',
          lineHeight: 46,
          lines: wrapTextLines(ctx, locText, maxTextWidth, 1)
        });
      }

      const blockGap = 14;
      const totalHeight =
        blocks.reduce((sum, b) => sum + b.lines.length * b.lineHeight, 0) +
        Math.max(0, blocks.length - 1) * blockGap;

      let cursorY = Math.round((H - totalHeight) / 2);
      ctx.textBaseline = 'top';

      for (const block of blocks) {
        ctx.font = block.font;
        ctx.fillStyle = block.color;
        for (const line of block.lines) {
          ctx.fillText(line, textX, cursorY);
          cursorY += block.lineHeight;
        }
        cursorY += blockGap;
      }

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `Sticker-${item.sku}.png`;
      link.click();
    } finally {
      downloading = false;
    }
  }
</script>

<div
  class="modal-backdrop"
  role="presentation"
  onclick={(e) => e.target === e.currentTarget && onClose?.()}
>
  <div class="modal-panel sticker-modal" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title">
    <div class="modal-header">
      <h2 id="qr-modal-title" class="modal-title">ป้ายสติกเกอร์ QR — {item.sku}</h2>
      <button type="button" class="btn btn-ghost btn-sm" onclick={onClose}>✕</button>
    </div>

    <div class="modal-body sticker-modal-body">
      <!-- พรีวิวป้ายสติกเกอร์เหมือนหน้าพิมพ์ -->
      <div class="sticker-stage">
        <div class="sticker-preview-card" class:cut-guide={showCutGuide}>
          <div class="preview-qr">
            {#if qrSvg}
              {@html qrSvg}
            {:else}
              <span class="qr-loading">กำลังสร้าง QR...</span>
            {/if}
          </div>

          <div class="preview-meta">
            <div class="preview-sku mono">{item.sku}</div>
            {#if showName}
              <div class="preview-name">{item.name}</div>
            {/if}
            {#if showExpiry && item.expiry_date}
              <div class="preview-sub mono">EXP: {formatShortDate(item.expiry_date)}</div>
            {/if}
            {#if showLocation && (item.location || item.category)}
              <div class="preview-sub">{item.location || item.category}</div>
            {/if}
          </div>
        </div>
      </div>

      <!-- ตัวเลือกเปิด/ปิดข้อมูลบนป้าย -->
      <div class="sticker-options">
        <label class="opt-chip">
          <input type="checkbox" bind:checked={showName} />
          <span>ชื่อสินค้า</span>
        </label>
        <label class="opt-chip">
          <input type="checkbox" bind:checked={showExpiry} disabled={!item.expiry_date} />
          <span>วันหมดอายุ (EXP)</span>
        </label>
        <label class="opt-chip">
          <input type="checkbox" bind:checked={showLocation} />
          <span>ตำแหน่งเก็บ</span>
        </label>
        <label class="opt-chip">
          <input type="checkbox" bind:checked={showCutGuide} />
          <span>เส้นประขอบตัด</span>
        </label>
      </div>

      <button
        type="button"
        class="btn btn-primary"
        style="width: 100%;"
        disabled={downloading}
        onclick={handleDownloadStickerPng}
      >
        {downloading ? 'กำลังสร้างไฟล์ PNG...' : '⬇️ ดาวน์โหลด PNG (รูปป้ายสติกเกอร์เต็มใบ)'}
      </button>

      <div class="qr-url mono">{itemUrl}</div>

      <div class="sticker-footer-actions">
        <button type="button" class="btn" onclick={() => onOpenDetail?.(item)}>
          ดูหน้าข้อมูลสินค้า
        </button>
        <button type="button" class="btn" onclick={() => onSendToPrint?.(item)}>
          🖨️ พิมพ์สติกเกอร์ A4
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  .sticker-modal {
    max-width: 500px;
  }

  .sticker-modal-body {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .sticker-stage {
    background: #f8fafc;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 1.15rem;
    display: flex;
    justify-content: center;
  }

  .sticker-preview-card {
    width: 100%;
    max-width: 390px;
    aspect-ratio: 63.5 / 33.9;
    background: #ffffff;
    border: 1.5px solid transparent;
    padding: 0.85rem 1rem;
    display: flex;
    align-items: center;
    gap: 0.95rem;
    box-shadow: 0 3px 12px rgba(48, 75, 142, 0.08);
    overflow: hidden;
  }

  .sticker-preview-card.cut-guide {
    border: 1.5px dashed #cbd5e1;
  }

  .preview-qr {
    flex: 0 0 auto;
    height: 100%;
    aspect-ratio: 1 / 1;
    max-width: 44%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .preview-qr :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .qr-loading {
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .preview-meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.22rem;
    text-align: left;
  }

  .preview-sku {
    font-size: 1.18rem;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.15;
    word-break: break-all;
  }

  .preview-name {
    font-size: 0.94rem;
    font-weight: 600;
    color: #1e293b;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .preview-sub {
    font-size: 0.82rem;
    color: #475569;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sticker-options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    justify-content: center;
  }

  .opt-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.38rem;
    padding: 0.35rem 0.68rem;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface-warm);
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--palette-navy);
    cursor: pointer;
    user-select: none;
  }

  .opt-chip:has(input:disabled) {
    opacity: 0.48;
    cursor: not-allowed;
  }

  .qr-url {
    font-size: 0.76rem;
    color: var(--text-muted);
    word-break: break-all;
    text-align: center;
    background: var(--surface-subtle);
    padding: 0.45rem 0.7rem;
    border-radius: 8px;
  }

  .sticker-footer-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.55rem;
  }

  @media (max-width: 480px) {
    .sticker-stage {
      padding: 0.75rem;
    }

    .sticker-preview-card {
      padding: 0.65rem 0.75rem;
      gap: 0.7rem;
    }

    .preview-sku {
      font-size: 1rem;
    }

    .preview-name {
      font-size: 0.85rem;
    }

    .preview-sub {
      font-size: 0.75rem;
    }
  }
</style>
