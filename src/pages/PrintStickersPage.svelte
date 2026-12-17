<script>
  import { buildItemUrl, generateQrSvg } from '../lib/qr.js';
  import { formatShortDate } from '../lib/format.js';

  let { items = [], printQueue = $bindable([]) } = $props();

  const PRESETS = [
    {
      id: '3x8',
      label: '3×8 (24 ดวง/แผ่น · 63.5×33.9mm ยอดนิยม)',
      cols: 3,
      rows: 8,
      marginX: 7,
      marginY: 12,
      gapX: 2.5,
      gapY: 0,
      skuPt: 9.5,
      namePt: 8,
      subPt: 7
    },
    {
      id: '3x7',
      label: '3×7 (21 ดวง/แผ่น · 63.5×38.1mm)',
      cols: 3,
      rows: 7,
      marginX: 7,
      marginY: 15,
      gapX: 2.5,
      gapY: 0,
      skuPt: 10,
      namePt: 8.5,
      subPt: 7.5
    },
    {
      id: '4x10',
      label: '4×10 (40 ดวง/แผ่น · 48.5×25.4mm ขนาดเล็ก)',
      cols: 4,
      rows: 10,
      marginX: 8,
      marginY: 16,
      gapX: 2,
      gapY: 1,
      skuPt: 8,
      namePt: 7,
      subPt: 6.5
    },
    {
      id: '2x5',
      label: '2×5 (10 ดวง/แผ่น · 99×57mm ขนาดใหญ่)',
      cols: 2,
      rows: 5,
      marginX: 6,
      marginY: 6,
      gapX: 2,
      gapY: 0,
      skuPt: 13,
      namePt: 10.5,
      subPt: 8.5
    }
  ];

  let presetId = $state('3x8');
  let cols = $state(3);
  let rows = $state(8);
  let marginX = $state(7);
  let marginY = $state(12);
  let gapX = $state(2.5);
  let gapY = $state(0);
  let skipSlots = $state(0);
  let showName = $state(true);
  let showExpiry = $state(true);
  let showLocation = $state(false);
  let showCutGuides = $state(true);

  let baseUrl = $state(typeof window !== 'undefined' ? window.location.origin : '');
  let itemToAddId = $state('');
  let qrSvgMap = $state({});

  let previewWrapEl = $state(null);
  let previewScale = $state(1);

  $effect(() => {
    const el = previewWrapEl;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateScale = () => {
      const style = window.getComputedStyle(el);
      const padX =
        (Number.parseFloat(style.paddingLeft) || 0) +
        (Number.parseFloat(style.paddingRight) || 0);
      const avail = Math.max(240, el.clientWidth - padX);
      // 210mm ≈ 794px at 96dpi
      previewScale = Math.min(1, avail / 794);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  });

  const activePreset = $derived(PRESETS.find((p) => p.id === presetId) || PRESETS[0]);
  const slotsPerPage = $derived(Math.max(1, cols * rows));

  function applyPreset(id) {
    presetId = id;
    const found = PRESETS.find((p) => p.id === id);
    if (!found) return;
    cols = found.cols;
    rows = found.rows;
    marginX = found.marginX;
    marginY = found.marginY;
    gapX = found.gapX;
    gapY = found.gapY;
  }

  function addItemToQueue(item, copies = 1) {
    if (!item) return;
    const exists = printQueue.find((q) => q.item.id === item.id);
    if (exists) {
      printQueue = printQueue.map((q) =>
        q.item.id === item.id ? { ...q, copies: q.copies + copies } : q
      );
    } else {
      printQueue = [...printQueue, { item, copies }];
    }
  }

  function handleAddSelected() {
    const found = items.find((i) => i.id === itemToAddId);
    if (found) {
      addItemToQueue(found, 1);
      itemToAddId = '';
    }
  }

  function addAllItems() {
    printQueue = items.map((item) => {
      const existing = printQueue.find((q) => q.item.id === item.id);
      return { item, copies: existing ? existing.copies : 1 };
    });
  }

  function updateCopies(itemId, value) {
    const num = Math.max(0, Number.parseInt(value, 10) || 0);
    if (num === 0) {
      printQueue = printQueue.filter((q) => q.item.id !== itemId);
    } else {
      printQueue = printQueue.map((q) => (q.item.id === itemId ? { ...q, copies: num } : q));
    }
  }

  function removeFromQueue(itemId) {
    printQueue = printQueue.filter((q) => q.item.id !== itemId);
  }

  // สร้าง SVG ของ QR Code ให้ทุกสินค้าในคิวเมื่อคิวหรือ baseUrl เปลี่ยน
  $effect(() => {
    const currentBase = baseUrl;
    const queueItems = printQueue.map((q) => q.item);
    let cancelled = false;

    async function renderAll() {
      const nextMap = {};
      for (const item of queueItems) {
        const url = buildItemUrl(item.sku, currentBase);
        nextMap[item.id] = await generateQrSvg(url, { margin: 0 });
      }
      if (!cancelled) {
        qrSvgMap = nextMap;
      }
    }

    renderAll();
    return () => {
      cancelled = true;
    };
  });

  // แตกคิวเป็นเซลล์และแบ่งเป็นแผ่น A4
  const pages = $derived.by(() => {
    const cells = [];
    const safeSkip = Math.max(0, Math.min(slotsPerPage - 1, Number.parseInt(skipSlots, 10) || 0));
    for (let i = 0; i < safeSkip; i++) {
      cells.push(null);
    }
    for (const entry of printQueue) {
      const count = Math.max(0, Number.parseInt(entry.copies, 10) || 0);
      for (let c = 0; c < count; c++) {
        cells.push(entry.item);
      }
    }

    if (cells.length === 0) return [];

    const chunked = [];
    for (let i = 0; i < cells.length; i += slotsPerPage) {
      const pageCells = cells.slice(i, i + slotsPerPage);
      while (pageCells.length < slotsPerPage) {
        pageCells.push(null);
      }
      chunked.push(pageCells);
    }
    return chunked;
  });

  const totalStickers = $derived(
    printQueue.reduce((sum, entry) => sum + (Number.parseInt(entry.copies, 10) || 0), 0)
  );
</script>

<div class="page-header no-print">
  <div>
    <h1 class="page-title">พิมพ์สติกเกอร์ QR Code (กระดาษ A4)</h1>
    <p class="page-subtitle">
      เลือกสินค้า ตั้งจำนวนดวง ปรับขนาดตารางให้ตรงกับกระดาษสติกเกอร์ A4 แล้วกดพิมพ์ได้ทันที
    </p>
  </div>
  <div class="print-cta-wrap">
    <button
      type="button"
      class="btn btn-primary print-cta-btn"
      disabled={totalStickers === 0}
      onclick={() => window.print()}
    >
      🖨️ พิมพ์สติกเกอร์ ({totalStickers} ดวง · {pages.length} แผ่น)
    </button>
  </div>
</div>

<div class="print-workspace">
  <!-- แผงตั้งค่า (ซ่อนเมื่อพิมพ์) -->
  <div class="controls-col no-print">
    <div class="card">
      <div class="card-header">
        <strong>1. รายการที่จะพิมพ์ ({totalStickers} ดวง)</strong>
        <div class="flex-row">
          <button type="button" class="btn btn-sm" onclick={addAllItems}>เพิ่มทุกสินค้า</button>
          {#if printQueue.length > 0}
            <button
              type="button"
              class="btn btn-ghost btn-sm text-danger"
              onclick={() => (printQueue = [])}
            >
              ล้างคิว
            </button>
          {/if}
        </div>
      </div>

      <div class="card-body">
        <div class="flex-row" style="margin-bottom: 0.9rem;">
          <select class="select" style="flex: 1;" bind:value={itemToAddId}>
            <option value="">-- เลือกสินค้าเพื่อเพิ่มในคิวพิมพ์ --</option>
            {#each items as item (item.id)}
              <option value={item.id}>{item.sku} — {item.name}</option>
            {/each}
          </select>
          <button type="button" class="btn" disabled={!itemToAddId} onclick={handleAddSelected}>
            + เพิ่ม
          </button>
        </div>

        {#if printQueue.length === 0}
          <div class="queue-empty">
            ยังไม่มีสินค้าในคิวพิมพ์ เลือกจากด้านบนหรือกดปุ่ม "เพิ่มทุกสินค้า"
          </div>
        {:else}
          <div class="queue-list">
            {#each printQueue as entry (entry.item.id)}
              <div class="queue-row">
                <div class="queue-info">
                  <div class="mono queue-sku">{entry.item.sku}</div>
                  <div class="queue-name">{entry.item.name}</div>
                </div>
                <div class="flex-row" style="gap: 0.35rem; flex-wrap: nowrap;">
                  <input
                    class="input mono copies-input"
                    type="number"
                    min="1"
                    max="200"
                    value={entry.copies}
                    oninput={(e) => updateCopies(entry.item.id, e.currentTarget.value)}
                    aria-label="จำนวนดวงของ {entry.item.name}"
                  />
                  <span class="text-muted" style="font-size: 0.8rem;">ดวง</span>
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    onclick={() => removeFromQueue(entry.item.id)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <strong>2. ตั้งค่ากระดาษสติกเกอร์ A4</strong>
      </div>
      <div class="card-body">
        <div style="margin-bottom: 0.85rem;">
          <label class="field-label" for="preset-select">ขนาดมาตรฐานกระดาษ A4</label>
          <select
            id="preset-select"
            class="select"
            value={presetId}
            onchange={(e) => applyPreset(e.currentTarget.value)}
          >
            {#each PRESETS as preset}
              <option value={preset.id}>{preset.label}</option>
            {/each}
          </select>
        </div>

        <div class="form-grid" style="margin-bottom: 0.85rem;">
          <div>
            <label class="field-label" for="cols-in">จำนวนคอลัมน์</label>
            <input id="cols-in" class="input mono" type="number" min="1" max="6" bind:value={cols} />
          </div>
          <div>
            <label class="field-label" for="rows-in">จำนวนแถว</label>
            <input id="rows-in" class="input mono" type="number" min="1" max="14" bind:value={rows} />
          </div>
          <div>
            <label class="field-label" for="mx-in">ขอบซ้าย-ขวา (mm)</label>
            <input id="mx-in" class="input mono" type="number" min="0" max="30" step="0.5" bind:value={marginX} />
          </div>
          <div>
            <label class="field-label" for="my-in">ขอบบน-ล่าง (mm)</label>
            <input id="my-in" class="input mono" type="number" min="0" max="30" step="0.5" bind:value={marginY} />
          </div>
          <div>
            <label class="field-label" for="gx-in">ระยะห่างคอลัมน์ (mm)</label>
            <input id="gx-in" class="input mono" type="number" min="0" max="15" step="0.5" bind:value={gapX} />
          </div>
          <div>
            <label class="field-label" for="gy-in">ระยะห่างแถว (mm)</label>
            <input id="gy-in" class="input mono" type="number" min="0" max="15" step="0.5" bind:value={gapY} />
          </div>
          <div class="form-full">
            <label class="field-label" for="skip-in">เว้นช่องว่างเริ่มต้น (กรณีใช้กระดาษแผ่นเดิมที่แกะไปแล้ว)</label>
            <input
              id="skip-in"
              class="input mono"
              type="number"
              min="0"
              max={slotsPerPage - 1}
              bind:value={skipSlots}
            />
          </div>
        </div>

        <div class="toggle-group">
          <label class="toggle-item">
            <input type="checkbox" bind:checked={showName} />
            <span>แสดงชื่อสินค้าบนสติกเกอร์</span>
          </label>
          <label class="toggle-item">
            <input type="checkbox" bind:checked={showExpiry} />
            <span>แสดงวันหมดอายุสินค้า (EXP)</span>
          </label>
          <label class="toggle-item">
            <input type="checkbox" bind:checked={showLocation} />
            <span>แสดงตำแหน่งเก็บ / หมวดหมู่</span>
          </label>
          <label class="toggle-item">
            <input type="checkbox" bind:checked={showCutGuides} />
            <span>แสดงเส้นประขอบตัด (ช่วยเล็งตอนพิมพ์บนกระดาษ A4 เต็มแผ่น)</span>
          </label>
        </div>

        <div style="margin-top: 0.9rem;">
          <label class="field-label" for="base-url-in">ลิงก์โดเมนเว็บที่ฝังใน QR Code</label>
          <input
            id="base-url-in"
            class="input mono"
            type="url"
            bind:value={baseUrl}
            placeholder="https://your-stock-app.vercel.app"
          />
          <div class="field-hint">
            แนะนำให้ใส่ URL เว็บจริง (หรือ IP เครื่องในวง Wi-Fi) เพื่อให้นำมือถือสแกนเปิดหน้าสินค้าได้ทันที
          </div>
        </div>

        <div class="print-tip">
          <strong>ทิปการพิมพ์ให้ตรงดวง:</strong> ตอนกดพิมพ์ในเบราว์เซอร์ ให้ตั้งค่า
          <code>Scale = 100%</code> (หรือ Actual Size) และปิด <code>Headers and footers</code>
        </div>
      </div>
    </div>
  </div>

  <!-- พื้นที่พรีวิวและพิมพ์จริง (A4 Sheets) -->
  <div class="print-preview-wrap" bind:this={previewWrapEl}>
    {#if pages.length === 0}
      <div class="card card-body empty-state no-print">
        <h3>ยังไม่มีสติกเกอร์สำหรับพรีวิว</h3>
        <p>เพิ่มสินค้าทางซ้ายมือเพื่อดูตัวอย่างแผ่น A4 จริงก่อนสั่งพิมพ์</p>
      </div>
    {:else}
      {#each pages as pageCells, pageIdx}
        <div class="sheet-label no-print">
          แผ่นที่ {pageIdx + 1} / {pages.length} (A4 · 210×297mm{previewScale < 0.99
            ? ` · ย่อพรีวิว ${Math.round(previewScale * 100)}%`
            : ''})
        </div>
        <div
          class="a4-scale-frame"
          style="width: calc(210mm * {previewScale}); height: calc(297mm * {previewScale});"
        >
          <div
            class="a4-sheet"
            style="transform: scale({previewScale}); transform-origin: top left;"
          >
            <div
              class="a4-grid"
              style="
                padding: {marginY}mm {marginX}mm;
                grid-template-columns: repeat({cols}, minmax(0, 1fr));
                grid-template-rows: repeat({rows}, minmax(0, 1fr));
                column-gap: {gapX}mm;
                row-gap: {gapY}mm;
              "
            >
              {#each pageCells as cellItem}
                <div class="sticker-cell" class:cut-guide={showCutGuides && Boolean(cellItem)}>
                  {#if cellItem}
                    <div class="sticker-qr">
                      {@html qrSvgMap[cellItem.id] || ''}
                    </div>
                    <div class="sticker-meta">
                      <div class="sticker-sku" style="font-size: {activePreset.skuPt}pt;">
                        {cellItem.sku}
                      </div>
                      {#if showName}
                        <div class="sticker-name" style="font-size: {activePreset.namePt}pt;">
                          {cellItem.name}
                        </div>
                      {/if}
                      {#if showExpiry && cellItem.expiry_date}
                        <div class="sticker-sub mono" style="font-size: {activePreset.subPt}pt;">
                          EXP: {formatShortDate(cellItem.expiry_date)}
                        </div>
                      {/if}
                      {#if showLocation && (cellItem.location || cellItem.category)}
                        <div class="sticker-sub" style="font-size: {activePreset.subPt}pt;">
                          {cellItem.location || cellItem.category}
                        </div>
                      {/if}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        </div>
      {/each}
    {/if}
  </div>
</div>

<style>
  .print-workspace {
    display: grid;
    grid-template-columns: 380px minmax(0, 1fr);
    gap: 1.25rem;
    align-items: start;
  }

  .controls-col {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .queue-empty {
    text-align: center;
    padding: 1.25rem 0.75rem;
    font-size: 0.86rem;
    color: var(--text-muted);
    background: var(--surface-subtle);
    border-radius: var(--radius-sm);
    border: 1px dashed var(--border-strong);
  }

  .queue-list {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    max-height: 290px;
    overflow-y: auto;
  }

  .queue-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface-subtle);
  }

  .queue-info {
    min-width: 0;
  }

  .queue-sku {
    font-size: 0.76rem;
    color: var(--primary);
    font-weight: 700;
  }

  .queue-name {
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .copies-input {
    width: 62px;
    padding: 0.3rem 0.4rem;
    text-align: center;
  }

  .toggle-group {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .toggle-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.88rem;
    cursor: pointer;
  }

  .print-tip {
    margin-top: 0.9rem;
    padding: 0.7rem 0.85rem;
    background: rgba(131, 215, 234, 0.24);
    border: 1px solid rgba(70, 136, 189, 0.32);
    border-radius: var(--radius-sm);
    font-size: 0.82rem;
    color: #304b8e;
  }

  .print-tip code {
    background: rgba(48, 75, 142, 0.12);
    color: #304b8e;
    padding: 0.05rem 0.32rem;
    border-radius: 4px;
    font-family: var(--font-mono);
  }

  .print-preview-wrap {
    background: rgba(48, 75, 142, 0.09);
    border: 1px solid rgba(48, 75, 142, 0.2);
    border-radius: var(--radius);
    padding: 1.25rem;
    overflow-x: auto;
  }

  .sheet-label {
    text-align: center;
    font-size: 0.82rem;
    font-weight: 700;
    color: #304b8e;
    margin-bottom: 0.5rem;
  }

  .a4-scale-frame {
    margin: 0 auto 1.25rem;
    overflow: hidden;
  }

  .a4-scale-frame :global(.a4-sheet) {
    margin: 0;
  }

  @media (max-width: 1080px) {
    .print-workspace {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 720px) {
    .print-cta-wrap,
    .print-cta-btn {
      width: 100%;
    }

    .print-preview-wrap {
      padding: 0.75rem;
    }

    .queue-row {
      flex-wrap: wrap;
    }
  }

  @media print {
    .print-workspace {
      display: block !important;
    }
  }
</style>
