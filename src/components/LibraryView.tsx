import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Edit3,
  Film,
  FolderPlus,
  Heart,
  Info,
  LayoutGrid,
  List,
  ListMusic,
  ListPlus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Trash2,
  Upload,
} from 'lucide-preact';
import { useState } from 'preact/hooks';
import { interpolate, t } from '../i18n';
import {
  activeTrackIdSignal,
  activeViewSignal,
  addToQueue,
  addTrackToPlaylistAction,
  allBookmarksSignal,
  bookmarksByTrackSignal,
  busyImportingSignal,
  codecInspectorOpenSignal,
  confirmRemoveTrack,
  continueListeningTracksSignal,
  createPlaylistAction,
  deleteBookmarkAction,
  deletePlaylistAction,
  exportPlaylistAction,
  importMediaFiles,
  libraryGroupModeSignal,
  nowPlayingOpenSignal,
  playbackStatusSignal,
  playNextInQueue,
  playTrackFromList,
  playlistsSignal,
  removeConfirmTrackIdSignal,
  removeTrackFromPlaylistAction,
  reorderPlaylistAction,
  requestRemoveTrack,
  searchQuerySignal,
  seekTo,
  selectTrack,
  sortOptionSignal,
  streamDialogOpenSignal,
  tagEditorTrackIdSignal,
  toggleFavoriteAction,
  tracksByIdSignal,
  tracksSignal,
} from '../state/store';
import type { AudioTrack, LibraryGroupMode, Playlist, SortOption } from '../types/domain';
import { formatBitrateKbps, formatBookmarkStamp, formatDuration } from '../utils/formatters';
import { CoverArt, getPlaylistDotColor } from './CoverArt';
import { Dialog } from './ui/Dialog';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './ui/Popover';

type LibraryDisplayMode = 'grid' | 'list';

const VIEW_MODE_KEY = 'tapetomy-library-view';

function readInitialViewMode(): LibraryDisplayMode {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(VIEW_MODE_KEY) : null;
    if (saved === 'list' || saved === 'grid') return saved;
  } catch {
    // Ignore storage read error
  }
  return 'grid';
}

function getGroupKey(tr: AudioTrack, mode: LibraryGroupMode, fallback: string): string {
  switch (mode) {
    case 'artist':
      return tr.artist.trim() || fallback;
    case 'album':
      return tr.album.trim() || fallback;
    case 'genre':
      return tr.genre.trim() || fallback;
    case 'year':
      return tr.year ? String(tr.year) : fallback;
    case 'folder':
      return tr.folderPath.trim() || '/';
    default:
      return '';
  }
}

function TrackActionsMenu({
  track,
  playlists,
  activePlaylist,
}: {
  track: AudioTrack;
  playlists: Playlist[];
  activePlaylist: Playlist | null;
}) {
  const dict = t.value;

  return (
    <PopoverRoot>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Media options"
          class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)] shrink-0"
        >
          <MoreHorizontal size={16} strokeWidth={2} />
        </button>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent
          align="end"
          sideOffset={6}
          className="z-50 w-56 tp-card p-1.5 shadow-lg text-xs"
        >
          <button
            type="button"
            onClick={() => playNextInQueue(track.id)}
            class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
          >
            <ListPlus size={14} strokeWidth={1.9} />
            <span>{dict.library.playNext}</span>
          </button>

          <button
            type="button"
            onClick={() => addToQueue(track.id)}
            class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
          >
            <ListMusic size={14} strokeWidth={1.9} />
            <span>{dict.library.addToQueue}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              tagEditorTrackIdSignal.value = track.id;
            }}
            class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
          >
            <Edit3 size={14} strokeWidth={1.9} />
            <span>{dict.library.editTags}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTrackIdSignal.value !== track.id) {
                selectTrack(track.id, false);
              }
              codecInspectorOpenSignal.value = true;
            }}
            class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
          >
            <Info size={14} strokeWidth={1.9} />
            <span>{dict.library.mediaInfo}</span>
          </button>

          {playlists.length > 0 && (
            <div class="my-1 pt-1 border-t border-[var(--tp-border)]">
              <p class="px-3 py-1 tp-mono text-[10px] font-medium uppercase tracking-wider text-[var(--tp-ink-muted)]">
                {dict.library.addToPlaylist}
              </p>
              {playlists.map((pl) => {
                const inPl = pl.trackIds.includes(track.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() =>
                      void (inPl
                        ? removeTrackFromPlaylistAction(pl.id, track.id)
                        : addTrackToPlaylistAction(pl.id, track.id))
                    }
                    class="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
                  >
                    <span class="flex items-center gap-2 min-w-0">
                      <span
                        class="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: getPlaylistDotColor(pl.name) }}
                      />
                      <span class="truncate">{pl.name}</span>
                    </span>
                    {inPl && (
                      <Check
                        size={13}
                        strokeWidth={2.2}
                        class="text-[var(--tp-accent)] shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activePlaylist && (
            <button
              type="button"
              onClick={() => void removeTrackFromPlaylistAction(activePlaylist.id, track.id)}
              class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer border-t border-[var(--tp-border)] mt-1"
            >
              <Trash2 size={14} strokeWidth={1.9} />
              <span>{dict.app.delete}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => requestRemoveTrack(track.id)}
            class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-danger)] hover:bg-[var(--tp-danger-soft)] cursor-pointer mt-0.5"
          >
            <Trash2 size={14} strokeWidth={1.9} />
            <span>{dict.library.removeTrack}</span>
          </button>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  );
}

export function LibraryView({
  onImportFiles,
  onImportFolder,
  onImportPlaylist,
  mobilePlaylistsMode = false,
}: {
  onImportFiles: () => void;
  onImportFolder: () => void;
  onImportPlaylist: () => void;
  mobilePlaylistsMode?: boolean;
}) {
  const dict = t.value;
  const view = activeViewSignal.value;
  const groupMode = libraryGroupModeSignal.value;
  const allTracks = tracksSignal.value;
  const tracksMap = tracksByIdSignal.value;
  const playlists = playlistsSignal.value;
  const allBookmarks = allBookmarksSignal.value;
  const bookmarksByTrack = bookmarksByTrackSignal.value;
  const activeId = activeTrackIdSignal.value;
  const isPlaying = playbackStatusSignal.value === 'playing';
  const query = searchQuerySignal.value;
  const sortOption = sortOptionSignal.value;
  const isBusy = busyImportingSignal.value;
  const confirmRemoveId = removeConfirmTrackIdSignal.value;

  const [isDragging, setIsDragging] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [viewMode, setViewMode] = useState<LibraryDisplayMode>(readInitialViewMode);

  const changeViewMode = (mode: LibraryDisplayMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // Ignore
    }
  };

  const activePlaylistId = view.startsWith('playlist:') ? view.slice('playlist:'.length) : null;
  const activePlaylist = activePlaylistId
    ? playlists.find((pl) => pl.id === activePlaylistId) ?? null
    : null;

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      void importMediaFiles(files);
    }
  };

  // Mobile Playlists index view
  if (mobilePlaylistsMode && !activePlaylist) {
    return (
      <div class="p-4 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="tp-display text-xl font-bold">{dict.nav.playlists}</h2>
          <div class="flex items-center gap-2">
            <button type="button" onClick={onImportPlaylist} class="tp-btn px-2.5 py-1.5 text-xs">
              <ListPlus size={13} />
              <span>.m3u/.pls</span>
            </button>
            <span class="tp-badge">{playlists.length}</span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newPlaylistName.trim()) return;
            void createPlaylistAction(newPlaylistName.trim()).then(() => setNewPlaylistName(''));
          }}
          class="flex gap-2"
        >
          <input
            type="text"
            value={newPlaylistName}
            placeholder={dict.nav.playlistNamePlaceholder}
            onInput={(e) => setNewPlaylistName((e.currentTarget as HTMLInputElement).value)}
            class="flex-1 px-3 py-2 text-sm rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
          />
          <button type="submit" class="tp-btn-primary px-3.5 py-2 text-xs">
            <Plus size={14} strokeWidth={2.2} />
            <span>{dict.app.create}</span>
          </button>
        </form>

        {playlists.length === 0 ? (
          <div class="tp-card py-12 px-4 text-center text-sm text-[var(--tp-ink-muted)]">
            {dict.library.noPlaylists}
          </div>
        ) : (
          <div class="tp-card divide-y divide-[var(--tp-border)] overflow-hidden">
            {playlists.map((pl) => (
              <div key={pl.id} class="flex items-center justify-between px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    activeViewSignal.value = `playlist:${pl.id}`;
                  }}
                  class="flex items-center gap-3 flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
                >
                  <div
                    class="w-10 h-10 rounded-lg border border-[var(--tp-border)] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: getPlaylistDotColor(pl.name), color: '#FCFBF8' }}
                  >
                    <ListMusic size={18} strokeWidth={1.9} />
                  </div>
                  <div class="min-w-0">
                    <p class="tp-display text-sm font-bold truncate">{pl.name}</p>
                    <p class="tp-mono text-[11px] text-[var(--tp-ink-muted)] mt-0.5">
                      {interpolate(dict.library.trackCount, { count: pl.trackIds.length })}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void deletePlaylistAction(pl.id)}
                  aria-label={dict.library.deletePlaylist}
                  class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)] hover:text-[var(--tp-danger)]"
                >
                  <Trash2 size={15} strokeWidth={1.9} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Global Bookmarks View
  if (view === 'bookmarks') {
    const q = query.trim().toLowerCase();
    const filteredBookmarks = allBookmarks.filter((bm) => {
      if (!q) return true;
      return (
        bm.note.toLowerCase().includes(q) ||
        bm.trackTitle.toLowerCase().includes(q)
      );
    });

    return (
      <div class="p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <h2 class="tp-display text-xl sm:text-2xl font-bold">{dict.library.allBookmarks}</h2>
            <span class="tp-badge">{filteredBookmarks.length}</span>
          </div>
          <div class="relative w-full sm:w-64">
            <Search
              size={14}
              strokeWidth={2}
              class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tp-ink-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={query}
              placeholder={dict.nowPlaying.notesSearch}
              onInput={(e) => {
                searchQuerySignal.value = (e.currentTarget as HTMLInputElement).value;
              }}
              class="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
            />
          </div>
        </div>

        {filteredBookmarks.length === 0 ? (
          <div class="tp-card py-16 text-center text-sm text-[var(--tp-ink-muted)]">
            {dict.library.emptyBookmarks}
          </div>
        ) : (
          <div class="tp-card divide-y divide-[var(--tp-border)] overflow-hidden">
            {filteredBookmarks.map((bm) => {
              const tr = tracksMap.get(bm.trackId);
              const stamp = formatBookmarkStamp(bm.timestampSec, tr?.durationSec ?? 0);
              return (
                <div key={bm.id} class="p-3.5 flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (!tr) return;
                          if (activeId !== tr.id) {
                            selectTrack(tr.id, true);
                            setTimeout(() => seekTo(bm.timestampSec), 60);
                          } else {
                            seekTo(bm.timestampSec);
                          }
                          nowPlayingOpenSignal.value = true;
                        }}
                        class="px-2 py-0.5 rounded bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] text-xs font-semibold tp-mono border-0 cursor-pointer"
                      >
                        {stamp}
                      </button>
                      <span class="text-xs font-medium text-[var(--tp-ink-muted)] truncate">
                        {tr?.title || bm.trackTitle}
                      </span>
                    </div>
                    <p class="mt-1.5 text-sm text-[var(--tp-ink)] leading-relaxed">
                      {bm.note.trim() || dict.library.allBookmarks}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void deleteBookmarkAction(bm.id)}
                    aria-label={dict.app.delete}
                    class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)] hover:text-[var(--tp-danger)] shrink-0"
                  >
                    <Trash2 size={14} strokeWidth={1.9} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Compute source list for active view
  let sourceTracks: AudioTrack[] = allTracks;
  let heading = dict.library.allTracks;

  if (view === 'videos') {
    sourceTracks = allTracks.filter((tr) => tr.mediaKind === 'video');
    heading = dict.library.videos;
  } else if (view === 'streams') {
    sourceTracks = allTracks.filter((tr) => tr.sourceType === 'stream');
    heading = dict.library.streams;
  } else if (view === 'continue') {
    sourceTracks = continueListeningTracksSignal.value;
    heading = dict.library.continueListening;
  } else if (view === 'favorites') {
    sourceTracks = allTracks.filter((tr) => tr.favorite);
    heading = dict.library.favorites;
  } else if (activePlaylist) {
    heading = activePlaylist.name;
    sourceTracks = activePlaylist.trackIds
      .map((id) => tracksMap.get(id))
      .filter((tr): tr is AudioTrack => Boolean(tr));
  }

  // Filter + Sort (preserve manual playlist order when sort is recent inside a playlist)
  const q = query.trim().toLowerCase();
  const filtered = sourceTracks.filter((tr) => {
    if (!q) return true;
    return (
      tr.title.toLowerCase().includes(q) ||
      tr.artist.toLowerCase().includes(q) ||
      tr.album.toLowerCase().includes(q) ||
      tr.genre.toLowerCase().includes(q) ||
      tr.folderPath.toLowerCase().includes(q)
    );
  });

  const sorted =
    activePlaylist && sortOption === 'recent'
      ? filtered
      : [...filtered].sort((a, b) => {
          if (sortOption === 'title') return a.title.localeCompare(b.title);
          if (sortOption === 'artist') return a.artist.localeCompare(b.artist);
          if (sortOption === 'duration') return b.durationSec - a.durationSec;
          if (sortOption === 'year') return (b.year ?? 0) - (a.year ?? 0);
          if (sortOption === 'progress') {
            const pa = a.durationSec > 0 ? a.playbackPosition / a.durationSec : 0;
            const pb = b.durationSec > 0 ? b.playbackPosition / b.durationSec : 0;
            return pb - pa;
          }
          return b.addedAt - a.addedAt;
        });

  const listIds = sorted.map((tr) => tr.id);
  const confirmTrack = confirmRemoveId ? tracksMap.get(confirmRemoveId) ?? null : null;
  const confirmBookmarksCount = confirmRemoveId
    ? (bookmarksByTrack[confirmRemoveId]?.length ?? 0)
    : 0;

  const continueList = continueListeningTracksSignal.value;
  const videoCount = allTracks.filter((tr) => tr.mediaKind === 'video').length;
  const streamCount = allTracks.filter((tr) => tr.sourceType === 'stream').length;
  const favCount = allTracks.filter((tr) => tr.favorite).length;
  const showMobileFilterRibbon =
    view === 'all' ||
    view === 'videos' ||
    view === 'streams' ||
    view === 'continue' ||
    view === 'favorites';

  // Group items when groupMode !== 'none'
  const groupedSections: Array<{ label: string; items: AudioTrack[] }> = [];
  if (groupMode === 'none' || activePlaylist) {
    groupedSections.push({ label: '', items: sorted });
  } else {
    const map = new Map<string, AudioTrack[]>();
    for (const tr of sorted) {
      const k = getGroupKey(tr, groupMode, dict.library.unknownGroup);
      const arr = map.get(k);
      if (arr) arr.push(tr);
      else map.set(k, [tr]);
    }
    for (const [label, items] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      groupedSections.push({ label, items });
    }
  }

  const movePlaylistTrack = (idx: number, dir: 'up' | 'down') => {
    if (!activePlaylist) return;
    const ids = [...activePlaylist.trackIds];
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || idx >= ids.length || target < 0 || target >= ids.length) return;
    const [item] = ids.splice(idx, 1);
    ids.splice(target, 0, item);
    void reorderPlaylistAction(activePlaylist.id, ids);
  };

  const renderSectionItems = (items: AudioTrack[]) =>
    viewMode === 'grid' ? (
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {items.map((tr) => {
          const isActive = tr.id === activeId;
          const bmCount = bookmarksByTrack[tr.id]?.length ?? 0;
          const progressPct =
            tr.durationSec > 0
              ? Math.min(100, Math.round((tr.playbackPosition / tr.durationSec) * 100))
              : 0;

          return (
            <article
              key={tr.id}
              class={`tp-card tp-card-interactive p-2.5 flex flex-col ${
                isActive ? 'ring-1 ring-[var(--tp-accent)] border-[var(--tp-accent)]' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => playTrackFromList(tr.id, listIds)}
                class="group text-left bg-transparent border-0 p-0 cursor-pointer text-inherit w-full"
              >
                <div class="relative">
                  <CoverArt
                    title={tr.title}
                    artworkDataUrl={tr.artworkDataUrl}
                    size="full"
                    mediaKind={tr.mediaKind}
                  />

                  {tr.mediaKind === 'video' && (
                    <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[#FCFBF8] tp-mono text-[9px] flex items-center gap-1">
                      <Film size={10} />
                      <span>{tr.videoHeight ? `${tr.videoHeight}p` : 'VIDEO'}</span>
                    </span>
                  )}

                  {tr.sourceType === 'stream' && (
                    <span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[var(--tp-teal)] text-[#FCFBF8] tp-mono text-[9px]">
                      LIVE
                    </span>
                  )}

                  <span
                    class={`absolute bottom-1.5 right-1.5 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all ${
                      isActive
                        ? 'bg-[var(--tp-accent)] text-[var(--tp-accent-ink)] opacity-100'
                        : 'bg-[var(--tp-surface)]/95 text-[var(--tp-ink)] border border-[var(--tp-border)] opacity-90 md:opacity-0 md:group-hover:opacity-100'
                    }`}
                  >
                    {isActive && isPlaying ? (
                      <Pause size={13} fill="currentColor" />
                    ) : (
                      <Play size={13} fill="currentColor" class="ml-0.5" />
                    )}
                  </span>

                  {progressPct > 0 && !tr.completed && (
                    <div class="absolute bottom-0 left-0 right-0 h-1 bg-black/25 rounded-b-lg overflow-hidden">
                      <div
                        class="h-full bg-[var(--tp-accent)]"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}
                </div>

                <div class="mt-2.5 mb-2 px-0.5">
                  <p
                    class={`tp-display text-sm font-bold truncate ${
                      isActive ? 'text-[var(--tp-accent)]' : ''
                    }`}
                  >
                    {tr.title}
                  </p>
                  <p class="text-xs text-[var(--tp-ink-muted)] truncate mt-0.5">
                    {tr.artist || dict.library.unknownArtist}
                  </p>
                </div>
              </button>

              <div class="mt-auto pt-2 px-0.5 flex items-center justify-between gap-1 border-t border-[var(--tp-border)]/70">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="tp-mono text-[10px] text-[var(--tp-ink-muted)]">
                    {tr.durationSec > 0 ? formatDuration(tr.durationSec) : 'STREAM'}
                  </span>
                  {bmCount > 0 && (
                    <span class="tp-mono text-[10px] px-1 rounded bg-[var(--tp-accent-soft)] text-[var(--tp-accent)]">
                      {bmCount}★
                    </span>
                  )}
                </div>

                <div class="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => void toggleFavoriteAction(tr.id)}
                    aria-label={dict.library.favorite}
                    class={`tp-icon-btn w-7 h-7 ${
                      tr.favorite ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                    }`}
                  >
                    <Heart
                      size={13}
                      strokeWidth={2}
                      fill={tr.favorite ? 'currentColor' : 'none'}
                    />
                  </button>
                  <TrackActionsMenu
                    track={tr}
                    playlists={playlists}
                    activePlaylist={activePlaylist}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div class="tp-card divide-y divide-[var(--tp-border)] overflow-hidden">
        {items.map((tr, idx) => {
          const isActive = tr.id === activeId;
          const bmCount = bookmarksByTrack[tr.id]?.length ?? 0;
          const progressPct =
            tr.durationSec > 0
              ? Math.min(100, Math.round((tr.playbackPosition / tr.durationSec) * 100))
              : 0;
          const techMeta = [
            tr.mediaKind === 'video' && tr.videoHeight ? `${tr.videoHeight}p` : '',
            tr.codec,
            formatBitrateKbps(tr.bitrate),
          ]
            .filter(Boolean)
            .join(' · ');
          const rowNum = String(idx + 1).padStart(2, '0');
          const playlistIndex = activePlaylist ? activePlaylist.trackIds.indexOf(tr.id) : -1;

          return (
            <div
              key={tr.id}
              class={`flex items-center gap-3 px-3.5 py-2.5 transition-colors border-l-3 ${
                isActive
                  ? 'bg-[var(--tp-accent-soft)]/50 border-l-[var(--tp-accent)]'
                  : 'border-l-transparent hover:bg-[var(--tp-surface-muted)]/55'
              }`}
            >
              <span class="hidden sm:inline-block tp-mono text-[11px] text-[var(--tp-ink-muted)] w-6 shrink-0">
                {rowNum}
              </span>

              <button
                type="button"
                onClick={() => playTrackFromList(tr.id, listIds)}
                class="flex items-center gap-3 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
              >
                <div class="relative shrink-0">
                  <CoverArt
                    title={tr.title}
                    artworkDataUrl={tr.artworkDataUrl}
                    size="sm"
                    mediaKind={tr.mediaKind}
                  />
                  {isActive && isPlaying && (
                    <span class="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--tp-accent)] text-[var(--tp-accent-ink)] flex items-center justify-center">
                      <Play size={8} fill="currentColor" class="ml-0.5" />
                    </span>
                  )}
                </div>

                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <p
                      class={`tp-display text-sm font-semibold truncate ${
                        isActive ? 'text-[var(--tp-accent)] font-bold' : ''
                      }`}
                    >
                      {tr.title}
                    </p>
                    {tr.mediaKind === 'video' && (
                      <span class="tp-badge text-[9px] shrink-0">VIDEO</span>
                    )}
                    {tr.completed && (
                      <Check size={12} strokeWidth={2.5} class="text-[var(--tp-teal)] shrink-0" />
                    )}
                  </div>

                  <div class="mt-0.5 flex items-center gap-2 text-xs text-[var(--tp-ink-muted)] truncate">
                    <span class="truncate">{tr.artist || dict.library.unknownArtist}</span>
                    {tr.album && (
                      <>
                        <span>·</span>
                        <span class="truncate hidden sm:inline">{tr.album}</span>
                      </>
                    )}
                    {techMeta && (
                      <>
                        <span class="hidden lg:inline">·</span>
                        <span class="hidden lg:inline tp-mono text-[11px]">{techMeta}</span>
                      </>
                    )}
                    {bmCount > 0 && (
                      <>
                        <span>·</span>
                        <span class="tp-mono text-[11px] text-[var(--tp-accent)]">
                          {bmCount}★
                        </span>
                      </>
                    )}
                  </div>

                  {progressPct > 0 && !tr.completed && (
                    <div class="mt-1.5 h-0.5 max-w-[180px] rounded-full bg-[var(--tp-border)] overflow-hidden">
                      <div
                        class="h-full bg-[var(--tp-accent)]"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              </button>

              {activePlaylist && sortOption === 'recent' && !q && (
                <div class="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={playlistIndex <= 0}
                    onClick={() => movePlaylistTrack(playlistIndex, 'up')}
                    class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
                    aria-label="Move up"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={playlistIndex < 0 || playlistIndex >= activePlaylist.trackIds.length - 1}
                    onClick={() => movePlaylistTrack(playlistIndex, 'down')}
                    class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
                    aria-label="Move down"
                  >
                    <ArrowDown size={13} />
                  </button>
                </div>
              )}

              <span class="hidden sm:inline tp-mono text-xs text-[var(--tp-ink-muted)] shrink-0 mr-1">
                {tr.durationSec > 0 ? formatDuration(tr.durationSec) : 'LIVE'}
              </span>

              <button
                type="button"
                onClick={() => void toggleFavoriteAction(tr.id)}
                aria-label={dict.library.favorite}
                class={`tp-icon-btn w-8 h-8 shrink-0 ${
                  tr.favorite ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                }`}
              >
                <Heart
                  size={15}
                  strokeWidth={2}
                  fill={tr.favorite ? 'currentColor' : 'none'}
                />
              </button>

              <TrackActionsMenu
                track={tr}
                playlists={playlists}
                activePlaylist={activePlaylist}
              />
            </div>
          );
        })}
      </div>
    );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      class={`p-3.5 sm:p-6 space-y-5 min-h-full transition-colors ${
        isDragging ? 'bg-[var(--tp-accent-soft)]/30' : ''
      }`}
    >
      {/* Top Toolbar */}
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div class="flex items-center justify-between lg:justify-start gap-2.5 min-w-0">
          <div class="flex items-center gap-2 min-w-0">
            {activePlaylist && (
              <button
                type="button"
                onClick={() => {
                  activeViewSignal.value = 'all';
                }}
                class="md:hidden tp-btn px-2.5 py-1 text-xs"
              >
                ←
              </button>
            )}
            <h2 class="tp-display text-xl sm:text-2xl font-bold truncate">{heading}</h2>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            {activePlaylist && (
              <>
                <button
                  type="button"
                  onClick={() => exportPlaylistAction(activePlaylist.id, 'm3u')}
                  class="tp-btn px-2 py-1 text-[11px] tp-mono"
                  title={dict.library.exportM3u}
                >
                  <Download size={11} />
                  <span>.m3u</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportPlaylistAction(activePlaylist.id, 'pls')}
                  class="tp-btn px-2 py-1 text-[11px] tp-mono"
                  title={dict.library.exportPls}
                >
                  <Download size={11} />
                  <span>.pls</span>
                </button>
              </>
            )}
            <span class="tp-badge">
              {interpolate(dict.library.trackCount, { count: sorted.length })}
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div class="relative flex-1 min-w-[140px] sm:w-48">
            <Search
              size={14}
              strokeWidth={2}
              class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tp-ink-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={query}
              placeholder={dict.library.searchPlaceholder}
              onInput={(e) => {
                searchQuerySignal.value = (e.currentTarget as HTMLInputElement).value;
              }}
              class="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
            />
          </div>

          {!activePlaylist && (
            <select
              aria-label={dict.library.groupLabel}
              value={groupMode}
              onChange={(e) => {
                libraryGroupModeSignal.value = (e.currentTarget as HTMLSelectElement)
                  .value as LibraryGroupMode;
              }}
              class="h-9 px-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)] cursor-pointer shrink-0"
            >
              <option value="none">{dict.library.groupNone}</option>
              <option value="artist">{dict.library.groupArtist}</option>
              <option value="album">{dict.library.groupAlbum}</option>
              <option value="genre">{dict.library.groupGenre}</option>
              <option value="year">{dict.library.groupYear}</option>
              <option value="folder">{dict.library.groupFolder}</option>
            </select>
          )}

          <select
            aria-label={dict.library.sortLabel}
            value={sortOption}
            onChange={(e) => {
              sortOptionSignal.value = (e.currentTarget as HTMLSelectElement).value as SortOption;
            }}
            class="h-9 px-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)] cursor-pointer shrink-0"
          >
            <option value="recent">{dict.library.sortRecent}</option>
            <option value="title">{dict.library.sortTitle}</option>
            <option value="artist">{dict.library.sortArtist}</option>
            <option value="duration">{dict.library.sortDuration}</option>
            <option value="year">{dict.library.sortYear}</option>
            <option value="progress">{dict.library.sortProgress}</option>
          </select>

          <div
            class="inline-flex h-9 items-center rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] p-0.5 shrink-0"
            role="group"
            aria-label={`${dict.library.viewGrid} / ${dict.library.viewList}`}
          >
            <button
              type="button"
              onClick={() => changeViewMode('grid')}
              aria-label={dict.library.viewGrid}
              title={dict.library.viewGrid}
              class={`h-7.5 px-2 rounded-md border-0 cursor-pointer flex items-center gap-1 text-[11px] font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--tp-surface)] text-[var(--tp-ink)] shadow-xs'
                  : 'bg-transparent text-[var(--tp-ink-muted)]'
              }`}
            >
              <LayoutGrid size={13} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => changeViewMode('list')}
              aria-label={dict.library.viewList}
              title={dict.library.viewList}
              class={`h-7.5 px-2 rounded-md border-0 cursor-pointer flex items-center gap-1 text-[11px] font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--tp-surface)] text-[var(--tp-ink)] shadow-xs'
                  : 'bg-transparent text-[var(--tp-ink-muted)]'
              }`}
            >
              <List size={13} strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Quick-Filter Ribbon */}
      {showMobileFilterRibbon && allTracks.length > 0 && (
        <div class="flex md:hidden items-center gap-2 overflow-x-auto tp-no-scrollbar -mx-3.5 px-3.5 pb-0.5">
          {(
            [
              { id: 'all', label: dict.library.allTracks, count: allTracks.length },
              { id: 'videos', label: dict.nav.videos, count: videoCount },
              { id: 'streams', label: dict.nav.streams, count: streamCount },
              { id: 'continue', label: dict.nav.continue, count: continueList.length },
              { id: 'favorites', label: dict.nav.favorites, count: favCount },
            ] as const
          ).map((chip) => {
            const active = view === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  activeViewSignal.value = chip.id;
                }}
                class={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--tp-accent)] text-[var(--tp-accent-ink)] border border-transparent'
                    : 'bg-[var(--tp-surface)] text-[var(--tp-ink)] border border-[var(--tp-border)]'
                }`}
              >
                <span>{chip.label}</span>
                <span class={`tp-mono text-[10px] ${active ? 'opacity-85' : 'text-[var(--tp-ink-muted)]'}`}>
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isBusy && (
        <div class="tp-card px-4 py-2.5 text-xs font-medium text-[var(--tp-ink-muted)]">
          {dict.library.importing}
        </div>
      )}

      {/* Continue Playing Shelf */}
      {view === 'all' && !q && continueList.length > 0 && groupMode === 'none' && (
        <section class="space-y-2.5">
          <span class="tp-badge">{dict.library.continueListening}</span>

          <div class="flex gap-3 overflow-x-auto snap-x snap-mandatory tp-no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 pb-1">
            {continueList.slice(0, 4).map((tr) => {
              const pct =
                tr.durationSec > 0
                  ? Math.min(100, Math.round((tr.playbackPosition / tr.durationSec) * 100))
                  : 0;
              return (
                <button
                  key={`cont-${tr.id}`}
                  type="button"
                  onClick={() => playTrackFromList(tr.id, listIds)}
                  class="w-[82vw] max-w-[300px] sm:w-72 shrink-0 snap-start tp-card tp-card-interactive p-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <CoverArt
                    title={tr.title}
                    artworkDataUrl={tr.artworkDataUrl}
                    size="sm"
                    mediaKind={tr.mediaKind}
                  />
                  <div class="min-w-0 flex-1">
                    <p class="tp-display text-xs font-bold truncate">{tr.title}</p>
                    <p class="text-[11px] text-[var(--tp-ink-muted)] tp-mono mt-0.5">
                      {formatDuration(tr.playbackPosition)} / {formatDuration(tr.durationSec)}
                    </p>
                    <div class="mt-1.5 h-1 w-full rounded-full bg-[var(--tp-surface-muted)] overflow-hidden">
                      <div class="h-full bg-[var(--tp-accent)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Media Collection or Empty State */}
      {allTracks.length === 0 ? (
        <div class="py-10 sm:py-14 px-2 flex justify-center">
          <div class="tp-card max-w-md w-full px-6 py-10 text-center space-y-4">
            <div class="w-16 h-16 rounded-full mx-auto bg-[var(--tp-surface-muted)] border border-[var(--tp-border)] flex items-center justify-center">
              <img src="/favicon.svg" alt="" class="w-10 h-10 rounded-lg" />
            </div>
            <div>
              <span class="tp-badge">TAPETOMY · HI-FI DECK</span>
              <h3 class="tp-display mt-3 text-xl font-bold">{dict.library.emptyTitle}</h3>
              <p class="mt-2 text-sm text-[var(--tp-ink-muted)] leading-relaxed">
                {dict.library.emptyBody}
              </p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" onClick={onImportFiles} class="tp-btn-primary px-4 py-2 text-xs">
                <Upload size={14} strokeWidth={2.1} />
                <span>{dict.nav.importFiles}</span>
              </button>
              <button type="button" onClick={onImportFolder} class="tp-btn px-4 py-2 text-xs">
                <FolderPlus size={14} strokeWidth={2} />
                <span>{dict.nav.importFolder}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  streamDialogOpenSignal.value = true;
                }}
                class="tp-btn px-4 py-2 text-xs"
              >
                <Radio size={14} strokeWidth={2} />
                <span>{dict.nav.addStream}</span>
              </button>
            </div>
          </div>
        </div>
      ) : sorted.length === 0 ? (
        <div class="tp-card py-14 text-center text-sm text-[var(--tp-ink-muted)]">
          {activePlaylist ? dict.library.emptyPlaylist : dict.library.noResults}
        </div>
      ) : (
        <div class="space-y-6">
          {groupedSections.map((sec) => (
            <section key={sec.label || 'all'} class="space-y-3">
              {sec.label && (
                <div class="flex items-center justify-between border-b border-[var(--tp-border)] pb-1.5">
                  <h3 class="tp-display text-sm font-bold">{sec.label}</h3>
                  <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)]">
                    {sec.items.length}
                  </span>
                </div>
              )}
              {renderSectionItems(sec.items)}
            </section>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmTrack)}
        onOpenChange={(open) => {
          if (!open) removeConfirmTrackIdSignal.value = null;
        }}
        title={
          confirmTrack
            ? interpolate(dict.library.removeConfirmTitle, { title: confirmTrack.title })
            : ''
        }
        maxWidthClass="max-w-md"
        closeLabel={dict.app.close}
      >
        {confirmTrack && (
          <div class="space-y-4">
            <p class="text-sm text-[var(--tp-ink-muted)] leading-relaxed">
              {interpolate(dict.library.removeConfirmBody, { count: confirmBookmarksCount })}
            </p>
            <div class="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void confirmRemoveTrack(confirmTrack.id, true)}
                class="tp-btn-primary py-2.5 px-4 text-xs sm:text-sm w-full"
              >
                <span>{dict.library.removeExportAndDelete}</span>
              </button>
              <button
                type="button"
                onClick={() => void confirmRemoveTrack(confirmTrack.id, false)}
                class="tp-btn py-2.5 px-4 text-xs sm:text-sm w-full"
                style={{ color: 'var(--tp-danger)' }}
              >
                <span>{dict.library.removeDeleteAll}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  removeConfirmTrackIdSignal.value = null;
                }}
                class="tp-btn py-2 px-4 text-xs sm:text-sm w-full"
              >
                <span>{dict.app.cancel}</span>
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
