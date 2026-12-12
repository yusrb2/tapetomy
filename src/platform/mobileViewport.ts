import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';

export async function syncNativeStatusBar(resolvedTheme: 'light' | 'dark'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
    await StatusBar.setBackgroundColor({
      color: resolvedTheme === 'dark' ? '#0F0F11' : '#FFFFFF',
    });
  } catch {
    // Ignore on platforms where StatusBar APIs are partially supported
  }
}

export function initMobileViewport(): () => void {
  if (typeof document === 'undefined') return () => {};

  const setOffset = (px: number) => {
    document.documentElement.style.setProperty('--tp-keyboard-offset', `${Math.max(0, px)}px`);
  };

  setOffset(0);

  if (Capacitor.isNativePlatform()) {
    let showHandle: { remove: () => Promise<void> } | null = null;
    let hideHandle: { remove: () => Promise<void> } | null = null;

    void Keyboard.addListener('keyboardWillShow', (info) => {
      setOffset(info.keyboardHeight);
    }).then((h) => {
      showHandle = h;
    });

    void Keyboard.addListener('keyboardWillHide', () => {
      setOffset(0);
    }).then((h) => {
      hideHandle = h;
    });

    return () => {
      void showHandle?.remove();
      void hideHandle?.remove();
      setOffset(0);
    };
  }

  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!vv) return () => {};

  const onViewportResize = () => {
    const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    setOffset(diff > 80 ? diff : 0);
  };

  vv.addEventListener('resize', onViewportResize);
  return () => {
    vv.removeEventListener('resize', onViewportResize);
    setOffset(0);
  };
}
