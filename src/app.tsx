import {
  Bookmark,
  ListMusic,
  Moon,
  Music,
  Pause,
  Play,
  Settings,
  Sun,
} from 'lucide-preact';
import { useEffect, useRef } from 'preact/hooks';
import { CoverArt } from './components/CoverArt';
import { LibraryView } from './components/LibraryView';
import { NowPlayingPanel } from './components/NowPlayingPanel';
import { PlayerBar } from './components/PlayerBar';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { localeSignal, t } from './i18n';
import { initMobileViewport } from './platform/mobileViewport';
import { initPwaRegistration } from './platform/pwa';
import {
  activeTrackSignal,
  activeViewSignal,
  currentTimeSecSignal,
  durationSecSignal,
  importAudioFiles,
  initStore,
  mobileTabSignal,
  nowPlayingOpenSignal,
  playbackStatusSignal,
  preferencesSignal,
  resolveTheme,
  setLocalePreference,
  settingsOpenSignal,
  toastMessageSignal,
  togglePlayPause,
  toggleThemeQuick,
} from './state/store';
import type { MobileMainTab } from './types/domain';
import { formatDuration } from './utils/formatters';

const ACCEPTED_AUDIO = '.mp3,.m4a,.m4b,.aac,.ogg,.opus,.flac,.wav,.webm,audio/*';

export function App() {
  const dict = t.value;
  const activeLocale = localeSignal.value;
  const resolvedTheme = resolveTheme(preferencesSignal.value.theme);
  const mobileTab = mobileTabSignal.value;
  const activeTrack = activeTrackSignal.value;
  const isPlaying = playbackStatusSignal.value === 'playing';
  const elapsed = currentTimeSecSignal.value;
  const duration = durationSecSignal.value || activeTrack?.durationSec || 0;
  const toast = toastMessageSignal.value;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void initStore();
    void initPwaRegistration();
    const cleanupViewport = initMobileViewport();
    return () => {
      cleanupViewport();
    };
  }, []);

  const openFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const openFolderPicker = () => {
    if (folderInputRef.current) {
      folderInputRef.current.value = '';
      folderInputRef.current.click();
    }
  };

  const handleFilesSelected = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      void importAudioFiles(input.files);
    }
  };

  const handleMobileTabChange = (tab: MobileMainTab) => {
    mobileTabSignal.value = tab;
    if (tab === 'library') {
      if (activeViewSignal.value === 'bookmarks' || activeViewSignal.value.startsWith('playlist:')) {
        activeViewSignal.value = 'all';
      }
    } else if (tab === 'playlists') {
      if (!activeViewSignal.value.startsWith('playlist:')) {
        activeViewSignal.value = 'all';
      }
    } else if (tab === 'bookmarks') {
      activeViewSignal.value = 'bookmarks';
    }
  };

  const mobileTabs: Array<{ id: MobileMainTab; label: string; icon: typeof Music }> = [
    { id: 'library', label: dict.nav.library, icon: Music },
    { id: 'playlists', label: dict.nav.playlists, icon: ListMusic },
    { id: 'bookmarks', label: dict.nav.bookmarks, icon: Bookmark },
  ];

  const miniProgressPct =
    duration > 0 ? Math.min(100, Math.round((elapsed / duration) * 100)) : 0;

  return (
    <div class="min-h-screen md:h-screen flex flex-col md:overflow-hidden">
      {/* Hidden File & Folder Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_AUDIO}
        onChange={handleFilesSelected}
        class="hidden"
        aria-hidden="true"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is supported by Chromium/Android WebView for folder picking
        webkitdirectory=""
        onChange={handleFilesSelected}
        class="hidden"
        aria-hidden="true"
      />

      {/* Main Workspace Row */}
      <div class="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <Sidebar onImportFiles={openFilePicker} onImportFolder={openFolderPicker} />

        {/* Center Main Column */}
        <div class="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Bar */}
          <header class="tp-safe-top shrink-0 h-14 px-4 sm:px-6 border-b border-[var(--tp-border)] bg-[var(--tp-surface)]/92 backdrop-blur-sm flex items-center justify-between md:justify-end gap-3 sticky top-0 z-20">
            <div class="flex md:hidden items-center gap-2 min-w-0">
              <img
                src="/favicon.svg"
                alt=""
                class="w-6 h-6 rounded-md shrink-0 border border-[var(--tp-border)]"
              />
              <span class="tp-display text-base font-bold truncate">{dict.app.name}</span>
            </div>

            <div class="flex items-center gap-1.5">
              {/* Language Pill */}
              <div
                class="inline-flex rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] p-0.5"
                role="group"
                aria-label={dict.app.langSwitchLabel}
              >
                <button
                  type="button"
                  onClick={() => void setLocalePreference('id')}
                  class={`px-2 py-0.5 text-[11px] font-semibold rounded-md border-0 cursor-pointer ${
                    activeLocale === 'id'
                      ? 'bg-[var(--tp-surface)] text-[var(--tp-ink)] shadow-xs'
                      : 'bg-transparent text-[var(--tp-ink-muted)]'
                  }`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => void setLocalePreference('en')}
                  class={`px-2 py-0.5 text-[11px] font-semibold rounded-md border-0 cursor-pointer ${
                    activeLocale === 'en'
                      ? 'bg-[var(--tp-surface)] text-[var(--tp-ink)] shadow-xs'
                      : 'bg-transparent text-[var(--tp-ink-muted)]'
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                onClick={() => void toggleThemeQuick()}
                aria-label={dict.app.themeToggle}
                title={dict.app.themeToggle}
                class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun size={16} strokeWidth={1.9} />
                ) : (
                  <Moon size={16} strokeWidth={1.9} />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  settingsOpenSignal.value = true;
                }}
                aria-label={dict.app.settings}
                title={dict.app.settings}
                class="md:hidden tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
              >
                <Settings size={16} strokeWidth={1.9} />
              </button>
            </div>
          </header>

          {/* Scrollable Library / Playlists / Bookmarks */}
          <main class="flex-1 overflow-y-auto tp-mobile-scroll-pad">
            <LibraryView
              onImportFiles={openFilePicker}
              onImportFolder={openFolderPicker}
              mobilePlaylistsMode={mobileTab === 'playlists'}
            />
          </main>
        </div>

        {/* Desktop Side Panel / Mobile Full-Screen Sheet */}
        <NowPlayingPanel />
      </div>

      {/* Desktop Persistent Bottom Player Bar */}
      <PlayerBar />

      {/* Mobile Floating Mini-Player Bar */}
      {activeTrack && (
        <div class="md:hidden fixed left-3 right-3 bottom-16 z-30 tp-cutout rounded-xl overflow-hidden">
          <div class="px-3 py-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                nowPlayingOpenSignal.value = true;
              }}
              class="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
            >
              <CoverArt
                title={activeTrack.title}
                artworkDataUrl={activeTrack.artworkDataUrl}
                size="xs"
              />
              <div class="min-w-0 flex-1">
                <p class="tp-display text-xs font-bold truncate">{activeTrack.title}</p>
                <p class="text-[11px] text-[var(--tp-ink-muted)] tp-mono truncate">
                  {formatDuration(elapsed)} / {formatDuration(duration)}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? dict.player.pause : dict.player.play}
              class="tp-btn-primary w-9 h-9 rounded-full shrink-0"
            >
              {isPlaying ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" class="ml-0.5" />
              )}
            </button>
          </div>
          <div class="h-0.5 w-full bg-[var(--tp-border)]">
            <div
              class="h-full bg-[var(--tp-accent)] transition-all duration-150"
              style={{ width: `${miniProgressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        class="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--tp-border)] bg-[var(--tp-surface)]/95 backdrop-blur-md tp-safe-bottom-nav"
        aria-label="Mobile Navigation"
      >
        <div class="grid grid-cols-3 pt-1">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleMobileTabChange(tab.id)}
                class={`py-1.5 flex flex-col items-center justify-center gap-0.5 bg-transparent border-0 cursor-pointer ${
                  active ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span class="text-[10px] font-medium">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          class="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-lg px-4 py-2 text-xs font-medium shadow-md"
          style={{
            backgroundColor: 'var(--tp-ink)',
            color: 'var(--tp-bg)',
          }}
        >
          {toast}
        </div>
      )}

      <SettingsModal />
      <PwaUpdateBanner />
    </div>
  );
}
