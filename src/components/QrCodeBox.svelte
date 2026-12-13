<script>
  import { generateQrSvg, generateQrDataUrl } from '../lib/qr.js';

  let { text = '', size = 180, downloadable = false, filename = 'qr-code.png' } = $props();

  let svgMarkup = $state('');
  let error = $state('');

  $effect(() => {
    const currentText = text;
    if (!currentText) {
      svgMarkup = '';
      return;
    }
    let cancelled = false;
    generateQrSvg(currentText)
      .then((svg) => {
        if (!cancelled) {
          svgMarkup = svg;
          error = '';
        }
      })
      .catch((err) => {
        if (!cancelled) {
          error = err.message || 'ไม่สามารถสร้าง QR Code ได้';
        }
      });

    return () => {
      cancelled = true;
    };
  });

  async function handleDownload() {
    if (!text) return;
    const dataUrl = await generateQrDataUrl(text, 600);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
  }
</script>

<div class="qr-box">
  {#if error}
    <div class="qr-error">{error}</div>
  {:else if svgMarkup}
    <div class="qr-svg-wrap" style="width: {size}px; height: {size}px;">
      {@html svgMarkup}
    </div>
  {:else}
    <div class="qr-placeholder" style="width: {size}px; height: {size}px;">กำลังสร้าง QR...</div>
  {/if}

  {#if downloadable && text}
    <button type="button" class="btn btn-sm" onclick={handleDownload}>
      ดาวน์โหลด PNG
    </button>
  {/if}
</div>

<style>
  .qr-box {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 0.65rem;
  }

  .qr-svg-wrap {
    background: #ffffff;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .qr-svg-wrap :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .qr-placeholder,
  .qr-error {
    display: grid;
    place-items: center;
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-sm);
    color: var(--text-muted);
    font-size: 0.85rem;
    padding: 0.5rem;
    text-align: center;
  }

  .qr-error {
    color: var(--danger);
  }
</style>
