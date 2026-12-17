<script>
  import { onDestroy } from 'svelte';
  import { parseScannedCode } from '../lib/qr.js';
  import { formatDate, formatDateTime, getExpiryInfo, playBeep } from '../lib/format.js';
  import { navigate } from '../lib/router.js';
  import { getItemBySku } from '../lib/inventoryService.js';

  let { totalItems = 0, onToast } = $props();

  let manualInput = $state('');
  let cameraActive = $state(false);
  let cameraError = $state('');
  let cameraHint = $state('');
  let startingCamera = $state(false);
  let cameras = $state([]);
  let selectedCameraId = $state('');
  let scanningImage = $state(false);

  let lastScannedText = $state('');
  let lastScanTimestamp = 0;

  let currentItem = $state(null);
  let notFoundSku = $state('');
  let checkedRows = $state([]);

  let scannerInstance = null;
  let fileInputEl = null;

  function formatCameraError(err) {
    const name = err?.name || '';
    const rawMsg = typeof err === 'string' ? err : err?.message || '';
    const lower = `${name} ${rawMsg}`.toLowerCase();

    if (lower.includes('notallowed') || lower.includes('permission denied') || lower.includes('dismissed')) {
      return {
        error: 'เบราว์เซอร์ไม่ได้รับสิทธิ์ใช้งานกล้อง (Permission Denied)',
        hint: 'กดไอคอนรูปกุญแจหรือตัวปรับตั้งค่าด้านซ้ายของช่อง URL ด้านบน → เปลี่ยน Camera เป็น "Allow / อนุญาต" แล้วรีเฟรชหน้านี้'
      };
    }
    if (lower.includes('notfound') || lower.includes('no camera') || lower.includes('devices not found')) {
      return {
        error: 'ไม่พบกล้องบนอุปกรณ์นี้',
        hint: 'ตรวจสอบว่าต่อเว็บแคมเรียบร้อย หรือใช้ปุ่ม "เลือกรูป / ถ่ายภาพ QR" หรือพิมพ์รหัสสินค้าแทนได้ครับ'
      };
    }
    if (lower.includes('notreadable') || lower.includes('in use') || lower.includes('could not start video')) {
      return {
        error: 'ไม่สามารถเปิดกล้องได้ เนื่องจากกล้องอาจถูกใช้งานโดยโปรแกรมหรือแท็บอื่นอยู่',
        hint: 'ลองปิดโปรแกรมที่ใช้กล้อง (เช่น Zoom, Meet, OBS หรือแท็บอื่น) แล้วกดเปิดกล้องอีกครั้ง'
      };
    }
    return {
      error: rawMsg || 'ไม่สามารถเปิดกล้องได้',
      hint: 'ตรวจสอบสิทธิ์กล้องของเบราว์เซอร์ หรือใช้ปุ่ม "เลือกรูป / ถ่ายภาพ QR" ด้านล่างแทนได้'
    };
  }

  async function startCamera(preferredCameraId = '') {
    if (startingCamera) return;
    cameraError = '';
    cameraHint = '';

    // ตรวจสอบว่าเป็น HTTPS หรือ localhost หรือไม่ (ถ้าเปิดผ่าน IP แบบ http://192.168.x.x เบราว์เซอร์จะไม่ขึ้น popup ขอสิทธิ์กล้อง)
    if (typeof window !== 'undefined' && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)) {
      cameraError = `เบราว์เซอร์ปิดกั้นการใช้กล้องบนที่อยู่ "${window.location.origin}"`;
      cameraHint =
        'การเปิดกล้องสดจำเป็นต้องเข้าเว็บผ่าน http://localhost:5173 (บนคอมเครื่องนี้) หรือผ่าน HTTPS (เช่น Deploy ขึ้น Vercel/Netlify) — แต่คุณยังสามารถกดปุ่ม "ถ่ายรูป / เลือกรูป QR" ด้านล่างเพื่อสแกนได้ทันทีครับ';
      return;
    }

    startingCamera = true;
    try {
      if (cameraActive) {
        await stopCamera();
      }

      // 1) ขอสิทธิ์กล้องจากเบราว์เซอร์โดยตรงก่อน เพื่อให้ Popup ขอสิทธิ์เด้งขึ้นมาแน่นอน (รองรับทั้งเว็บแคม PC และกล้องหลังมือถือ)
      let probeStream = null;
      try {
        const constraints = preferredCameraId
          ? { video: { deviceId: { exact: preferredCameraId } } }
          : { video: { facingMode: { ideal: 'environment' } } };
        probeStream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstErr) {
        // Fallback กรณีอุปกรณ์บางรุ่นไม่รองรับ facingMode
        if (!preferredCameraId && firstErr?.name === 'OverconstrainedError') {
          probeStream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw firstErr;
        }
      } finally {
        if (probeStream) {
          probeStream.getTracks().forEach((track) => track.stop());
        }
      }

      // 2) โหลดไลบรารีและดึงรายชื่อกล้องที่มี
      const { Html5Qrcode } = await import('html5-qrcode');
      const available = await Html5Qrcode.getCameras();
      cameras = available || [];

      if (cameras.length === 0) {
        throw new Error('NotFoundError: No camera found');
      }

      // เลือกกล้องหลังอัตโนมัติถ้ามี (สำหรับมือถือ) ไม่งั้นใช้กล้องแรก (เว็บแคม)
      let targetId = preferredCameraId || selectedCameraId;
      if (!targetId || !cameras.some((c) => c.id === targetId)) {
        const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label || ''));
        targetId = backCam ? backCam.id : cameras[0].id;
      }
      selectedCameraId = targetId;

      scannerInstance = new Html5Qrcode('qr-reader-region');
      await scannerInstance.start(
        targetId,
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(150, Math.min(240, Math.floor(minEdge * 0.72)));
            return { width: size, height: size };
          }
        },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScannedText && now - lastScanTimestamp < 1600) {
            return;
          }
          lastScannedText = decodedText;
          lastScanTimestamp = now;
          handleScanCode(decodedText);
        },
        () => {
          // frame without QR
        }
      );
      cameraActive = true;
    } catch (err) {
      const formatted = formatCameraError(err);
      cameraError = formatted.error;
      cameraHint = formatted.hint;
      if (scannerInstance) {
        try {
          await scannerInstance.clear();
        } catch {
          // ignore
        }
        scannerInstance = null;
      }
      cameraActive = false;
    } finally {
      startingCamera = false;
    }
  }

  async function stopCamera() {
    if (!scannerInstance) {
      cameraActive = false;
      return;
    }
    try {
      if (cameraActive) {
        await scannerInstance.stop();
      }
      await scannerInstance.clear();
    } catch {
      // ignore
    } finally {
      scannerInstance = null;
      cameraActive = false;
    }
  }

  async function handleCameraChange(event) {
    const nextId = event.currentTarget.value;
    selectedCameraId = nextId;
    if (cameraActive) {
      await startCamera(nextId);
    }
  }

  async function handleImageUpload(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    cameraError = '';
    cameraHint = '';
    scanningImage = true;
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const fileScanner = new Html5Qrcode('qr-file-scanner-hidden');
      try {
        const decodedText = await fileScanner.scanFile(file, false);
        await handleScanCode(decodedText);
      } finally {
        try {
          await fileScanner.clear();
        } catch {
          // ignore
        }
      }
    } catch {
      playBeep('error');
      cameraError = 'ไม่พบ QR Code ในภาพที่เลือก กรุณาลองถ่ายให้ชัดขึ้นหรือครอปให้เห็น QR ชัดเจน';
    } finally {
      scanningImage = false;
    }
  }

  onDestroy(() => {
    stopCamera();
  });

  async function handleScanCode(rawCode) {
    const sku = parseScannedCode(rawCode);
    if (!sku) return;

    notFoundSku = '';
    try {
      const item = await getItemBySku(sku);
      if (!item) {
        playBeep('error');
        currentItem = null;
        notFoundSku = sku;
        onToast?.(`ไม่พบสินค้ารหัส ${sku}`, 'error');
        return;
      }

      playBeep('success');
      currentItem = item;

      const scannedAt = new Date().toISOString();
      const alreadyChecked = checkedRows.some((r) => r.item.id === item.id);
      if (alreadyChecked) {
        checkedRows = checkedRows.map((row) =>
          row.item.id === item.id ? { item, scannedAt } : row
        );
      } else {
        checkedRows = [{ item, scannedAt }, ...checkedRows];
      }
    } catch (err) {
      playBeep('error');
      onToast?.(err.message || 'ไม่สามารถดึงข้อมูลสินค้าได้', 'error');
    }
  }

  async function handleManualSubmit(event) {
    event.preventDefault();
    const val = manualInput.trim();
    if (!val) return;
    manualInput = '';
    await handleScanCode(val);
  }
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">สแกนดูข้อมูล / เช็คสินค้า (Read-only)</h1>
    <p class="page-subtitle">
      สแกน QR Code เพื่อดูรายละเอียดสินค้า วันที่เพิ่ม-วันหมดอายุ และบันทึกเช็คลิสต์รอบการตรวจ (ไม่สามารถเพิ่ม/ลดข้อมูลได้)
    </p>
  </div>
</div>

<div class="scan-layout">
  <div class="card">
    <div class="card-header">
      <strong>สแกน QR Code</strong>
      <span class="badge badge-neutral">ดูข้อมูลอย่างเดียว</span>
    </div>

    <div class="card-body">
      <div class="camera-box">
        <div id="qr-reader-region" class="reader-region"></div>
        <div id="qr-file-scanner-hidden" style="display: none;"></div>

        {#if !cameraActive}
          <div class="camera-placeholder">
            <p>กดปุ่มด้านล่างเพื่อขอสิทธิ์และเปิดกล้องสแกน QR Code ที่ติดบนสินค้า</p>
            <div class="camera-actions">
              <button
                type="button"
                class="btn btn-primary"
                disabled={startingCamera}
                onclick={() => startCamera()}
              >
                {startingCamera ? 'กำลังขอสิทธิ์และเปิดกล้อง...' : '📷 เปิดกล้องสแกน'}
              </button>
              <button
                type="button"
                class="btn btn-aqua-outline"
                disabled={scanningImage}
                onclick={() => fileInputEl?.click()}
              >
                {scanningImage ? 'กำลังอ่าน QR...' : '🖼️ ถ่ายรูป / เลือกรูป QR'}
              </button>
            </div>
          </div>
        {:else}
          <div class="camera-toolbar">
            {#if cameras.length > 1}
              <select
                class="select cam-select"
                value={selectedCameraId}
                onchange={handleCameraChange}
                aria-label="เลือกกล้อง"
              >
                {#each cameras as cam, idx (cam.id)}
                  <option value={cam.id}>{cam.label || `กล้อง ${idx + 1}`}</option>
                {/each}
              </select>
            {/if}
            <button type="button" class="btn btn-danger btn-sm" onclick={stopCamera}>
              หยุดกล้อง
            </button>
          </div>
        {/if}

        <input
          bind:this={fileInputEl}
          type="file"
          accept="image/*"
          capture="environment"
          style="display: none;"
          onchange={handleImageUpload}
        />
      </div>

      {#if cameraError}
        <div class="cam-error">
          <strong>{cameraError}</strong>
          {#if cameraHint}
            <div class="cam-hint">{cameraHint}</div>
          {/if}
        </div>
      {/if}

      <form class="manual-form" onsubmit={handleManualSubmit}>
        <label class="field-label" for="manual-sku">
          หรือพิมพ์รหัสสินค้า (ตัวเลข) / ยิงด้วยเครื่องสแกน USB แล้วกด Enter
        </label>
        <div class="manual-row">
          <input
            id="manual-sku"
            class="input mono"
            style="flex: 1;"
            type="text"
            bind:value={manualInput}
            placeholder="เช่น 100001 หรือวาง URL จาก QR"
          />
          <button type="submit" class="btn btn-primary">ดูข้อมูล</button>
        </div>
      </form>

      {#if notFoundSku}
        <div class="not-found-box">
          ไม่พบสินค้ารหัส <strong class="mono">{notFoundSku}</strong> ในระบบ
        </div>
      {/if}

      {#if currentItem}
        {@const exp = getExpiryInfo(currentItem.expiry_date)}
        <div class="scanned-card">
          <div class="scanned-head">
            <div class="flex-row">
              <span class="badge badge-primary mono">รหัส {currentItem.sku}</span>
              <span class="badge badge-neutral">{currentItem.category}</span>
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

          <h2 class="scanned-title">{currentItem.name}</h2>

          <div class="scanned-meta">
            <div><span>วันที่เพิ่ม:</span> <strong>{formatDate(currentItem.added_date)}</strong></div>
            <div>
              <span>วันหมดอายุ:</span>
              <strong class:text-danger={exp.status === 'expired'}>
                {currentItem.expiry_date ? formatDate(currentItem.expiry_date) : 'ไม่ระบุ'}
              </strong>
            </div>
            <div><span>ตำแหน่งเก็บ:</span> <strong>{currentItem.location || '-'}</strong></div>
            {#if currentItem.note}
              <div class="meta-full"><span>หมายเหตุ:</span> <strong>{currentItem.note}</strong></div>
            {/if}
          </div>

          <div style="margin-top: 0.75rem;">
            <button
              type="button"
              class="btn btn-sm"
              onclick={() => navigate(`/item/${encodeURIComponent(currentItem.sku)}`)}
            >
              เปิดหน้าข้อมูลแบบเต็ม →
            </button>
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- ฝั่งขวา: รายการที่สแกนตรวจแล้วรอบนี้ -->
  <div class="card">
    <div class="card-header">
      <div>
        <strong>เช็คลิสต์สินค้าที่สแกนแล้ว ({checkedRows.length} / {totalItems} ชิ้น)</strong>
        <div class="text-muted" style="font-size: 0.8rem;">
          บันทึกชั่วคราวบนหน้านี้เพื่อช่วยตรวจเช็คว่าสแกนครบหรือยัง (ไม่แก้ไขข้อมูลในฐานข้อมูล)
        </div>
      </div>
      {#if checkedRows.length > 0}
        <button
          type="button"
          class="btn btn-ghost btn-sm text-danger"
          onclick={() => (checkedRows = [])}
        >
          ล้างเช็คลิสต์
        </button>
      {/if}
    </div>

    {#if checkedRows.length === 0}
      <div class="empty-state">
        <h3>ยังไม่มีรายการที่สแกนในรอบนี้</h3>
        <p>เปิดกล้องหรือพิมพ์รหัสสินค้าทางซ้ายมือ เพื่อดูข้อมูลและเช็คสินค้าทีละชิ้น</p>
      </div>
    {:else}
      <div class="table-wrap desktop-checklist">
        <table class="data-table">
          <thead>
            <tr>
              <th>รหัส / สินค้า</th>
              <th>วันหมดอายุ</th>
              <th>เวลาสแกน</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each checkedRows as row (row.item.id)}
              {@const exp = getExpiryInfo(row.item.expiry_date)}
              <tr>
                <td>
                  <div class="mono" style="font-size: 0.82rem; color: var(--primary); font-weight: 700;">
                    {row.item.sku}
                  </div>
                  <div style="font-weight: 600;">{row.item.name}</div>
                  {#if row.item.location}
                    <div class="text-muted" style="font-size: 0.78rem;">📍 {row.item.location}</div>
                  {/if}
                </td>
                <td style="white-space: nowrap;">
                  <div style="font-size: 0.85rem;">
                    {row.item.expiry_date ? formatDate(row.item.expiry_date) : '-'}
                  </div>
                  {#if exp.status === 'expired'}
                    <span class="badge badge-danger">หมดอายุแล้ว</span>
                  {:else if exp.status === 'soon'}
                    <span class="badge badge-warning">ใกล้หมดอายุ</span>
                  {/if}
                </td>
                <td style="font-size: 0.8rem; color: var(--text-muted); white-space: nowrap;">
                  {formatDateTime(row.scannedAt)}
                </td>
                <td style="text-align: right;">
                  <button
                    type="button"
                    class="btn btn-sm btn-ghost"
                    onclick={() => navigate(`/item/${encodeURIComponent(row.item.sku)}`)}
                  >
                    ดู
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="mobile-checklist">
        {#each checkedRows as row (row.item.id)}
          {@const exp = getExpiryInfo(row.item.expiry_date)}
          <div class="mobile-check-card">
            <div class="mobile-check-top">
              <span class="badge badge-primary mono">{row.item.sku}</span>
              {#if exp.status === 'expired'}
                <span class="badge badge-danger">หมดอายุแล้ว</span>
              {:else if exp.status === 'soon'}
                <span class="badge badge-warning">ใกล้หมดอายุ</span>
              {:else if exp.status === 'ok'}
                <span class="badge badge-success">ปกติ</span>
              {/if}
            </div>
            <div class="mobile-check-name">{row.item.name}</div>
            <div class="mobile-check-meta">
              <span>หมดอายุ: {row.item.expiry_date ? formatDate(row.item.expiry_date) : '-'}</span>
              <span>สแกนเมื่อ {formatDateTime(row.scannedAt)}</span>
            </div>
            <button
              type="button"
              class="btn btn-sm"
              style="width: 100%;"
              onclick={() => navigate(`/item/${encodeURIComponent(row.item.sku)}`)}
            >
              ดูรายละเอียดสินค้า →
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .scan-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 1.15rem;
    align-items: start;
  }

  .camera-box {
    background: linear-gradient(145deg, #253b73 0%, #304b8e 100%);
    border: 2px solid #83d7ea;
    border-radius: var(--radius);
    padding: 0.85rem;
    color: #f0efe0;
    margin-bottom: 1rem;
    box-shadow: 0 8px 20px rgba(48, 75, 142, 0.2);
  }

  .reader-region {
    width: 100%;
    overflow: hidden;
    border-radius: 8px;
  }

  .camera-placeholder {
    text-align: center;
    padding: 2rem 1rem;
  }

  .camera-placeholder p {
    margin: 0 0 0.95rem;
    color: rgba(240, 239, 224, 0.92);
    font-size: 0.92rem;
  }

  .camera-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .btn-aqua-outline {
    background: rgba(131, 215, 234, 0.16);
    border: 1px solid #83d7ea;
    color: #f0efe0;
  }

  .btn-aqua-outline:hover:not(:disabled) {
    background: #83d7ea;
    border-color: #83d7ea;
    color: #1c2c54;
  }

  .camera-toolbar {
    margin-top: 0.75rem;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .cam-select {
    width: auto;
    max-width: 240px;
    padding: 0.36rem 0.65rem;
    font-size: 0.84rem;
  }

  .cam-error,
  .not-found-box {
    background: var(--danger-soft);
    color: var(--danger);
    border: 1px solid #fecaca;
    border-radius: var(--radius-sm);
    padding: 0.75rem 0.95rem;
    font-size: 0.88rem;
    margin-bottom: 1rem;
  }

  .cam-hint {
    margin-top: 0.35rem;
    font-size: 0.82rem;
    color: #7f1d1d;
    line-height: 1.45;
  }

  .manual-form {
    margin-top: 0.5rem;
  }

  .manual-row {
    display: flex;
    gap: 0.55rem;
    align-items: center;
  }

  .mobile-checklist {
    display: none;
  }

  .scanned-card {
    margin-top: 1rem;
    padding: 1rem 1.1rem;
    border-radius: var(--radius);
    background: #f9f9f1;
    border: 1px solid rgba(70, 136, 189, 0.35);
    border-left: 5px solid #4688bd;
  }

  .scanned-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.55rem;
  }

  .scanned-title {
    margin: 0 0 0.75rem;
    font-size: 1.18rem;
    line-height: 1.3;
    color: #304b8e;
  }

  .scanned-meta {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem 0.8rem;
    font-size: 0.88rem;
  }

  .scanned-meta span {
    color: var(--text-muted);
  }

  .meta-full {
    grid-column: 1 / -1;
  }

  @media (max-width: 920px) {
    .scan-layout {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .camera-placeholder {
      padding: 1.5rem 0.65rem;
    }

    .camera-actions {
      display: grid;
      grid-template-columns: 1fr;
      width: 100%;
    }

    .camera-toolbar {
      flex-direction: column;
      align-items: stretch;
    }

    .cam-select {
      width: 100%;
      max-width: none;
    }

    .manual-row {
      flex-direction: column;
      align-items: stretch;
    }

    .scanned-meta {
      grid-template-columns: 1fr;
    }

    .desktop-checklist {
      display: none;
    }

    .mobile-checklist {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      padding: 0.85rem;
      background: #f8fafc;
    }

    .mobile-check-card {
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 0.8rem;
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }

    .mobile-check-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .mobile-check-name {
      font-weight: 700;
      color: var(--palette-navy);
    }

    .mobile-check-meta {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      font-size: 0.8rem;
      color: var(--text-muted);
    }
  }
</style>
