import {
  Bookmark,
  Clock,
  Film,
  FolderPlus,
  Heart,
  ListPlus,
  Music,
  Plus,
  Radio,
  Settings,
  Trash2,
  Upload,
} from 'lucide-preact';
import { useState } from 'preact/hooks';
import { t } from '../i18n';
import {
  activeViewSignal,
  allBookmarksSignal,
  continueListeningTracksSignal,
  createPlaylistAction,
  deletePlaylistAction,
  playlistsSignal,
  settingsOpenSignal,
  streamDialogOpenSignal,
  tracksSignal,
} from '../state/store';
import type { LibraryViewId } from '../types/domain';
import { getPlaylistDotColor } from './CoverArt';

export function Sidebar({
  onImportFiles,
  onImportFolder,
  onImportPlaylist,
}: {
  onImportFiles: () => void;
  onImportFolder: () => void;
  onImportPlaylist: () => void;
}) {
  const dict = t.value;
  const activeView = activeViewSignal.value;
  const playlists = playlistsSignal.value;
  const allTracks = tracksSignal.value;
  const allCount = allTracks.length;
  const videoCount = allTracks.filter((tr) => tr.mediaKind === 'video').length;
  const streamCount = allTracks.filter((tr) => tr.sourceType === 'stream').length;
  const continueCount = continueListeningTracksSignal.value.length;
  const favCount = allTracks.filter((tr) => tr.favorite).length;
  const bmCount = allBookmarksSignal.value.length;

  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const handleCreatePlaylist = async () => {
    const trimmed = newPlaylistName.trim();
    if (!trimmed) {
      setCreatingPlaylist(false);
      return;
    }
    const created = await createPlaylistAction(trimmed);
    setNewPlaylistName('');
    setCreatingPlaylist(false);
    activeViewSignal.value = `playlist:${created.id}`;
  };

  const navItems: Array<{
    id: LibraryViewId;
    label: string;
    icon: typeof Music;
    count: number;
  }> = [
    { id: 'all', label: dict.nav.library, icon: Music, count: allCount },
    { id: 'videos', label: dict.nav.videos, icon: Film, count: videoCount },
    { id: 'streams', label: dict.nav.streams, icon: Radio, count: streamCount },
    { id: 'continue', label: dict.nav.continue, icon: Clock, count: continueCount },
    { id: 'favorites', label: dict.nav.favorites, icon: Heart, count: favCount },
    { id: 'bookmarks', label: dict.nav.bookmarks, icon: Bookmark, count: bmCount },
  ];

  return (
    <aside class="hidden md:flex md:flex-col w-62 shrink-0 border-r border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/60 select-none">
      {/* Mid-Century 1950s Hi-Fi Brand Lockup */}
      <div class="px-4 h-14 flex items-center justify-between gap-2 border-b border-[var(--tp-border)]">
        <div class="flex items-center gap-2.5 min-w-0">
          <img
            src="/favicon.svg"
            alt=""
            class="w-7 h-7 rounded-lg shrink-0 border border-[var(--tp-border)]"
          />
          <span class="tp-display text-base font-bold truncate">{dict.app.name}</span>
        </div>
        <span class="tp-badge shrink-0">HI-FI</span>
      </div>

      {/* Import & Stream Actions */}
      <div class="p-3 space-y-1.5 border-b border-[var(--tp-border)]">
        <div class="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onImportFiles}
            class="tp-btn-primary px-2.5 py-2 text-xs"
          >
            <Upload size={13} strokeWidth={2.2} />
            <span class="truncate">{dict.nav.importFiles}</span>
          </button>
          <button
            type="button"
            onClick={onImportFolder}
            class="tp-btn px-2.5 py-2 text-xs"
          >
            <FolderPlus size={13} strokeWidth={2} />
            <span class="truncate">{dict.nav.importFolder}</span>
          </button>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              streamDialogOpenSignal.value = true;
            }}
            class="tp-btn px-2 py-1.5 text-[11px]"
          >
            <Radio size={12} strokeWidth={2} />
            <span class="truncate">{dict.nav.streams}</span>
          </button>
          <button
            type="button"
            onClick={onImportPlaylist}
            class="tp-btn px-2 py-1.5 text-[11px]"
          >
            <ListPlus size={12} strokeWidth={2} />
            <span class="truncate">.m3u/.pls</span>
          </button>
        </div>
      </div>

      {/* Primary Navigation */}
      <div class="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <nav class="space-y-0.5" aria-label={dict.nav.library}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  activeViewSignal.value = item.id;
                }}
                class={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer transition-all ${
                  active
                    ? 'tp-card border-l-3 border-l-[var(--tp-accent)] text-[var(--tp-ink)] font-semibold'
                    : 'border border-transparent bg-transparent text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] font-medium'
                }`}
              >
                <span class="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={15}
                    strokeWidth={active ? 2.2 : 1.8}
                    class={active ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'}
                  />
                  <span class="truncate">{item.label}</span>
                </span>
                {item.count > 0 && (
                  <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Playlists Section */}
        <div>
          <div class="px-3 mb-1.5 flex items-center justify-between">
            <span class="tp-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--tp-ink-muted)]">
              {dict.nav.playlists}
            </span>
            <button
              type="button"
              onClick={() => setCreatingPlaylist(true)}
              aria-label={dict.nav.newPlaylist}
              title={dict.nav.newPlaylist}
              class="tp-icon-btn w-6 h-6 text-[var(--tp-ink-muted)]"
            >
              <Plus size={14} strokeWidth={2} />
            </button>
          </div>

          {creatingPlaylist && (
            <div class="px-2 mb-2">
              <input
                type="text"
                autoFocus
                value={newPlaylistName}
                placeholder={dict.nav.playlistNamePlaceholder}
                onInput={(e) => setNewPlaylistName((e.currentTarget as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleCreatePlaylist();
                  } else if (e.key === 'Escape') {
                    setCreatingPlaylist(false);
                    setNewPlaylistName('');
                  }
                }}
                onBlur={() => void handleCreatePlaylist()}
                class="w-full px-2.5 py-1.5 text-xs rounded-md border border-[var(--tp-accent)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none"
              />
            </div>
          )}

          <div class="space-y-0.5">
            {playlists.map((pl) => {
              const viewId: LibraryViewId = `playlist:${pl.id}`;
              const active = activeView === viewId;
              return (
                <div
                  key={pl.id}
                  class={`group flex items-center justify-between rounded-lg px-3 py-2 text-xs transition-all ${
                    active
                      ? 'tp-card border-l-3 border-l-[var(--tp-accent)] text-[var(--tp-ink)] font-semibold'
                      : 'border border-transparent text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      activeViewSignal.value = viewId;
                    }}
                    class="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit font-inherit"
                  >
                    <span
                      class="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      style={{ backgroundColor: getPlaylistDotColor(pl.name) }}
                    />
                    <span class="truncate">{pl.name}</span>
                  </button>

                  <div class="flex items-center gap-1 shrink-0">
                    <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)]">
                      {pl.trackIds.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => void deletePlaylistAction(pl.id)}
                      aria-label={dict.library.deletePlaylist}
                      class="opacity-0 group-hover:opacity-100 tp-icon-btn w-5 h-5 text-[var(--tp-ink-muted)] hover:text-[var(--tp-danger)]"
                    >
                      <Trash2 size={12} strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Settings */}
      <div class="p-2.5 border-t border-[var(--tp-border)]">
        <button
          type="button"
          onClick={() => {
            settingsOpenSignal.value = true;
          }}
          class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
        >
          <Settings size={15} strokeWidth={1.8} />
          <span>{dict.app.settings}</span>
        </button>
      </div>
    </aside>
  );
}
