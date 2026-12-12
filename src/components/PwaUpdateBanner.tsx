import { X } from 'lucide-preact';
import { t } from '../i18n';
import {
  applyPwaUpdate,
  dismissPwaBanner,
  pwaNeedRefresh,
  pwaOfflineReady,
} from '../platform/pwa';

export function PwaUpdateBanner() {
  const needRefresh = pwaNeedRefresh.value;
  const offlineReady = pwaOfflineReady.value;
  const dict = t.value;

  if (!needRefresh && !offlineReady) return null;

  return (
    <div
      role="status"
      class="fixed bottom-24 md:bottom-24 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md rounded-xl border border-[var(--tp-border)] bg-[var(--tp-surface)] px-4 py-2.5 shadow-lg flex items-center justify-between gap-3"
    >
      <p class="text-xs font-medium">{needRefresh ? dict.pwa.updateAvailable : dict.pwa.offlineReady}</p>
      <div class="flex items-center gap-1.5 shrink-0">
        {needRefresh && (
          <button
            type="button"
            onClick={() => void applyPwaUpdate()}
            class="tp-btn-primary px-3 py-1 text-xs"
          >
            {dict.pwa.reloadNow}
          </button>
        )}
        <button
          type="button"
          onClick={dismissPwaBanner}
          aria-label={dict.pwa.dismiss}
          class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
