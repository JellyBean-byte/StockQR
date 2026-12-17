<script>
  import QrCodeBox from '../components/QrCodeBox.svelte';
  import { buildItemUrl } from '../lib/qr.js';
  import { navigate } from '../lib/router.js';
  import { formatDate, formatDateTime, getExpiryInfo } from '../lib/format.js';
  import { getItemBySku } from '../lib/inventoryService.js';

  let { sku = '', onToast } = $props();

  let item = $state(null);
  let loading = $state(true);
  let notFound = $state(false);

  async function loadItemData(targetSku) {
    loading = true;
    notFound = false;
    try {
      const found = await getItemBySku(targetSku);
      if (!found) {
        item = null;
        notFound = true;
      } else {
        item = found;
      }
    } catch (err) {
      onToast?.(err.message || 'โหลดข้อมูลสินค้าไม่สำเร็จ', 'error');
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (sku) {
      loadItemData(sku);
    }
  });
</script>

<div class="back-row">
  <button type="button" class="btn btn-sm" onclick={() => navigate('/')}>
    ← กลับรายการสินค้า
  </button>
  <button type="button" class="btn btn-sm" onclick={() => navigate('/scan')}>
    📷 สแกนชิ้นถัดไป
  </button>
</div>

{#if loading}
  <div class="card card-body empty-state">กำลังโหลดข้อมูลสินค้ารหัส {sku}...</div>
{:else if notFound || !item}
  <div class="card card-body empty-state">
    <h3>ไม่พบสินค้ารหัส "{sku}"</h3>
    <p>รหัสนี้อาจยังไม่ได้เพิ่มในระบบ หรือถูกลบออกไปแล้ว</p>
    <button type="button" class="btn btn-primary" onclick={() => navigate('/scan')}>
      สแกน QR อื่น
    </button>
  </div>
{:else}
  {@const exp = getExpiryInfo(item.expiry_date)}

  <div class="detail-grid">
    <div class="card">
      <div class="card-header">
        <div class="flex-row">
          <span class="badge badge-primary mono">รหัส {item.sku}</span>
          <span class="badge badge-neutral">{item.category}</span>
        </div>
        {#if exp.status === 'expired'}
          <span class="badge badge-danger">{exp.label}</span>
        {:else if exp.status === 'soon'}
          <span class="badge badge-warning">{exp.label}</span>
        {:else if exp.status === 'ok'}
          <span class="badge badge-success">{exp.label}</span>
        {:else}
          <span class="badge badge-neutral">ไม่มีวันหมดอายุ</span>
        {/if}
      </div>

      <div class="card-body">
        <div class="readonly-banner">
          👁️ โหมดดูข้อมูลสินค้า (Read-only) — สำหรับตรวจสอบรายละเอียดจากการสแกน QR Code
        </div>

        <h1 class="detail-name">{item.name}</h1>

        <div class="info-grid">
          <div class="info-box">
            <div class="info-label">รหัสสินค้า</div>
            <div class="info-val mono">{item.sku}</div>
          </div>

          <div class="info-box">
            <div class="info-label">หมวดหมู่</div>
            <div class="info-val">{item.category}</div>
          </div>

          <div class="info-box">
            <div class="info-label">วันที่เพิ่มสินค้า</div>
            <div class="info-val">{formatDate(item.added_date)}</div>
          </div>

          <div
            class="info-box"
            class:box-danger={exp.status === 'expired'}
            class:box-warning={exp.status === 'soon'}
          >
            <div class="info-label">วันหมดอายุสินค้า</div>
            <div class="info-val">
              {item.expiry_date ? formatDate(item.expiry_date) : 'ไม่ระบุ'}
            </div>
            {#if item.expiry_date}
              <div class="info-sub">{exp.label}</div>
            {/if}
          </div>

          <div class="info-box info-full">
            <div class="info-label">ตำแหน่งจัดเก็บ / ชั้นวาง</div>
            <div class="info-val">{item.location || '-'}</div>
          </div>

          <div class="info-box info-full">
            <div class="info-label">หมายเหตุ</div>
            <div class="info-val note-text">{item.note || '-'}</div>
          </div>
        </div>

        <div class="meta-footer">
          อัปเดตข้อมูลล่าสุด: {formatDateTime(item.updated_at)}
        </div>
      </div>
    </div>

    <div class="card card-body qr-card">
      <h3 style="margin: 0;">QR Code ประจำชิ้นนี้</h3>
      <QrCodeBox
        text={buildItemUrl(item.sku)}
        size={200}
        downloadable={true}
        filename={`QR-${item.sku}.png`}
      />
      <div class="qr-link-text mono">{buildItemUrl(item.sku)}</div>
    </div>
  </div>
{/if}

<style>
  .back-row {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) minmax(260px, 0.9fr);
    gap: 1.15rem;
    align-items: start;
  }

  .readonly-banner {
    background: rgba(131, 215, 234, 0.22);
    border: 1px solid rgba(70, 136, 189, 0.28);
    color: #304b8e;
    font-size: 0.85rem;
    font-weight: 500;
    padding: 0.6rem 0.9rem;
    border-radius: var(--radius-sm);
    margin-bottom: 1rem;
  }

  .detail-name {
    margin: 0 0 1.1rem;
    font-size: 1.55rem;
    line-height: 1.3;
    color: #304b8e;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .info-box {
    background: #f9f9f1;
    border: 1px solid rgba(48, 75, 142, 0.15);
    border-left: 4px solid #4688bd;
    border-radius: var(--radius-sm);
    padding: 0.85rem 1rem;
  }

  .info-box.box-danger {
    background: var(--danger-soft);
    border-color: #fecaca;
    border-left-color: var(--danger);
  }

  .info-box.box-warning {
    background: var(--warning-soft);
    border-color: #fde68a;
    border-left-color: var(--warning);
  }

  .info-full {
    grid-column: 1 / -1;
  }

  .info-label {
    font-size: 0.8rem;
    color: var(--text-muted);
    font-weight: 600;
    margin-bottom: 0.25rem;
  }

  .info-val {
    font-size: 1.05rem;
    font-weight: 700;
    color: var(--text);
  }

  .info-sub {
    font-size: 0.82rem;
    color: var(--text-muted);
    margin-top: 0.2rem;
  }

  .box-danger .info-val,
  .box-danger .info-sub {
    color: #b91c1c;
  }

  .box-warning .info-val,
  .box-warning .info-sub {
    color: #b45309;
  }

  .note-text {
    font-weight: 500;
    white-space: pre-wrap;
  }

  .meta-footer {
    margin-top: 1rem;
    font-size: 0.8rem;
    color: var(--text-muted);
    text-align: right;
  }

  .qr-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.8rem;
    text-align: center;
  }

  .qr-link-text {
    font-size: 0.75rem;
    color: var(--text-muted);
    word-break: break-all;
    background: var(--surface-subtle);
    padding: 0.45rem 0.65rem;
    border-radius: 6px;
    width: 100%;
  }

  @media (max-width: 820px) {
    .detail-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 520px) {
    .back-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }

    .detail-name {
      font-size: 1.32rem;
    }

    .info-grid {
      grid-template-columns: 1fr;
      gap: 0.65rem;
    }

    .info-box {
      padding: 0.75rem 0.9rem;
    }
  }
</style>
