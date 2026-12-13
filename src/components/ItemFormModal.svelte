<script>
  import { getTodayInputValue } from '../lib/format.js';

  let { item = null, categories = [], onSave, onClose } = $props();

  let sku = $state('');
  let name = $state('');
  let category = $state('ทั่วไป');
  let added_date = $state(getTodayInputValue());
  let expiry_date = $state('');
  let location = $state('');
  let note = $state('');

  $effect(() => {
    sku = item ? item.sku : '';
    name = item ? item.name : '';
    category = item ? item.category : 'ทั่วไป';
    added_date = item?.added_date ? String(item.added_date).slice(0, 10) : getTodayInputValue();
    expiry_date = item?.expiry_date ? String(item.expiry_date).slice(0, 10) : '';
    location = item ? item.location : '';
    note = item ? item.note : '';
  });

  let saving = $state(false);
  let errorMsg = $state('');

  const isEdit = $derived(Boolean(item));

  function handleSkuInput(event) {
    const digitsOnly = event.currentTarget.value.replace(/[^0-9]/g, '');
    sku = digitsOnly;
    event.currentTarget.value = digitsOnly;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    errorMsg = '';

    if (!/^[0-9]+$/.test(sku.trim())) {
      errorMsg = 'กรุณากรอกรหัสสินค้าเป็นตัวเลขล้วนๆ (0-9) เท่านั้น';
      return;
    }

    saving = true;
    try {
      await onSave({
        sku: sku.trim(),
        name,
        category,
        added_date,
        expiry_date: expiry_date || null,
        location,
        note
      });
    } catch (err) {
      errorMsg = err.message || 'บันทึกไม่สำเร็จ';
    } finally {
      saving = false;
    }
  }
</script>

<div class="modal-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="item-modal-title">
    <div class="modal-header">
      <h2 id="item-modal-title" class="modal-title">
        {isEdit ? 'แก้ไขข้อมูลสินค้า' : 'เพิ่มสินค้าใหม่'}
      </h2>
      <button type="button" class="btn btn-ghost btn-sm" onclick={onClose}>✕</button>
    </div>

    <form onsubmit={handleSubmit}>
      <div class="modal-body">
        {#if errorMsg}
          <div class="error-box">{errorMsg}</div>
        {/if}

        <div class="form-grid">
          <div>
            <label class="field-label" for="sku-input">รหัสสินค้า (ตัวเลขล้วน) *</label>
            <input
              id="sku-input"
              class="input mono"
              type="text"
              inputmode="numeric"
              pattern="[0-9]+"
              value={sku}
              oninput={handleSkuInput}
              placeholder="เช่น 100001"
              required
            />
            <div class="field-hint">กรอกตัวเลข 0-9 เท่านั้น (1 รหัส = 1 QR Code = สินค้า 1 ชิ้น)</div>
          </div>

          <div>
            <label class="field-label" for="category-input">หมวดหมู่</label>
            <input
              id="category-input"
              class="input"
              type="text"
              list="category-suggestions"
              bind:value={category}
              placeholder="เช่น อุปกรณ์ไอที"
            />
            <datalist id="category-suggestions">
              {#each categories as cat}
                <option value={cat}></option>
              {/each}
            </datalist>
          </div>

          <div class="form-full">
            <label class="field-label" for="name-input">ชื่อสินค้า *</label>
            <input
              id="name-input"
              class="input"
              type="text"
              bind:value={name}
              placeholder="ระบุชื่อสินค้าหรือรายละเอียดรุ่น"
              required
            />
          </div>

          <div>
            <label class="field-label" for="added-date-input">วันที่เพิ่มสินค้า *</label>
            <input
              id="added-date-input"
              class="input"
              type="date"
              bind:value={added_date}
              required
            />
          </div>

          <div>
            <label class="field-label" for="expiry-date-input">วันหมดอายุสินค้า (ถ้ามี)</label>
            <input
              id="expiry-date-input"
              class="input"
              type="date"
              bind:value={expiry_date}
            />
            <div class="field-hint">เว้นว่างได้หากสินค้าไม่มีวันหมดอายุ</div>
          </div>

          <div class="form-full">
            <label class="field-label" for="location-input">ตำแหน่งจัดเก็บ / ชั้นวาง</label>
            <input
              id="location-input"
              class="input"
              type="text"
              bind:value={location}
              placeholder="เช่น ชั้น A-01, คลังหน้า"
            />
          </div>

          <div class="form-full">
            <label class="field-label" for="note-input">หมายเหตุ</label>
            <textarea
              id="note-input"
              class="textarea"
              rows="2"
              bind:value={note}
              placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
            ></textarea>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn" onclick={onClose} disabled={saving}>ยกเลิก</button>
        <button type="submit" class="btn btn-primary" disabled={saving}>
          {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มสินค้า'}
        </button>
      </div>
    </form>
  </div>
</div>

<style>
  .error-box {
    background: var(--danger-soft);
    color: var(--danger);
    border: 1px solid #fecaca;
    border-radius: var(--radius-sm);
    padding: 0.65rem 0.85rem;
    margin-bottom: 1rem;
    font-size: 0.88rem;
    font-weight: 500;
  }
</style>
