import { Download, RotateCcw, Upload } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { interpolate, localeSignal, t } from '../i18n';
import {
  exportJsonBackupAction,
  importJsonBackupAction,
  preferencesSignal,
  resetHotkeysAction,
  setDefaultSpeedAction,
  setHotkeyAction,
  setLocalePreference,
  setThemePreference,
  settingsOpenSignal,
  showToast,
} from '../state/store';
import type { HotkeyAction, ThemeMode } from '../types/domain';
import { formatSpeed } from '../utils/formatters';
import { Dialog } from './ui/Dialog';

const DEFAULT_SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const;

const HOTKEY_ACTIONS: HotkeyAction[] = [
  'playPause',
  'stop',
  'skipBack',
  'skipForward',
  'speedDown',
  'speedUp',
  'mute',
  'fullscreen',
  'pip',
  'snapshot',
  'bookmark',
  'repeat',
  'shuffle',
];

function formatKeyBadge(code: string): string {
  return code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('BracketLeft', '[')
    .replace('BracketRight', ']');
}

export function SettingsModal() {
  const isOpen = settingsOpenSignal.value;
  const dict = t.value;
  const prefs = preferencesSignal.value;
  const activeLocale = localeSignal.value;
  const importInputRef = useRef<HTMLInputElement>(null);
  const [capturingAction, setCapturingAction] = useState<HotkeyAction | null>(null);

  useEffect(() => {
    if (!capturingAction) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        setCapturingAction(null);
        return;
      }
      void setHotkeyAction(capturingAction, event.code).then(() => {
        setCapturingAction(null);
      });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturingAction]);

  const handleImportFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { importedBookmarks, importedPlaylists } = await importJsonBackupAction(text);
      showToast(
        interpolate(dict.settings.importSuccess, {
          count: importedBookmarks,
          playlists: importedPlaylists,
        }),
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Invalid file';
      showToast(interpolate(dict.settings.importError, { reason }));
    } finally {
      input.value = '';
    }
  };

  const themes: Array<{ value: ThemeMode; label: string }> = [
    { value: 'light', label: dict.settings.themeLight },
    { value: 'dark', label: dict.settings.themeDark },
    { value: 'system', label: dict.settings.themeSystem },
  ];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        settingsOpenSignal.value = open;
        if (!open) setCapturingAction(null);
      }}
      title={dict.settings.title}
      closeLabel={dict.app.close}
    >
      <div class="space-y-5">
        {/* Theme */}
        <div>
          <p class="tp-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--tp-ink-muted)] mb-2">
            {dict.settings.themeLabel}
          </p>
          <div class="grid grid-cols-3 gap-2">
            {themes.map((item) => (
              <button
                key={item.value}
                type="button"
                data-active={prefs.theme === item.value ? 'true' : 'false'}
                onClick={() => void setThemePreference(item.value)}
                class="tp-btn py-2 px-3 text-xs"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Language */}
        <div>
          <p class="tp-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--tp-ink-muted)] mb-2">
            {dict.settings.languageLabel}
          </p>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-active={activeLocale === 'id' ? 'true' : 'false'}
              onClick={() => void setLocalePreference('id')}
              class="tp-btn py-2 px-3 text-xs"
            >
              Bahasa Indonesia
            </button>
            <button
              type="button"
              data-active={activeLocale === 'en' ? 'true' : 'false'}
              onClick={() => void setLocalePreference('en')}
              class="tp-btn py-2 px-3 text-xs"
            >
              English
            </button>
          </div>
        </div>

        {/* Default Speed */}
        <div>
          <p class="tp-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--tp-ink-muted)] mb-2">
            {dict.settings.defaultSpeedLabel}
          </p>
          <div class="grid grid-cols-5 gap-1.5">
            {DEFAULT_SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                data-active={Math.abs(prefs.defaultSpeed - spd) < 0.01 ? 'true' : 'false'}
                onClick={() => void setDefaultSpeedAction(spd)}
                class="tp-btn py-2 text-xs tp-tabular"
              >
                {formatSpeed(spd)}
              </button>
            ))}
          </div>
        </div>

        {/* Customizable Keyboard Shortcuts */}
        <div class="pt-4 border-t border-[var(--tp-border)] space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <p class="tp-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--tp-ink-muted)]">
              {dict.settings.hotkeysTitle}
            </p>
            <button
              type="button"
              onClick={() => void resetHotkeysAction()}
              class="tp-btn px-2 py-1 text-[11px]"
            >
              <RotateCcw size={11} />
              <span>{dict.settings.hotkeysReset}</span>
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
            {HOTKEY_ACTIONS.map((action) => {
              const isCapturing = capturingAction === action;
              return (
                <div
                  key={action}
                  class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/45 text-xs"
                >
                  <span class="truncate">{dict.hotkeys[action]}</span>
                  <button
                    type="button"
                    onClick={() => setCapturingAction(isCapturing ? null : action)}
                    data-active={isCapturing ? 'true' : 'false'}
                    class="tp-btn px-2 py-0.5 text-[11px] tp-mono shrink-0"
                  >
                    {isCapturing ? dict.settings.hotkeysPress : formatKeyBadge(prefs.hotkeys[action])}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Backup */}
        <div class="pt-4 border-t border-[var(--tp-border)]">
          <p class="text-xs font-semibold">{dict.settings.backupTitle}</p>
          <p class="text-xs text-[var(--tp-ink-muted)] mt-0.5 mb-3">
            {dict.settings.backupDesc}
          </p>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            class="hidden"
          />
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void exportJsonBackupAction()}
              class="tp-btn py-2 px-3 text-xs"
            >
              <Download size={13} strokeWidth={2} />
              <span>{dict.settings.exportJson}</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              class="tp-btn py-2 px-3 text-xs"
            >
              <Upload size={13} strokeWidth={2} />
              <span>{dict.settings.importJson}</span>
            </button>
          </div>
        </div>

        {/* About */}
        <div class="pt-4 border-t border-[var(--tp-border)] text-xs text-[var(--tp-ink-muted)]">
          <p class="font-semibold text-[var(--tp-ink)]">{dict.settings.aboutTitle}</p>
          <p class="text-[11px] mt-0.5">{dict.settings.aboutBody}</p>
        </div>
      </div>
    </Dialog>
  );
}
