<script>
  import { onMount } from 'svelte';
  import { route, navigate } from './lib/router.js';
  import { isSupabaseConfigured } from './lib/supabase.js';
  import { listItems, resetDemoData } from './lib/inventoryService.js';

  import InventoryPage from './pages/InventoryPage.svelte';
  import ItemDetailPage from './pages/ItemDetailPage.svelte';
  import ScanPage from './pages/ScanPage.svelte';
  import PrintStickersPage from './pages/PrintStickersPage.svelte';

  let items = $state([]);
  let loading = $state(true);
  let printQueue = $state([]);

  let toast = $state(null);
  let toastTimer = null;

  function showToast(message, type = 'info') {
    toast = { message, type };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = null;
    }, 3200);
  }

  async function refreshItems() {
    try {
      items = await listItems();
      const byId = new Map(items.map((i) => [i.id, i]));
      printQueue = printQueue
        .filter((entry) => byId.has(entry.item.id))
        .map((entry) => ({ ...entry, item: byId.get(entry.item.id) }));
    } catch (err) {
      showToast(err.message || 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้', 'error');
    } finally {
      loading = false;
    }
  }

  onMount(refreshItems);

  function handleSendToPrint(selectedItems) {
    const nextQueue = [...printQueue];
    for (const item of selectedItems) {
      const idx = nextQueue.findIndex((q) => q.item.id === item.id);
      if (idx >= 0) {
        nextQueue[idx] = { ...nextQueue[idx], item };
      } else {
        nextQueue.push({ item, copies: 1 });
      }
    }
    printQueue = nextQueue;
    navigate('/print');
  }

  async function handleResetDemo() {
    if (!confirm('รีเซ็ตข้อมูลทดลองกลับเป็นค่าเริ่มต้นใช่หรือไม่?')) return;
    resetDemoData();
    printQueue = [];
    await refreshItems();
    showToast('รีเซ็ตข้อมูลทดลองแล้ว', 'success');
  }

  const totalPrintCopies = $derived(
    printQueue.reduce((sum, entry) => sum + (Number.parseInt(entry.copies, 10) || 0), 0)
  );
</script>

<div class="app-shell">
  <header class="topbar no-print">
    <div class="topbar-inner">
      <button type="button" class="brand" onclick={() => navigate('/')}>
        <img src="/favicon.svg" alt="StockQR" class="brand-mark" width="36" height="36" />
        <span>StockQR</span>
      </button>

      <nav class="nav-links" aria-label="เมนูหลัก">
        <button
          type="button"
          class="nav-btn"
          class:active={$route.page === 'inventory' || $route.page === 'item'}
          onclick={() => navigate('/')}
        >
          📦 รายการสินค้า
        </button>
        <button
          type="button"
          class="nav-btn"
          class:active={$route.page === 'scan'}
          onclick={() => navigate('/scan')}
        >
          📷 สแกนดูข้อมูล
        </button>
        <button
          type="button"
          class="nav-btn"
          class:active={$route.page === 'print'}
          onclick={() => navigate('/print')}
        >
          🖨️ พิมพ์สติกเกอร์ A4
          {#if totalPrintCopies > 0}
            <span class="nav-badge">{totalPrintCopies}</span>
          {/if}
        </button>
      </nav>

      <button
        type="button"
        class="topbar-mobile-action"
        onclick={() => navigate('/scan')}
      >
        📷 สแกน QR
      </button>
    </div>
  </header>

  {#if !isSupabaseConfigured}
    <div class="mode-banner no-print">
      <div class="mode-banner-inner">
        <span>
          <strong>โหมดทดลอง (LocalStorage):</strong> ข้อมูลเก็บในเครื่องเบราว์เซอร์ชั่วคราว —
          ใส่ค่า <code>VITE_SUPABASE_URL</code> และ <code>VITE_SUPABASE_ANON_KEY</code> ในไฟล์
          <code>.env</code> เพื่อเชื่อมต่อ Supabase จริง
        </span>
        <button type="button" class="btn btn-sm" onclick={handleResetDemo}>
          รีเซ็ตข้อมูลตัวอย่าง
        </button>
      </div>
    </div>
  {/if}

  <main class="main-container">
    {#if $route.page === 'inventory'}
      <InventoryPage
        {items}
        {loading}
        onRefresh={refreshItems}
        onSendToPrint={handleSendToPrint}
        onToast={showToast}
      />
    {:else if $route.page === 'item'}
      <ItemDetailPage sku={$route.sku} onToast={showToast} />
    {:else if $route.page === 'scan'}
      <ScanPage totalItems={items.length} onToast={showToast} />
    {:else if $route.page === 'print'}
      <PrintStickersPage {items} bind:printQueue />
    {/if}
  </main>

  {#if toast}
    <div class="toast no-print {toast.type}" role="status">
      <span>{toast.message}</span>
    </div>
  {/if}

  <nav class="mobile-bottom-nav no-print" aria-label="เมนูมือถือ">
    <button
      type="button"
      class="mobile-tab"
      class:active={$route.page === 'inventory' || $route.page === 'item'}
      onclick={() => navigate('/')}
    >
      <span class="mobile-tab-icon">📦</span>
      <span>สินค้า</span>
    </button>
    <button
      type="button"
      class="mobile-tab"
      class:active={$route.page === 'scan'}
      onclick={() => navigate('/scan')}
    >
      <span class="mobile-tab-icon">📷</span>
      <span>สแกน QR</span>
    </button>
    <button
      type="button"
      class="mobile-tab"
      class:active={$route.page === 'print'}
      onclick={() => navigate('/print')}
    >
      <span class="mobile-tab-icon">🖨️</span>
      <span>พิมพ์ A4</span>
      {#if totalPrintCopies > 0}
        <span class="mobile-tab-badge">{totalPrintCopies}</span>
      {/if}
    </button>
  </nav>
</div>
