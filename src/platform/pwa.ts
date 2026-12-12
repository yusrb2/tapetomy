import { Capacitor } from '@capacitor/core';
import { signal } from '@preact/signals';

export const pwaNeedRefresh = signal(false);
export const pwaOfflineReady = signal(false);

let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;

export async function initPwaRegistration(): Promise<void> {
  if (initialized) return;
  initialized = true;

  if (Capacitor.isNativePlatform()) {
    return;
  }

  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  try {
    const { registerSW } = await import('virtual:pwa-register');
    updateSwFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        pwaNeedRefresh.value = true;
      },
      onOfflineReady() {
        pwaOfflineReady.value = true;
      },
    });
  } catch {
    // Ignore outside SW context
  }
}

export async function applyPwaUpdate(): Promise<void> {
  if (!updateSwFn) return;
  pwaNeedRefresh.value = false;
  await updateSwFn(true);
}

export function dismissPwaBanner(): void {
  pwaNeedRefresh.value = false;
  pwaOfflineReady.value = false;
}
