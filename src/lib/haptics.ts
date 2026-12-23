/**
 * Smooth tactile haptic feedback engine.
 * Works natively on Android Chrome & Capacitor Android APK.
 * (iOS Safari restricts navigator.vibrate — visual spring press handles iOS smoothly.)
 */
export type HapticStyle = 'light' | 'medium' | 'select' | 'success' | 'warning' | 'error';

const PATTERNS: Record<HapticStyle, number | number[]> = {
  light: 10,
  select: 8,
  medium: 20,
  success: [14, 40, 20],
  warning: [28, 35, 28],
  error: [40, 30, 40, 30, 50]
};

export function haptic(style: HapticStyle = 'light'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[style]);
    }
  } catch {
    // Gracefully ignored where unsupported (e.g. iOS Safari / desktop)
  }
}

/**
 * Attach a subtle global micro-haptic whenever user taps buttons or links.
 */
export function initGlobalTapHaptics(): () => void {
  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('button, a, [role="button"]')) {
      haptic('light');
    }
  };
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  return () => document.removeEventListener('pointerdown', onPointerDown);
}
