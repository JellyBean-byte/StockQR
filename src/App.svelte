<script>
  import { onMount } from 'svelte';
  import { route, navigate } from './lib/router.js';
  import { isSupabaseConfigured } from './lib/supabase.js';
  import { listItems, resetDemoData } from './lib/inventoryService.js';

  import InventoryPage from './pages/InventoryPage.svelte';
  import ItemDetailPage from './pages/ItemDetailPage.svelte';
  import ScanPage from './pages/ScanPage.svelte';

  let items = $state([]);
  let loading = $state(true);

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
    } catch (err) {
      showToast(err.message || 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้', 'error');
    } finally {
      loading = false;
    }
  }

  onMount(refreshItems);

  async function handleResetDemo() {
    if (!confirm('รีเซ็ตข้อมูลทดลองกลับเป็นค่าเริ่มต้นใช่หรือไม่?')) return;
    resetDemoData();
    await refreshItems();
    showToast('รีเซ็ตข้อมูลทดลองแล้ว', 'success');
  }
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
        onToast={showToast}
      />
    {:else if $route.page === 'item'}
      <ItemDetailPage sku={$route.sku} onToast={showToast} />
    {:else if $route.page === 'scan'}
      <ScanPage totalItems={items.length} onToast={showToast} />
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
  </nav>
</div>
