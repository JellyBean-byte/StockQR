export function getTodayInputValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToToday(days) {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDate(dateString) {
  if (!dateString) return '-';
  const parts = String(dateString).slice(0, 10).split('-');
  if (parts.length !== 3) return dateString;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return dateString;
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium'
  }).format(dt);
}

export function formatShortDate(dateString) {
  if (!dateString) return '';
  const parts = String(dateString).slice(0, 10).split('-');
  if (parts.length !== 3) return dateString;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '-';
  try {
    return new Intl.DateTimeFormat('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

/**
 * คำนวณสถานะวันหมดอายุสินค้า
 * คืนค่า: { status: 'none' | 'expired' | 'soon' | 'ok', daysLeft: number | null, label: string }
 */
export function getExpiryInfo(expiryDate) {
  if (!expiryDate) {
    return { status: 'none', daysLeft: null, label: 'ไม่ระบุวันหมดอายุ' };
  }

  const parts = String(expiryDate).slice(0, 10).split('-');
  if (parts.length !== 3) {
    return { status: 'none', daysLeft: null, label: 'ไม่ระบุวันหมดอายุ' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const exp = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  exp.setHours(0, 0, 0, 0);

  const diffDays = Math.round((exp.getTime() - today.getTime()) / 86400000);

  if (diffDays < 0) {
    return {
      status: 'expired',
      daysLeft: diffDays,
      label: `หมดอายุแล้ว (${Math.abs(diffDays)} วัน)`
    };
  }
  if (diffDays === 0) {
    return {
      status: 'soon',
      daysLeft: 0,
      label: 'หมดอายุวันนี้'
    };
  }
  if (diffDays <= 30) {
    return {
      status: 'soon',
      daysLeft: diffDays,
      label: `ใกล้หมดอายุ (อีก ${diffDays} วัน)`
    };
  }
  return {
    status: 'ok',
    daysLeft: diffDays,
    label: `ปกติ (อีก ${diffDays} วัน)`
  };
}

export function playBeep(type = 'success') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    }
  } catch {
    // ignore audio restrictions
  }
}
