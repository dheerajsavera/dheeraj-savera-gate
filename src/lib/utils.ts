export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generatePasscode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function formatTime(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function formatDate(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  return `${diffDay}d ago`;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

/**
 * Compress image client-side before storing (keeps free storage under limits forever).
 */
export function compressImageFile(file: File, maxDim = 480, quality = 0.6): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Build standard zero-fee UPI payment deep link / QR payload.
 */
export function buildUpiLink(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: params.note
  });
  return `upi://pay?${qs.toString()}`;
}

let sharedAudioCtx: AudioContext | null = null;
let ringTimerId: number | null = null;
let activeRingType: 'gate' | 'sos' | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlock Web Audio on first user interaction so continuous ringing works on iOS Safari & Chrome.
 */
export function unlockAudio(): void {
  getAudioContext();
}

/**
 * Synthesize crisp notification chime with Web Audio API (no MP3 asset needed).
 */
export function playAlertSound(type: 'gate' | 'sos' | 'success' = 'gate'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, gainVal = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'sos' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    };

    if (type === 'gate') {
      // Unmistakable MyGate-style intercom ring (three quick rising chimes)
      playTone(659.25, 0, 0.22, 0.16);
      playTone(880, 0.22, 0.22, 0.16);
      playTone(659.25, 0.5, 0.22, 0.15);
      playTone(880, 0.72, 0.34, 0.16);
    } else if (type === 'sos') {
      playTone(940, 0, 0.2, 0.18);
      playTone(620, 0.22, 0.2, 0.18);
      playTone(940, 0.44, 0.2, 0.18);
      playTone(620, 0.66, 0.2, 0.18);
    } else {
      playTone(523.25, 0, 0.14, 0.09);
      playTone(783.99, 0.12, 0.22, 0.09);
    }
  } catch {
    // Ignore autoplay restrictions
  }
}

/**
 * Start NON-STOP continuous ringing + vibration until stopContinuousRing() is called
 * (triggered when resident approves or denies the visitor).
 */
export function startContinuousRing(type: 'gate' | 'sos' = 'gate', intervalMs = 2600): void {
  if (activeRingType === type && ringTimerId !== null) return;
  stopContinuousRing();
  activeRingType = type;

  const fire = () => {
    playAlertSound(type);
    try {
      if ('vibrate' in navigator) {
        navigator.vibrate(type === 'sos' ? [500, 150, 500, 150, 500] : [350, 150, 350]);
      }
    } catch {
      // Vibration unavailable (e.g. iOS Safari)
    }
  };

  fire();
  ringTimerId = window.setInterval(fire, intervalMs);
}

export function stopContinuousRing(): void {
  if (ringTimerId !== null) {
    window.clearInterval(ringTimerId);
    ringTimerId = null;
  }
  activeRingType = null;
  try {
    if ('vibrate' in navigator) navigator.vibrate(0);
  } catch {}
}

export function exportToCsv(filename: string, rows: Record<string, string | number | boolean | undefined>[]): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = String(row[h] ?? '').replace(/"/g, '""');
          return `"${val}"`;
        })
        .join(',')
    )
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
