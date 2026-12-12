import {
  Bookmark,
  FolderPlus,
  ListMusic,
  ListPlus,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Settings,
  Sun,
  Upload,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CodecInspectorModal } from './components/CodecInspectorModal';
import { CoverArt } from './components/CoverArt';
import { LibraryView } from './components/LibraryView';
import { NowPlayingPanel } from './components/NowPlayingPanel';
import { PlayerBar } from './components/PlayerBar';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { StreamDialog } from './components/StreamDialog';
import { TagEditorModal } from './components/TagEditorModal';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './components/ui/Popover';
import { localeSignal, t } from './i18n';
import { initMobileViewport } from './platform/mobileViewport';
import { initPwaRegistration } from './platform/pwa';
import {
  activeTrackSignal,
  activeViewSignal,
  currentTimeSecSignal,
  durationSecSignal,
  importMediaFiles,
  initStore,
  mobileTabSignal,
  nowPlayingOpenSignal,
  pinBookmarkNow,
  playbackStatusSignal,
  preferencesSignal,
  resolveTheme,
  setLocalePreference,
  settingsOpenSignal,
  streamDialogOpenSignal,
  toastMessageSignal,
  togglePlayPause,
  toggleThemeQuick,
} from './state/store';
import type { MobileMainTab } from './types/domain';
import { formatDuration } from './utils/formatters';

const ACCEPTED_MEDIA =
  '.mp3,.m4a,.m4b,.aac,.ogg,.opus,.flac,.wav,.weba,.mp4,.mkv,.webm,.mov,.avi,.m4v,.ogv,.3gp,.ts,.m3u,.m3u8,.pls,.srt,.vtt,.ass,.ssa,audio/*,video/*';
const ACCEPTED_PLAYLISTS = '.m3u,.m3u8,.pls';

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
  const playlistInputRef = useRef<HTMLInputElement>(null);
  const [importMenuOpen, setImportMenuOpen] = useState(false);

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

  const openPlaylistPicker = () => {
    if (playlistInputRef.current) {
      playlistInputRef.current.value = '';
      playlistInputRef.current.click();
    }
  };

  const handleFilesSelected = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      void importMediaFiles(input.files);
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
      {/* Hidden Media, Folder & Playlist Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_MEDIA}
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
      <input
        ref={playlistInputRef}
        type="file"
        multiple
        accept={ACCEPTED_PLAYLISTS}
        onChange={handleFilesSelected}
        class="hidden"
        aria-hidden="true"
      />

      {/* Main Workspace Row */}
      <div class="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <Sidebar
          onImportFiles={openFilePicker}
          onImportFolder={openFolderPicker}
          onImportPlaylist={openPlaylistPicker}
        />

        {/* Center Main Column */}
        <div class="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Bar */}
          <header class="tp-safe-top shrink-0 border-b border-[var(--tp-border)] bg-[var(--tp-surface)]/95 backdrop-blur-sm sticky top-0 z-20">
            <div class="h-14 px-3.5 sm:px-6 flex items-center justify-between md:justify-end gap-2">
              <div class="flex md:hidden items-center gap-2 min-w-0">
                <img
                  src="/favicon.svg"
                  alt=""
                  class="w-7 h-7 rounded-lg shrink-0 border border-[var(--tp-border)]"
                />
                <span class="tp-display text-base font-bold truncate">{dict.app.name}</span>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                {/* Mobile Quick Import (+) Popover */}
                <div class="md:hidden">
                  <PopoverRoot open={importMenuOpen} onOpenChange={setImportMenuOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label={dict.nav.importFiles}
                        title={dict.nav.importFiles}
                        class="tp-btn-primary h-9 px-2.5 text-xs rounded-lg"
                      >
                        <Plus size={15} strokeWidth={2.4} />
                      </button>
                    </PopoverTrigger>
                    <PopoverPortal>
                      <PopoverContent
                        side="bottom"
                        align="end"
                        sideOffset={8}
                        className="z-50 w-52 tp-card p-1.5 text-xs shadow-lg"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false);
                            openFilePicker();
                          }}
                          class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer font-medium"
                        >
                          <Upload size={14} strokeWidth={2} class="text-[var(--tp-accent)]" />
                          <span>{dict.nav.importFiles}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false);
                            openFolderPicker();
                          }}
                          class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer font-medium"
                        >
                          <FolderPlus size={14} strokeWidth={2} class="text-[var(--tp-ink-muted)]" />
                          <span>{dict.nav.importFolder}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false);
                            openPlaylistPicker();
                          }}
                          class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer font-medium"
                        >
                          <ListPlus size={14} strokeWidth={2} class="text-[var(--tp-ink-muted)]" />
                          <span>{dict.nav.importPlaylist}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false);
                            streamDialogOpenSignal.value = true;
                          }}
                          class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer font-medium"
                        >
                          <Radio size={14} strokeWidth={2} class="text-[var(--tp-teal)]" />
                          <span>{dict.nav.addStream}</span>
                        </button>
                      </PopoverContent>
                    </PopoverPortal>
                  </PopoverRoot>
                </div>

                {/* Language Pill */}
                <div
                  class="inline-flex rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] p-0.5"
                  role="group"
                  aria-label={dict.app.langSwitchLabel}
                >
                  <button
                    type="button"
                    onClick={() => void setLocalePreference('id')}
                    class={`px-2 py-1 text-[11px] font-semibold rounded-md border-0 cursor-pointer ${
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
                    class={`px-2 py-1 text-[11px] font-semibold rounded-md border-0 cursor-pointer ${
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
                  class="tp-icon-btn w-9 h-9 text-[var(--tp-ink-muted)]"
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
                  class="md:hidden tp-icon-btn w-9 h-9 text-[var(--tp-ink-muted)]"
                >
                  <Settings size={16} strokeWidth={1.9} />
                </button>
              </div>
            </div>
          </header>

          {/* Scrollable Media Library / Playlists / Bookmarks */}
          <main class="flex-1 overflow-y-auto tp-mobile-scroll-pad">
            <LibraryView
              onImportFiles={openFilePicker}
              onImportFolder={openFolderPicker}
              onImportPlaylist={openPlaylistPicker}
              mobilePlaylistsMode={mobileTab === 'playlists'}
            />
          </main>
        </div>

        {/* Desktop Side Panel / Mobile Full-Screen Sheet */}
        <NowPlayingPanel />
      </div>

      {/* Desktop Persistent Bottom Player Bar */}
      <PlayerBar />

      {/* Mobile Floating Mini-Player */}
      {activeTrack && (
        <div class="md:hidden fixed left-3 right-3 tp-mobile-mini-pos z-30">
          <div class="tp-card rounded-xl overflow-hidden">
            <div class="px-3 py-2 flex items-center justify-between gap-2">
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
                  mediaKind={activeTrack.mediaKind}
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
                onClick={() => void pinBookmarkNow()}
                aria-label={dict.player.bookmark}
                title={dict.player.bookmark}
                class="tp-icon-btn w-9 h-9 text-[var(--tp-ink-muted)] hover:text-[var(--tp-accent)] shrink-0"
              >
                <Bookmark size={16} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? dict.player.pause : dict.player.play}
                class="tp-btn-primary w-10 h-10 rounded-full shrink-0"
              >
                {isPlaying ? (
                  <Pause size={16} fill="currentColor" />
                ) : (
                  <Play size={16} fill="currentColor" class="ml-0.5" />
                )}
              </button>
            </div>
            <div class="h-1 w-full bg-[var(--tp-surface-muted)]">
              <div
                class="h-full bg-[var(--tp-accent)] transition-all duration-150"
                style={{ width: `${miniProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        class="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--tp-border)] bg-[var(--tp-surface)]/95 backdrop-blur-md tp-safe-bottom-nav px-3 pt-1.5"
        aria-label="Mobile Navigation"
      >
        <div class="grid grid-cols-3 gap-1.5">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleMobileTabChange(tab.id)}
                class={`min-h-[48px] py-1.5 px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--tp-accent-soft)] border border-[var(--tp-accent)]/35 text-[var(--tp-accent)]'
                    : 'bg-transparent border border-transparent text-[var(--tp-ink-muted)]'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span class={`text-[10px] ${active ? 'font-semibold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          class="fixed left-1/2 -translate-x-1/2 z-50 rounded-lg px-4 py-2 text-xs font-medium shadow-md"
          style={{
            top: 'calc(4.25rem + env(safe-area-inset-top, 0px))',
            backgroundColor: 'var(--tp-ink)',
            color: 'var(--tp-bg)',
          }}
        >
          {toast}
        </div>
      )}

      <SettingsModal />
      <TagEditorModal />
      <CodecInspectorModal />
      <StreamDialog />
      <PwaUpdateBanner />
    </div>
  );
}
