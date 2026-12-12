import {
  Check,
  FolderPlus,
  Heart,
  ListMusic,
  ListPlus,
  MoreHorizontal,
  Music,
  Play,
  Plus,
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
  confirmRemoveTrack,
  continueListeningTracksSignal,
  createPlaylistAction,
  deleteBookmarkAction,
  deletePlaylistAction,
  importAudioFiles,
  nowPlayingOpenSignal,
  playbackStatusSignal,
  playNextInQueue,
  playTrackFromList,
  playlistsSignal,
  removeConfirmTrackIdSignal,
  removeTrackFromPlaylistAction,
  requestRemoveTrack,
  searchQuerySignal,
  seekTo,
  selectTrack,
  sortOptionSignal,
  toggleFavoriteAction,
  tracksByIdSignal,
  tracksSignal,
} from '../state/store';
import type { AudioTrack, SortOption } from '../types/domain';
import { formatBitrateKbps, formatBookmarkStamp, formatDuration } from '../utils/formatters';
import { CoverArt } from './CoverArt';
import { Dialog } from './ui/Dialog';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './ui/Popover';

export function LibraryView({
  onImportFiles,
  onImportFolder,
  mobilePlaylistsMode = false,
}: {
  onImportFiles: () => void;
  onImportFolder: () => void;
  mobilePlaylistsMode?: boolean;
}) {
  const dict = t.value;
  const view = activeViewSignal.value;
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

  const activePlaylistId = view.startsWith('playlist:') ? view.slice('playlist:'.length) : null;
  const activePlaylist = activePlaylistId
    ? playlists.find((pl) => pl.id === activePlaylistId) ?? null
    : null;

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      void importAudioFiles(files);
    }
  };

  // Mobile Playlists index view
  if (mobilePlaylistsMode && !activePlaylist) {
    return (
      <div class="p-4 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-bold tracking-tight">{dict.nav.playlists}</h2>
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
          <div class="py-12 text-center text-sm text-[var(--tp-ink-muted)]">
            {dict.library.noPlaylists}
          </div>
        ) : (
          <div class="divide-y divide-[var(--tp-border)] border border-[var(--tp-border)] rounded-xl bg-[var(--tp-surface)]">
            {playlists.map((pl) => (
              <div key={pl.id} class="flex items-center justify-between px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    activeViewSignal.value = `playlist:${pl.id}`;
                  }}
                  class="flex items-center gap-3 flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
                >
                  <div class="w-10 h-10 rounded-lg bg-[var(--tp-surface-muted)] border border-[var(--tp-border)] flex items-center justify-center text-[var(--tp-ink-muted)]">
                    <ListMusic size={18} strokeWidth={1.8} />
                  </div>
                  <div class="min-w-0">
                    <p class="text-sm font-semibold truncate">{pl.name}</p>
                    <p class="text-xs text-[var(--tp-ink-muted)] tp-tabular">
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
          <h2 class="text-xl font-bold tracking-tight">{dict.library.allBookmarks}</h2>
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
          <div class="py-16 text-center text-sm text-[var(--tp-ink-muted)]">
            {dict.library.emptyBookmarks}
          </div>
        ) : (
          <div class="divide-y divide-[var(--tp-border)] border border-[var(--tp-border)] rounded-xl bg-[var(--tp-surface)]">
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
                        class="px-2 py-0.5 rounded-md bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] text-xs font-semibold tp-tabular border-0 cursor-pointer"
                      >
                        {stamp}
                      </button>
                      <span class="text-xs font-medium text-[var(--tp-ink-muted)] truncate">
                        {tr?.title || bm.trackTitle}
                      </span>
                    </div>
                    <p class="mt-1.5 text-sm text-[var(--tp-ink)]">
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

  // Compute source track list for active library view
  let sourceTracks: AudioTrack[] = allTracks;
  let heading = dict.library.allTracks;

  if (view === 'continue') {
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

  // Filter + Sort
  const q = query.trim().toLowerCase();
  const filtered = sourceTracks.filter((tr) => {
    if (!q) return true;
    return (
      tr.title.toLowerCase().includes(q) ||
      tr.artist.toLowerCase().includes(q) ||
      tr.album.toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortOption === 'title') return a.title.localeCompare(b.title);
    if (sortOption === 'duration') return b.durationSec - a.durationSec;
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

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      class={`p-4 sm:p-6 space-y-5 min-h-full transition-colors ${
        isDragging ? 'bg-[var(--tp-accent-soft)]/30' : ''
      }`}
    >
      {/* Top Toolbar */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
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
          <h2 class="text-xl font-bold tracking-tight truncate">{heading}</h2>
          <span class="tp-tabular text-xs text-[var(--tp-ink-muted)] shrink-0">
            {interpolate(dict.library.trackCount, { count: sorted.length })}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative flex-1 sm:w-56">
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
              class="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
            />
          </div>

          <select
            aria-label={dict.library.sortLabel}
            value={sortOption}
            onChange={(e) => {
              sortOptionSignal.value = (e.currentTarget as HTMLSelectElement).value as SortOption;
            }}
            class="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)] cursor-pointer"
          >
            <option value="recent">{dict.library.sortRecent}</option>
            <option value="title">{dict.library.sortTitle}</option>
            <option value="duration">{dict.library.sortDuration}</option>
            <option value="progress">{dict.library.sortProgress}</option>
          </select>

          <button
            type="button"
            onClick={onImportFiles}
            class="md:hidden tp-btn-primary px-3 py-1.5 text-xs"
          >
            <Upload size={13} strokeWidth={2.1} />
            <span>{dict.nav.importFiles}</span>
          </button>
        </div>
      </div>

      {isBusy && (
        <div class="px-3.5 py-2.5 rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] text-xs font-medium text-[var(--tp-ink-muted)]">
          {dict.library.importing}
        </div>
      )}

      {/* Continue Listening Shelf (shown on All Tracks when in-progress items exist) */}
      {view === 'all' && !q && continueListeningTracksSignal.value.length > 0 && (
        <section class="space-y-2.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--tp-ink-muted)]">
            {dict.library.continueListening}
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {continueListeningTracksSignal.value.slice(0, 3).map((tr) => {
              const pct =
                tr.durationSec > 0
                  ? Math.min(100, Math.round((tr.playbackPosition / tr.durationSec) * 100))
                  : 0;
              return (
                <button
                  key={`cont-${tr.id}`}
                  type="button"
                  onClick={() => playTrackFromList(tr.id, listIds)}
                  class="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--tp-border)] bg-[var(--tp-surface)] hover:bg-[var(--tp-surface-hover)] text-left cursor-pointer transition-colors"
                >
                  <CoverArt title={tr.title} artworkDataUrl={tr.artworkDataUrl} size="sm" />
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold truncate">{tr.title}</p>
                    <p class="text-[11px] text-[var(--tp-ink-muted)] tp-tabular mt-0.5">
                      {formatDuration(tr.playbackPosition)} / {formatDuration(tr.durationSec)}
                    </p>
                    <div class="mt-1.5 h-1 w-full rounded-full bg-[var(--tp-border)] overflow-hidden">
                      <div
                        class="h-full bg-[var(--tp-accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Track List / Empty State */}
      {allTracks.length === 0 ? (
        <div class="py-16 px-4 text-center rounded-2xl border border-dashed border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/35">
          <div class="w-12 h-12 rounded-full bg-[var(--tp-surface)] border border-[var(--tp-border)] mx-auto flex items-center justify-center text-[var(--tp-ink-muted)]">
            <Music size={22} strokeWidth={1.8} />
          </div>
          <h3 class="mt-4 text-base font-semibold">{dict.library.emptyTitle}</h3>
          <p class="mt-1.5 text-sm text-[var(--tp-ink-muted)] max-w-sm mx-auto">
            {dict.library.emptyBody}
          </p>
          <div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={onImportFiles} class="tp-btn-primary px-4 py-2 text-xs">
              <Upload size={14} strokeWidth={2.1} />
              <span>{dict.nav.importFiles}</span>
            </button>
            <button type="button" onClick={onImportFolder} class="tp-btn px-4 py-2 text-xs">
              <FolderPlus size={14} strokeWidth={2} />
              <span>{dict.nav.importFolder}</span>
            </button>
          </div>
        </div>
      ) : sorted.length === 0 ? (
        <div class="py-14 text-center text-sm text-[var(--tp-ink-muted)]">
          {activePlaylist ? dict.library.emptyPlaylist : dict.library.noResults}
        </div>
      ) : (
        <div class="divide-y divide-[var(--tp-border)] border border-[var(--tp-border)] rounded-xl bg-[var(--tp-surface)]">
          {sorted.map((tr) => {
            const isActive = tr.id === activeId;
            const bmCount = bookmarksByTrack[tr.id]?.length ?? 0;
            const progressPct =
              tr.durationSec > 0
                ? Math.min(100, Math.round((tr.playbackPosition / tr.durationSec) * 100))
                : 0;
            const techMeta = [tr.codec, formatBitrateKbps(tr.bitrate)].filter(Boolean).join(' · ');

            return (
              <div
                key={tr.id}
                class={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                  isActive
                    ? 'bg-[var(--tp-accent-soft)]/45'
                    : 'hover:bg-[var(--tp-surface-muted)]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => playTrackFromList(tr.id, listIds)}
                  class="flex items-center gap-3 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
                >
                  <div class="relative shrink-0">
                    <CoverArt title={tr.title} artworkDataUrl={tr.artworkDataUrl} size="sm" />
                    {isActive && isPlaying && (
                      <span class="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--tp-accent)] text-white flex items-center justify-center">
                        <Play size={8} fill="currentColor" class="ml-0.5" />
                      </span>
                    )}
                  </div>

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <p
                        class={`text-sm font-medium truncate ${
                          isActive ? 'text-[var(--tp-accent)] font-semibold' : ''
                        }`}
                      >
                        {tr.title}
                      </p>
                      {tr.completed && (
                        <span class="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--tp-surface-muted)] text-[10px] font-medium text-[var(--tp-ink-muted)] shrink-0">
                          <Check size={10} strokeWidth={2.5} />
                          {dict.library.doneBadge}
                        </span>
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
                          <span class="hidden lg:inline tp-tabular text-[11px]">{techMeta}</span>
                        </>
                      )}
                      {bmCount > 0 && (
                        <>
                          <span>·</span>
                          <span class="tp-tabular text-[11px] text-[var(--tp-accent)]">
                            {bmCount}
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

                <span class="hidden sm:inline tp-tabular text-xs text-[var(--tp-ink-muted)] shrink-0 mr-1">
                  {formatDuration(tr.durationSec)}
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

                {/* Track Actions Popover */}
                <PopoverRoot>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Track options"
                      class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)] shrink-0"
                    >
                      <MoreHorizontal size={16} strokeWidth={2} />
                    </button>
                  </PopoverTrigger>
                  <PopoverPortal>
                    <PopoverContent
                      align="end"
                      sideOffset={6}
                      className="z-50 w-52 rounded-xl border border-[var(--tp-border)] bg-[var(--tp-surface)] p-1.5 shadow-lg text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => playNextInQueue(tr.id)}
                        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
                      >
                        <ListPlus size={14} strokeWidth={1.9} />
                        <span>{dict.library.playNext}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => addToQueue(tr.id)}
                        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
                      >
                        <ListMusic size={14} strokeWidth={1.9} />
                        <span>{dict.library.addToQueue}</span>
                      </button>

                      {playlists.length > 0 && (
                        <div class="my-1 pt-1 border-t border-[var(--tp-border)]">
                          <p class="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--tp-ink-muted)]">
                            {dict.library.addToPlaylist}
                          </p>
                          {playlists.map((pl) => {
                            const inPl = pl.trackIds.includes(tr.id);
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                onClick={() =>
                                  void (inPl
                                    ? removeTrackFromPlaylistAction(pl.id, tr.id)
                                    : addTrackToPlaylistAction(pl.id, tr.id))
                                }
                                class="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer"
                              >
                                <span class="truncate">{pl.name}</span>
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
                          onClick={() =>
                            void removeTrackFromPlaylistAction(activePlaylist.id, tr.id)
                          }
                          class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)] cursor-pointer border-t border-[var(--tp-border)] mt-1"
                        >
                          <Trash2 size={14} strokeWidth={1.9} />
                          <span>{dict.app.delete}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => requestRemoveTrack(tr.id)}
                        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left bg-transparent border-0 text-[var(--tp-danger)] hover:bg-[var(--tp-danger-soft)] cursor-pointer mt-0.5"
                      >
                        <Trash2 size={14} strokeWidth={1.9} />
                        <span>{dict.library.removeTrack}</span>
                      </button>
                    </PopoverContent>
                  </PopoverPortal>
                </PopoverRoot>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Dialog when Bookmarks exist */}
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
