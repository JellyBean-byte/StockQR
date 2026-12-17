<script>
  import ItemFormModal from '../components/ItemFormModal.svelte';
  import QrCodeBox from '../components/QrCodeBox.svelte';
  import { buildItemUrl } from '../lib/qr.js';
  import { formatDate, getExpiryInfo } from '../lib/format.js';
  import { navigate } from '../lib/router.js';
  import { createItem, updateItem, deleteItem } from '../lib/inventoryService.js';

  let {
    items = [],
    loading = false,
    onRefresh,
    onSendToPrint,
    onToast
  } = $props();

  let search = $state('');
  let selectedCategory = $state('ALL');
  let expiryFilter = $state('ALL'); // 'ALL' | 'soon' | 'expired'
  let selectedIds = $state(new Set());

  let modalOpen = $state(false);
  let editingItem = $state(null);
  let qrPreviewItem = $state(null);

  const categories = $derived(
    Array.from(new Set(items.map((item) => item.category || 'ทั่วไป'))).sort()
  );

  const expiredCount = $derived(
    items.filter((item) => getExpiryInfo(item.expiry_date).status === 'expired').length
  );

  const expiringSoonCount = $derived(
    items.filter((item) => getExpiryInfo(item.expiry_date).status === 'soon').length
  );

  const filteredItems = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (expiryFilter !== 'ALL') {
        const expStatus = getExpiryInfo(item.expiry_date).status;
        if (expStatus !== expiryFilter) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q)
      );
    });
  });

  const allFilteredSelected = $derived(
    filteredItems.length > 0 && filteredItems.every((item) => selectedIds.has(item.id))
  );

  function toggleSelect(id) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedIds = next;
  }

  function toggleSelectAll() {
    const next = new Set(selectedIds);
    if (allFilteredSelected) {
      filteredItems.forEach((item) => next.delete(item.id));
    } else {
      filteredItems.forEach((item) => next.add(item.id));
    }
    selectedIds = next;
  }

  function openCreateModal() {
    editingItem = null;
    modalOpen = true;
  }

  function openEditModal(item) {
    editingItem = item;
    modalOpen = true;
  }

  async function handleSaveItem(payload) {
    if (editingItem) {
      await updateItem(editingItem.id, payload);
      onToast?.(`อัปเดตสินค้ารหัส ${payload.sku} แล้ว`, 'success');
    } else {
      await createItem(payload);
      onToast?.(`เพิ่มสินค้ารหัส ${payload.sku} เรียบร้อย`, 'success');
    }
    modalOpen = false;
    editingItem = null;
    await onRefresh?.();
  }

  async function handleDelete(item) {
    if (!confirm(`ต้องการลบสินค้า "${item.name}" (รหัส ${item.sku}) ใช่หรือไม่?`)) return;
    try {
      await deleteItem(item.id);
      const next = new Set(selectedIds);
      next.delete(item.id);
      selectedIds = next;
      onToast?.(`ลบสินค้ารหัส ${item.sku} แล้ว`, 'success');
      await onRefresh?.();
    } catch (err) {
      onToast?.(err.message || 'ลบสินค้าไม่สำเร็จ', 'error');
    }
  }

  function handlePrintSelected() {
    const chosen = items.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) return;
    onSendToPrint?.(chosen);
  }
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">รายการสินค้าคงคลัง</h1>
    <p class="page-subtitle">จัดการข้อมูลสินค้า วันที่เพิ่ม-วันหมดอายุ และเลือกพิมพ์สติกเกอร์ QR Code</p>
  </div>
  <div class="header-actions">
    <button type="button" class="btn" onclick={() => navigate('/scan')}>
      📷 สแกนดูข้อมูล
    </button>
    <button type="button" class="btn btn-primary" onclick={openCreateModal}>
      + เพิ่มสินค้าใหม่
    </button>
  </div>
</div>

<div class="stats-grid">
  <div class="stat-card">
    <div class="stat-label">สินค้าทั้งหมด (QR)</div>
    <div class="stat-value mono">{items.length}</div>
  </div>
  <div class="stat-card">
    <div class="stat-label">หมวดหมู่สินค้า</div>
    <div class="stat-value mono">{categories.length}</div>
  </div>
  <div class="stat-card">
    <div class="stat-label">ใกล้หมดอายุ (≤ 30 วัน)</div>
    <div class="stat-value mono" style={expiringSoonCount > 0 ? 'color: var(--warning);' : ''}>
      {expiringSoonCount}
    </div>
  </div>
  <div class="stat-card" class:danger={expiredCount > 0}>
    <div class="stat-label">หมดอายุแล้ว</div>
    <div class="stat-value mono">{expiredCount}</div>
  </div>
</div>

<div class="card">
  <div class="card-header">
    <div class="filter-bar">
      <input
        class="input search-input"
        type="search"
        bind:value={search}
        placeholder="ค้นหารหัสเลข, ชื่อสินค้า, ตำแหน่งเก็บ..."
      />

      <select class="select cat-select" bind:value={selectedCategory}>
        <option value="ALL">ทุกหมวดหมู่</option>
        {#each categories as cat}
          <option value={cat}>{cat}</option>
        {/each}
      </select>

      <select class="select cat-select" bind:value={expiryFilter}>
        <option value="ALL">ทุกสถานะวันหมดอายุ</option>
        <option value="soon">ใกล้หมดอายุ ({expiringSoonCount})</option>
        <option value="expired">หมดอายุแล้ว ({expiredCount})</option>
      </select>
    </div>

    {#if selectedIds.size > 0}
      <div class="flex-row">
        <span class="badge badge-primary">เลือกไว้ {selectedIds.size} ชิ้น</span>
        <button type="button" class="btn btn-primary btn-sm" onclick={handlePrintSelected}>
          🖨️ พิมพ์สติกเกอร์ QR
        </button>
        <button type="button" class="btn btn-ghost btn-sm" onclick={() => (selectedIds = new Set())}>
          ล้างที่เลือก
        </button>
      </div>
    {/if}
  </div>

  {#if loading}
    <div class="empty-state">กำลังโหลดข้อมูลสินค้า...</div>
  {:else if filteredItems.length === 0}
    <div class="empty-state">
      <h3>ไม่พบรายการสินค้า</h3>
      <p>ลองเปลี่ยนคำค้นหา หรือกดปุ่ม "เพิ่มสินค้าใหม่" เพื่อเริ่มต้น</p>
    </div>
  {:else}
    <!-- Desktop / Tablet Table View -->
    <div class="table-wrap desktop-table-view">
      <table class="data-table">
        <thead>
          <tr>
            <th style="width: 38px;">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onchange={toggleSelectAll}
                aria-label="เลือกทั้งหมด"
              />
            </th>
            <th>รหัสสินค้า</th>
            <th>สินค้า / ตำแหน่ง</th>
            <th>หมวดหมู่</th>
            <th>วันที่เพิ่ม</th>
            <th>วันหมดอายุ</th>
            <th>สถานะ</th>
            <th style="text-align: right;">จัดการ</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredItems as item (item.id)}
            {@const exp = getExpiryInfo(item.expiry_date)}
            <tr>
              <td>
                <input
                  type="checkbox"
                  checked={selectedIds.has(item.id)}
                  onchange={() => toggleSelect(item.id)}
                  aria-label="เลือก {item.name}"
                />
              </td>
              <td>
                <button
                  type="button"
                  class="sku-link mono"
                  onclick={() => navigate(`/item/${encodeURIComponent(item.sku)}`)}
                >
                  {item.sku}
                </button>
              </td>
              <td>
                <button
                  type="button"
                  class="item-name-btn"
                  onclick={() => navigate(`/item/${encodeURIComponent(item.sku)}`)}
                >
                  {item.name}
                </button>
                {#if item.location || item.note}
                  <div class="item-sub">
                    {#if item.location}📍 {item.location}{/if}
                    {#if item.location && item.note} · {/if}
                    {#if item.note}{item.note}{/if}
                  </div>
                {/if}
              </td>
              <td>
                <span class="badge badge-neutral">{item.category}</span>
              </td>
              <td class="date-cell">
                {formatDate(item.added_date)}
              </td>
              <td class="date-cell" class:text-danger={exp.status === 'expired'}>
                {item.expiry_date ? formatDate(item.expiry_date) : '-'}
              </td>
              <td>
                {#if exp.status === 'expired'}
                  <span class="badge badge-danger">{exp.label}</span>
                {:else if exp.status === 'soon'}
                  <span class="badge badge-warning">{exp.label}</span>
                {:else if exp.status === 'ok'}
                  <span class="badge badge-success">ปกติ</span>
                {:else}
                  <span class="badge badge-neutral">ไม่มีวันหมดอายุ</span>
                {/if}
              </td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm"
                    onclick={() => (qrPreviewItem = item)}
                    title="ดู QR Code"
                  >
                    QR
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    onclick={() => onSendToPrint?.([item])}
                    title="ส่งไปหน้าพิมพ์สติกเกอร์ A4"
                  >
                    พิมพ์
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-ghost"
                    onclick={() => openEditModal(item)}
                    title="แก้ไขสินค้า"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-ghost text-danger"
                    onclick={() => handleDelete(item)}
                    title="ลบสินค้า"
                  >
                    ลบ
                  </button>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <!-- Mobile Card List View -->
    <div class="mobile-card-list">
      <div class="mobile-select-bar">
        <label class="mobile-select-all">
          <input
            type="checkbox"
            checked={allFilteredSelected}
            onchange={toggleSelectAll}
          />
          <span>เลือกทั้งหมด ({filteredItems.length} ชิ้น)</span>
        </label>
      </div>

      {#each filteredItems as item (item.id)}
        {@const exp = getExpiryInfo(item.expiry_date)}
        <article class="mobile-item-card" class:selected={selectedIds.has(item.id)}>
          <div class="mobile-card-top">
            <div class="mobile-card-check">
              <input
                type="checkbox"
                checked={selectedIds.has(item.id)}
                onchange={() => toggleSelect(item.id)}
                aria-label="เลือก {item.name}"
              />
              <button
                type="button"
                class="sku-link mono"
                onclick={() => navigate(`/item/${encodeURIComponent(item.sku)}`)}
              >
                {item.sku}
              </button>
            </div>

            {#if exp.status === 'expired'}
              <span class="badge badge-danger">{exp.label}</span>
            {:else if exp.status === 'soon'}
              <span class="badge badge-warning">{exp.label}</span>
            {:else if exp.status === 'ok'}
              <span class="badge badge-success">ปกติ</span>
            {:else}
              <span class="badge badge-neutral">ไม่มีวันหมดอายุ</span>
            {/if}
          </div>

          <button
            type="button"
            class="mobile-item-title"
            onclick={() => navigate(`/item/${encodeURIComponent(item.sku)}`)}
          >
            {item.name}
          </button>

          <div class="mobile-card-meta">
            <span class="badge badge-neutral">{item.category}</span>
            {#if item.location}
              <span class="mobile-meta-pill">📍 {item.location}</span>
            {/if}
          </div>

          <div class="mobile-dates-grid">
            <div>
              <span class="mobile-date-label">วันที่เพิ่ม</span>
              <strong>{formatDate(item.added_date)}</strong>
            </div>
            <div>
              <span class="mobile-date-label">วันหมดอายุ</span>
              <strong class:text-danger={exp.status === 'expired'}>
                {item.expiry_date ? formatDate(item.expiry_date) : '-'}
              </strong>
            </div>
          </div>

          {#if item.note}
            <div class="mobile-note">📝 {item.note}</div>
          {/if}

          <div class="mobile-card-actions">
            <button type="button" class="btn btn-sm" onclick={() => (qrPreviewItem = item)}>
              QR
            </button>
            <button type="button" class="btn btn-sm" onclick={() => onSendToPrint?.([item])}>
              🖨️ พิมพ์
            </button>
            <button type="button" class="btn btn-sm" onclick={() => openEditModal(item)}>
              แก้ไข
            </button>
            <button
              type="button"
              class="btn btn-sm btn-ghost text-danger"
              onclick={() => handleDelete(item)}
            >
              ลบ
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>

{#if modalOpen}
  <ItemFormModal
    item={editingItem}
    {categories}
    onSave={handleSaveItem}
    onClose={() => {
      modalOpen = false;
      editingItem = null;
    }}
  />
{/if}

{#if qrPreviewItem}
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={(e) => e.target === e.currentTarget && (qrPreviewItem = null)}
  >
    <div class="modal-panel qr-modal">
      <div class="modal-header">
        <h2 class="modal-title">QR Code — {qrPreviewItem.sku}</h2>
        <button type="button" class="btn btn-ghost btn-sm" onclick={() => (qrPreviewItem = null)}>
          ✕
        </button>
      </div>
      <div class="modal-body qr-modal-body">
        <div class="qr-item-title">{qrPreviewItem.name}</div>
        <QrCodeBox
          text={buildItemUrl(qrPreviewItem.sku)}
          size={210}
          downloadable={true}
          filename={`QR-${qrPreviewItem.sku}.png`}
        />
        <div class="qr-url mono">{buildItemUrl(qrPreviewItem.sku)}</div>
        <div class="flex-row" style="justify-content: center; margin-top: 0.5rem;">
          <button
            type="button"
            class="btn"
            onclick={() => {
              const target = qrPreviewItem;
              qrPreviewItem = null;
              navigate(`/item/${encodeURIComponent(target.sku)}`);
            }}
          >
            ดูหน้าข้อมูลสินค้า
          </button>
          <button
            type="button"
            class="btn btn-primary"
            onclick={() => {
              const target = qrPreviewItem;
              qrPreviewItem = null;
              onSendToPrint?.([target]);
            }}
          >
            🖨️ พิมพ์สติกเกอร์ A4
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .filter-bar {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    flex: 1;
  }

  .search-input {
    max-width: 280px;
    min-width: 190px;
  }

  .cat-select {
    width: auto;
    min-width: 165px;
  }

  .mobile-card-list {
    display: none;
  }

  .sku-link {
    background: rgba(131, 215, 234, 0.3);
    color: #304b8e;
    border: 1px solid rgba(70, 136, 189, 0.25);
    padding: 0.24rem 0.6rem;
    border-radius: 7px;
    font-weight: 700;
    font-size: 0.85rem;
    cursor: pointer;
    transition: all 0.14s ease;
  }

  .sku-link:hover {
    background: #4688bd;
    border-color: #4688bd;
    color: #ffffff;
  }

  .item-name-btn {
    background: none;
    border: none;
    padding: 0;
    text-align: left;
    font-weight: 600;
    color: var(--text);
    cursor: pointer;
    font-size: 0.95rem;
  }

  .item-name-btn:hover {
    color: var(--primary);
    text-decoration: underline;
  }

  .item-sub {
    font-size: 0.8rem;
    color: var(--text-muted);
    margin-top: 0.15rem;
  }

  .date-cell {
    white-space: nowrap;
    font-size: 0.88rem;
  }

  .row-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.25rem;
  }

  .qr-modal {
    max-width: 420px;
  }

  .qr-modal-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.9rem;
    text-align: center;
  }

  .qr-item-title {
    font-weight: 600;
    font-size: 1.05rem;
  }

  .qr-url {
    font-size: 0.76rem;
    color: var(--text-muted);
    word-break: break-all;
    background: var(--surface-subtle);
    padding: 0.4rem 0.65rem;
    border-radius: 6px;
    width: 100%;
  }

  @media (max-width: 768px) {
    .header-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
    }

    .filter-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
      gap: 0.55rem;
    }

    .search-input {
      grid-column: 1 / -1;
      max-width: none;
      min-width: 0;
    }

    .cat-select {
      width: 100%;
      min-width: 0;
    }

    .desktop-table-view {
      display: none;
    }

    .mobile-card-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.85rem;
      background: #f8fafc;
    }

    .mobile-select-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.25rem 0.15rem;
    }

    .mobile-select-all {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.86rem;
      font-weight: 600;
      color: var(--palette-navy);
      cursor: pointer;
    }

    .mobile-item-card {
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 0.9rem;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      box-shadow: 0 2px 6px rgba(48, 75, 142, 0.05);
    }

    .mobile-item-card.selected {
      border-color: var(--palette-ocean);
      box-shadow: 0 0 0 2px rgba(131, 215, 234, 0.45);
    }

    .mobile-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .mobile-card-check {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .mobile-item-title {
      background: none;
      border: none;
      padding: 0;
      text-align: left;
      font-size: 1.02rem;
      font-weight: 700;
      color: var(--palette-navy);
      line-height: 1.35;
      cursor: pointer;
    }

    .mobile-card-meta {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }

    .mobile-meta-pill {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .mobile-dates-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
      background: #f9f9f1;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.55rem 0.7rem;
      font-size: 0.84rem;
    }

    .mobile-date-label {
      display: block;
      font-size: 0.72rem;
      color: var(--text-muted);
    }

    .mobile-note {
      font-size: 0.82rem;
      color: var(--text-muted);
      line-height: 1.35;
    }

    .mobile-card-actions {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.4rem;
      padding-top: 0.25rem;
      border-top: 1px solid var(--border);
    }

    .mobile-card-actions .btn {
      padding: 0.4rem 0.3rem;
      font-size: 0.8rem;
    }
  }
</style>
