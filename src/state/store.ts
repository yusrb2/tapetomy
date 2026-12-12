import { computed, signal } from '@preact/signals';
import {
  extractAudioDuration,
  extractVideoProbe,
  extractWaveformPeaks,
  readAudioMetadata,
} from '../audio/metadata';
import { PlayerEngine } from '../audio/playerEngine';
import {
  registerRuntimeMediaBlob,
  resolvePlayableBlob,
  unregisterRuntimeMediaBlob,
} from '../audio/runtimeMedia';
import {
  DEFAULT_HOTKEYS,
  DEFAULT_PREFERENCES,
  DEFAULT_SUBTITLE_STYLE,
  DEFAULT_VIDEO_ADJUSTMENTS,
  EQ_PRESETS,
  addBookmark,
  addTrack,
  addTrackToPlaylist,
  clampSpeed,
  clampVolume,
  createPlaylist,
  deleteBookmark,
  deletePlaylist,
  getAllBookmarks,
  getAllPlaylists,
  getAllTracks,
  getPreferences,
  importBackupJson,
  removeTrack,
  removeTrackFromPlaylist,
  renamePlaylist,
  reorderPlaylistTracks,
  serializeBackupJson,
  setPreference,
  updateBookmarkNote,
  updateTrack,
} from '../db/repository';
import { detectSystemLocale, setLocale, t } from '../i18n';
import { syncNativeStatusBar } from '../platform/mobileViewport';
import type {
  AudioTrack,
  BookmarkItem,
  EqGains,
  EqPresetId,
  HotkeyAction,
  LibraryGroupMode,
  LibraryViewId,
  LocaleCode,
  MediaAudioTrackOption,
  MediaChapter,
  MediaTextTrackOption,
  MobileMainTab,
  NowPlayingTab,
  PlaybackStatus,
  Playlist,
  RepeatMode,
  SleepTimerMode,
  SortOption,
  SubtitleStyle,
  ThemeMode,
  TrimSilenceMode,
  UserPreferences,
  VideoAdjustments,
} from '../types/domain';
import { formatDuration, formatMarkdownNotes, slugifyTitle } from '../utils/formatters';
import {
  exportPlaylistM3u,
  exportPlaylistPls,
  parsePlaylistFile,
} from '../utils/playlistFormats';

export const tracksSignal = signal<AudioTrack[]>([]);
export const playlistsSignal = signal<Playlist[]>([]);
export const allBookmarksSignal = signal<BookmarkItem[]>([]);
export const preferencesSignal = signal<UserPreferences>({ ...DEFAULT_PREFERENCES });

export const queueIdsSignal = signal<string[]>([]);
export const activeTrackIdSignal = signal<string | null>(null);
export const playbackStatusSignal = signal<PlaybackStatus>('empty');
export const currentTimeSecSignal = signal<number>(0);
export const durationSecSignal = signal<number>(0);
export const playbackRateSignal = signal<number>(1);
export const loopASignal = signal<number | null>(null);
export const loopBSignal = signal<number | null>(null);

export const audioTracksListSignal = signal<MediaAudioTrackOption[]>([]);
export const nativeTextTracksSignal = signal<MediaTextTrackOption[]>([]);
export const activeNativeTextTrackIndexSignal = signal<number | null>(null);

export const sleepTimerModeSignal = signal<SleepTimerMode>('off');
export const sleepTimerRemainingSecSignal = signal<number>(0);

export const activeViewSignal = signal<LibraryViewId>('all');
export const libraryGroupModeSignal = signal<LibraryGroupMode>('none');
export const mobileTabSignal = signal<MobileMainTab>('library');
export const searchQuerySignal = signal<string>('');
export const sortOptionSignal = signal<SortOption>('recent');

export const nowPlayingOpenSignal = signal<boolean>(false);
export const nowPlayingTabSignal = signal<NowPlayingTab>('queue');

export const pendingBookmarkEditIdSignal = signal<string | null>(null);
export const removeConfirmTrackIdSignal = signal<string | null>(null);
export const tagEditorTrackIdSignal = signal<string | null>(null);
export const codecInspectorOpenSignal = signal<boolean>(false);
export const streamDialogOpenSignal = signal<boolean>(false);
export const settingsOpenSignal = signal<boolean>(false);
export const busyImportingSignal = signal<boolean>(false);
export const toastMessageSignal = signal<string | null>(null);

export const tracksByIdSignal = computed<Map<string, AudioTrack>>(() => {
  return new Map(tracksSignal.value.map((tr) => [tr.id, tr]));
});

export const activeTrackSignal = computed<AudioTrack | null>(() => {
  const id = activeTrackIdSignal.value;
  if (!id) return null;
  return tracksByIdSignal.value.get(id) ?? null;
});

export const bookmarksByTrackSignal = computed<Record<string, BookmarkItem[]>>(() => {
  const grouped: Record<string, BookmarkItem[]> = {};
  for (const bm of allBookmarksSignal.value) {
    if (!grouped[bm.trackId]) grouped[bm.trackId] = [];
    grouped[bm.trackId].push(bm);
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => {
      if (a.timestampSec !== b.timestampSec) return a.timestampSec - b.timestampSec;
      return a.createdAt - b.createdAt;
    });
  }
  return grouped;
});

export const activeBookmarksSignal = computed<BookmarkItem[]>(() => {
  const id = activeTrackIdSignal.value;
  if (!id) return [];
  return bookmarksByTrackSignal.value[id] ?? [];
});

export const queueTracksSignal = computed<AudioTrack[]>(() => {
  const map = tracksByIdSignal.value;
  const list: AudioTrack[] = [];
  for (const id of queueIdsSignal.value) {
    const tr = map.get(id);
    if (tr) list.push(tr);
  }
  return list;
});

export const continueListeningTracksSignal = computed<AudioTrack[]>(() => {
  return [...tracksSignal.value]
    .filter((tr) => !tr.completed && tr.playbackPosition > 2)
    .sort((a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt));
});

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let sleepTimerInterval: ReturnType<typeof setInterval> | null = null;
let systemThemeMedia: MediaQueryList | null = null;
let storeInitialized = false;
let lastUnmutedVolume = 1;

export function showToast(message: string): void {
  toastMessageSignal.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMessageSignal.value = null;
  }, 2600);
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDom(mode: ThemeMode): void {
  const resolved = resolveTheme(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#151412' : '#F6F2EA');
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      if (mode === 'system') {
        localStorage.removeItem('tapetomy-theme');
      } else {
        localStorage.setItem('tapetomy-theme', mode);
      }
    }
  } catch {
    // Ignore
  }
  void syncNativeStatusBar(resolved);
}

function refreshDynamicMediaTracks(): void {
  audioTracksListSignal.value = playerEngine.getAudioTracks();
  const nativeSubs = playerEngine.getNativeTextTracks();
  nativeTextTracksSignal.value = nativeSubs;
  const activeSub = nativeSubs.find((s) => s.active);
  activeNativeTextTrackIndexSignal.value = activeSub ? Number(activeSub.id) : null;
}

const playerEngine = new PlayerEngine({
  onTimeUpdate(timeSec) {
    currentTimeSecSignal.value = timeSec;
  },
  onDurationChange(durationSec) {
    durationSecSignal.value = durationSec;
    const id = activeTrackIdSignal.value;
    if (id && durationSec > 0) {
      const vidEl = playerEngine.getMediaElement();
      const vw = vidEl.videoWidth || undefined;
      const vh = vidEl.videoHeight || undefined;
      tracksSignal.value = tracksSignal.value.map((tr) =>
        tr.id === id
          ? {
              ...tr,
              durationSec: tr.durationSec <= 0 ? durationSec : tr.durationSec,
              videoWidth: vw ?? tr.videoWidth,
              videoHeight: vh ?? tr.videoHeight,
            }
          : tr,
      );
      void updateTrack(id, {
        durationSec,
        videoWidth: vw,
        videoHeight: vh,
      });
    }
  },
  onPlayStateChange(playing) {
    if (playing) {
      playbackStatusSignal.value = 'playing';
      const id = activeTrackIdSignal.value;
      if (id) {
        const now = Date.now();
        tracksSignal.value = tracksSignal.value.map((tr) =>
          tr.id === id ? { ...tr, lastPlayedAt: now } : tr,
        );
        void updateTrack(id, { lastPlayedAt: now });
      }
    } else if (
      playbackStatusSignal.value === 'playing' &&
      activeTrackIdSignal.value !== null
    ) {
      playbackStatusSignal.value = 'paused';
    }
  },
  onEnded(endedTrackId) {
    currentTimeSecSignal.value = 0;
    tracksSignal.value = tracksSignal.value.map((tr) =>
      tr.id === endedTrackId ? { ...tr, playbackPosition: 0, completed: true } : tr,
    );
    void updateTrack(endedTrackId, { playbackPosition: 0, completed: true });

    if (sleepTimerModeSignal.value === 'end-of-track') {
      clearSleepTimer();
      playbackStatusSignal.value = 'ended';
      return;
    }

    const repeat = preferencesSignal.value.repeatMode;
    if (repeat === 'one') {
      selectTrack(endedTrackId, true);
      return;
    }

    const nextId = resolveNextTrackId(endedTrackId, repeat === 'all');
    if (nextId) {
      selectTrack(nextId, true);
    } else {
      playbackStatusSignal.value = 'ended';
    }
  },
  onPreviousTrack() {
    playPreviousTrack();
  },
  onNextTrack() {
    playNextTrack();
  },
  onPersistPosition(trackId, positionSec) {
    tracksSignal.value = tracksSignal.value.map((tr) =>
      tr.id === trackId
        ? {
            ...tr,
            playbackPosition: positionSec,
            completed: tr.completed && positionSec > 5 ? false : tr.completed,
          }
        : tr,
    );
    void updateTrack(trackId, { playbackPosition: positionSec });
  },
  onTracksChanged() {
    refreshDynamicMediaTracks();
  },
  onError(msg) {
    showToast(msg);
    if (activeTrackIdSignal.value) {
      playbackStatusSignal.value = 'paused';
    }
  },
});

export function getPlayerEngine(): PlayerEngine {
  return playerEngine;
}

function syncEnginePrefs(prefs: UserPreferences): void {
  playerEngine.setEqGains(prefs.eqGains);
  playerEngine.setVoiceBoost(prefs.voiceBoost);
  playerEngine.setTrimSilenceMode(prefs.trimSilence);
  playerEngine.setMasterVolume(prefs.volume);
  playerEngine.setAudioDelayMs(prefs.audioDelayMs);
  playerEngine.setSmartRewindSec(prefs.smartRewindSec);
  playerEngine.setSkipIntervals(prefs.skipBackSec, prefs.skipForwardSec);
  if (prefs.volume > 0) {
    lastUnmutedVolume = prefs.volume;
  }
}

function resolveNextTrackId(currentId: string, wrapAround: boolean): string | null {
  const queue = queueIdsSignal.value;
  if (queue.length === 0) return null;

  if (preferencesSignal.value.shuffle && queue.length > 1) {
    const candidates = queue.filter((id) => id !== currentId);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    return pick ?? null;
  }

  const idx = queue.indexOf(currentId);
  if (idx >= 0 && idx < queue.length - 1) {
    return queue[idx + 1];
  }
  if (wrapAround && queue.length > 0) {
    return queue[0];
  }
  return null;
}

async function refreshLibrary(): Promise<void> {
  const [tracks, playlists, bookmarks] = await Promise.all([
    getAllTracks(),
    getAllPlaylists(),
    getAllBookmarks(),
  ]);
  tracksSignal.value = tracks;
  playlistsSignal.value = playlists;
  allBookmarksSignal.value = bookmarks;
}

export async function initStore(): Promise<void> {
  if (storeInitialized) return;
  storeInitialized = true;

  const prefs = await getPreferences();
  preferencesSignal.value = prefs;
  setLocale(prefs.locale ?? detectSystemLocale());
  applyThemeToDom(prefs.theme);
  syncEnginePrefs(prefs);

  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !systemThemeMedia
  ) {
    systemThemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
    systemThemeMedia.addEventListener('change', () => {
      if (preferencesSignal.value.theme === 'system') {
        applyThemeToDom('system');
      }
    });
  }

  await refreshLibrary();

  const tracks = tracksSignal.value;
  if (tracks.length > 0) {
    queueIdsSignal.value = tracks.map((tr) => tr.id);
    const mostRecent = [...tracks].sort(
      (a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt),
    )[0];
    if (mostRecent) {
      selectTrack(mostRecent.id, false);
    }
  } else {
    activeTrackIdSignal.value = null;
    playbackStatusSignal.value = 'empty';
    currentTimeSecSignal.value = 0;
    durationSecSignal.value = 0;
    playbackRateSignal.value = prefs.defaultSpeed;
  }
}

export function selectTrack(trackId: string, autoPlay = false): void {
  const track = tracksByIdSignal.value.get(trackId);
  if (!track) return;

  if (!queueIdsSignal.value.includes(trackId)) {
    queueIdsSignal.value = [...queueIdsSignal.value, trackId];
  }

  activeTrackIdSignal.value = track.id;
  durationSecSignal.value = track.durationSec;
  currentTimeSecSignal.value = track.sourceType === 'stream' ? 0 : track.playbackPosition;
  playbackRateSignal.value = track.playbackRate;
  loopASignal.value = null;
  loopBSignal.value = null;
  pendingBookmarkEditIdSignal.value = null;
  audioTracksListSignal.value = [];
  nativeTextTracksSignal.value = [];
  activeNativeTextTrackIndexSignal.value = null;
  playbackStatusSignal.value = track.playbackPosition > 0 ? 'paused' : 'ready';

  if (track.sourceType === 'stream') {
    playerEngine.loadTrack(track, null);
    if (autoPlay) {
      void playerEngine.play().then((ok) => {
        if (ok) playbackStatusSignal.value = 'playing';
      });
    }
    return;
  }

  void resolvePlayableBlob(track).then((blob) => {
    if (activeTrackIdSignal.value !== track.id) return;
    if (!blob) {
      showToast(t.value.library.relinkHint);
      return;
    }
    playerEngine.loadTrack(track, blob);
    if (autoPlay) {
      void playerEngine.play().then((ok) => {
        if (ok) playbackStatusSignal.value = 'playing';
      });
    }
  });
}

export function playTrackFromList(trackId: string, listIds: string[]): void {
  if (listIds.length > 0) {
    queueIdsSignal.value = [...listIds];
  }
  selectTrack(trackId, true);
}

export function playNextInQueue(trackId: string): void {
  const activeId = activeTrackIdSignal.value;
  const filtered = queueIdsSignal.value.filter((id) => id !== trackId);
  if (!activeId) {
    queueIdsSignal.value = [trackId, ...filtered];
    selectTrack(trackId, false);
    return;
  }
  const activeIdx = filtered.indexOf(activeId);
  const insertAt = activeIdx >= 0 ? activeIdx + 1 : 0;
  filtered.splice(insertAt, 0, trackId);
  queueIdsSignal.value = filtered;
}

export function addToQueue(trackId: string): void {
  if (!queueIdsSignal.value.includes(trackId)) {
    queueIdsSignal.value = [...queueIdsSignal.value, trackId];
  }
}

export function moveQueueItem(index: number, direction: 'up' | 'down'): void {
  const list = [...queueIdsSignal.value];
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return;
  const [moved] = list.splice(index, 1);
  list.splice(target, 0, moved);
  queueIdsSignal.value = list;
}

export function removeFromQueue(trackId: string): void {
  queueIdsSignal.value = queueIdsSignal.value.filter((id) => id !== trackId);
}

export function clearQueueKeepActive(): void {
  const active = activeTrackIdSignal.value;
  queueIdsSignal.value = active ? [active] : [];
}

export function playPreviousTrack(): void {
  const queue = queueIdsSignal.value;
  if (queue.length === 0) return;
  if (currentTimeSecSignal.value > 4) {
    seekTo(0);
    return;
  }
  const active = activeTrackIdSignal.value;
  const idx = active ? queue.indexOf(active) : -1;
  if (idx > 0) {
    selectTrack(queue[idx - 1], playerEngine.isPlaying());
  } else {
    seekTo(0);
  }
}

export function playNextTrack(): void {
  const active = activeTrackIdSignal.value;
  if (!active) return;
  const nextId = resolveNextTrackId(active, preferencesSignal.value.repeatMode === 'all');
  if (nextId) {
    selectTrack(nextId, playerEngine.isPlaying());
  }
}

function isLikelyAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|m4a|m4b|aac|ogg|opus|flac|wav|weba)$/i.test(file.name);
}

function isLikelyVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|mkv|webm|mov|avi|m4v|ogv|3gp|ts)$/i.test(file.name);
}

function isLikelyPlaylistFile(file: File): boolean {
  return /\.(m3u|m3u8|pls)$/i.test(file.name);
}

function isLikelySubtitleFile(file: File): boolean {
  return /\.(srt|vtt|ass|ssa)$/i.test(file.name);
}

function extractFolderPath(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (!rel || !rel.includes('/')) return '';
  const parts = rel.split('/');
  parts.pop();
  return parts.join('/');
}

export interface FileWithOptionalHandle {
  file: File;
  handle?: FileSystemFileHandle | null;
}

export async function importMediaFiles(
  input: FileList | File[] | FileWithOptionalHandle[],
): Promise<number> {
  const rawItems: Array<File | FileWithOptionalHandle> = Array.isArray(input)
    ? input
    : Array.from(input);
  const normalized: FileWithOptionalHandle[] = rawItems.map((item) =>
    item instanceof File ? { file: item, handle: null } : item,
  );

  // Handle dropped playlist files (.m3u / .pls)
  for (const entry of normalized) {
    if (isLikelyPlaylistFile(entry.file)) {
      await importPlaylistFileAction(entry.file);
    } else if (isLikelySubtitleFile(entry.file) && activeTrackIdSignal.value) {
      const subText = await entry.file.text();
      await attachSubtitleAction(activeTrackIdSignal.value, subText, entry.file.name);
      showToast(t.value.videoFx.subtitleLoaded);
    }
  }

  const candidates = normalized.filter(
    ({ file }) => isLikelyAudioFile(file) || isLikelyVideoFile(file),
  );
  if (candidates.length === 0) return 0;

  busyImportingSignal.value = true;
  let addedCount = 0;
  let firstAddedId: string | null = null;
  let skippedInvalid = 0;

  try {
    for (const { file, handle } of candidates) {
      const isVideo = isLikelyVideoFile(file);
      const folderPath = extractFolderPath(file);

      // Parse metadata in dedicated Web Worker (Optimization #2)
      const [meta, mediaProbe, waveformResult] = await Promise.all([
        readAudioMetadata(file),
        isVideo ? extractVideoProbe(file) : extractAudioDuration(file),
        extractWaveformPeaks(file, file.name, 120, isVideo),
      ]);

      const probedDuration = typeof mediaProbe === 'number' ? mediaProbe : mediaProbe.durationSec;
      const videoProbe = typeof mediaProbe === 'number' ? null : mediaProbe;

      const durationSec =
        meta.durationSec > 0
          ? meta.durationSec
          : probedDuration > 0
            ? probedDuration
            : waveformResult.decodedDurationSec;

      if (durationSec <= 0 && !file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
        skippedInvalid++;
        continue;
      }

      const fallbackTitle = file.name.replace(/\.[^/.]+$/, '') || file.name;
      const chapters: MediaChapter[] =
        meta.chapters.length > 0 ? meta.chapters : (videoProbe?.chapters ?? []);

      const created = await addTrack({
        title: meta.title || fallbackTitle,
        artist: meta.artist || '',
        album: meta.album || '',
        genre: meta.genre || '',
        year: meta.year,
        folderPath,
        mediaKind: isVideo ? 'video' : 'audio',
        sourceType: 'file',
        durationSec,
        fileSize: file.size,
        mimeType: file.type || (isVideo ? 'video/mp4' : 'audio/mpeg'),
        codec: meta.codec,
        videoCodec: meta.videoCodec,
        audioCodec: meta.audioCodec,
        videoWidth: videoProbe?.videoWidth || undefined,
        videoHeight: videoProbe?.videoHeight || undefined,
        bitrate: meta.bitrate,
        sampleRate: meta.sampleRate,
        playbackRate: preferencesSignal.value.defaultSpeed,
        peaks: waveformResult.peaks,
        artworkDataUrl: meta.artworkDataUrl || videoProbe?.posterDataUrl || null,
        lyricsLrc: meta.lyricsLrc,
        chapters,
        fileHandle: handle ?? null,
        blob: file,
      });

      // Keep File in session RAM registry (especially critical for zero-IDB-blob videos)
      registerRuntimeMediaBlob(created.id, file);

      tracksSignal.value = [created, ...tracksSignal.value];
      queueIdsSignal.value = [...queueIdsSignal.value, created.id];
      addedCount++;
      if (!firstAddedId) firstAddedId = created.id;
    }

    if (firstAddedId && !activeTrackIdSignal.value) {
      selectTrack(firstAddedId, false);
    }
    if (skippedInvalid > 0) {
      showToast(t.value.library.unsupportedFile);
    }
  } finally {
    busyImportingSignal.value = false;
  }

  return addedCount;
}

// Backward-compatible export for tests/callers
export const importAudioFiles = importMediaFiles;

export async function addStreamUrlAction(params: {
  url: string;
  title?: string;
  mediaKind?: 'audio' | 'video';
}): Promise<AudioTrack | null> {
  const trimmed = params.url.trim();
  if (!trimmed) return null;

  if (/^(rtsp|smb|upnp|dlna):/i.test(trimmed)) {
    showToast(t.value.stream.unsupportedProtocol);
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    showToast(t.value.stream.invalidUrl);
    return null;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    showToast(t.value.stream.unsupportedProtocol);
    return null;
  }

  const isHls = /\.m3u8(\?|$)/i.test(trimmed);
  const guessedVideo =
    params.mediaKind === 'video' ||
    isHls ||
    /\.(mp4|webm|mov|m4v)(\?|$)/i.test(trimmed);
  const fallbackName =
    parsedUrl.pathname.split('/').pop()?.replace(/\.[^/.]+$/, '') || parsedUrl.hostname;

  const created = await addTrack({
    title: params.title?.trim() || fallbackName,
    artist: parsedUrl.hostname,
    album: isHls ? 'HLS Stream' : 'Network Stream',
    genre: 'Stream',
    mediaKind: guessedVideo ? 'video' : 'audio',
    sourceType: 'stream',
    streamUrl: trimmed,
    durationSec: 0,
    fileSize: 0,
    mimeType: isHls
      ? 'application/vnd.apple.mpegurl'
      : guessedVideo
        ? 'video/mp4'
        : 'audio/mpeg',
    codec: isHls ? 'HLS' : 'HTTP',
    playbackRate: preferencesSignal.value.defaultSpeed,
    peaks: Array.from({ length: 120 }, (_, i) => 0.25 + 0.45 * Math.abs(Math.sin(i * 0.2))),
  });

  tracksSignal.value = [created, ...tracksSignal.value];
  queueIdsSignal.value = [...queueIdsSignal.value, created.id];
  selectTrack(created.id, true);
  return created;
}

export async function importPlaylistFileAction(file: File): Promise<Playlist | null> {
  try {
    const raw = await file.text();
    const parsed = parsePlaylistFile(raw, file.name);
    if (parsed.entries.length === 0) return null;

    const matchedIds: string[] = [];
    const existing = tracksSignal.value;

    for (const entry of parsed.entries) {
      if (/^https?:\/\//i.test(entry.location)) {
        const existingStream = existing.find((tr) => tr.streamUrl === entry.location);
        if (existingStream) {
          matchedIds.push(existingStream.id);
        } else {
          const isHls = /\.m3u8(\?|$)/i.test(entry.location);
          const created = await addTrack({
            title: entry.title,
            artist: new URL(entry.location).hostname,
            album: file.name.replace(/\.[^/.]+$/, ''),
            mediaKind: isHls ? 'video' : 'audio',
            sourceType: 'stream',
            streamUrl: entry.location,
            durationSec: entry.durationSec,
            fileSize: 0,
            mimeType: isHls ? 'application/vnd.apple.mpegurl' : 'audio/mpeg',
            codec: isHls ? 'HLS' : 'HTTP',
            peaks: Array.from({ length: 120 }, () => 0.35),
          });
          tracksSignal.value = [created, ...tracksSignal.value];
          matchedIds.push(created.id);
        }
      } else {
        const targetName = entry.location.split(/[\\/]/).pop()?.replace(/\.[^/.]+$/, '').toLowerCase() ?? '';
        const found = existing.find(
          (tr) =>
            tr.title.toLowerCase() === entry.title.toLowerCase() ||
            (targetName && tr.title.toLowerCase() === targetName),
        );
        if (found) matchedIds.push(found.id);
      }
    }

    const plName = file.name.replace(/\.[^/.]+$/, '') || 'Imported Playlist';
    const createdPl = await createPlaylistAction(plName, matchedIds);
    showToast(`${createdPl.name} (${matchedIds.length})`);
    return createdPl;
  } catch {
    return null;
  }
}

export function exportPlaylistAction(playlistId: string, format: 'm3u' | 'pls'): void {
  const pl = playlistsSignal.value.find((p) => p.id === playlistId);
  if (!pl) return;
  const map = tracksByIdSignal.value;
  const items = pl.trackIds
    .map((id) => map.get(id))
    .filter((tr): tr is AudioTrack => Boolean(tr));
  const content = format === 'pls' ? exportPlaylistPls(items) : exportPlaylistM3u(pl.name, items);
  triggerDownloadFile(
    `${slugifyTitle(pl.name)}.${format}`,
    content,
    format === 'pls' ? 'audio/x-scpls;charset=utf-8' : 'audio/x-mpegurl;charset=utf-8',
  );
}

export async function reorderPlaylistAction(
  playlistId: string,
  orderedTrackIds: string[],
): Promise<void> {
  const updated = await reorderPlaylistTracks(playlistId, orderedTrackIds);
  if (!updated) return;
  playlistsSignal.value = playlistsSignal.value.map((pl) =>
    pl.id === playlistId ? updated : pl,
  );
}

export async function updateTrackMetadataAction(
  trackId: string,
  patch: {
    title: string;
    artist: string;
    album: string;
    genre: string;
    year: number | null;
    artworkDataUrl?: string | null;
  },
): Promise<void> {
  const updated = await updateTrack(trackId, patch);
  if (!updated) return;
  tracksSignal.value = tracksSignal.value.map((tr) => (tr.id === trackId ? updated : tr));
}

export async function toggleFavoriteAction(trackId: string): Promise<void> {
  const track = tracksByIdSignal.value.get(trackId);
  if (!track) return;
  const next = !track.favorite;
  tracksSignal.value = tracksSignal.value.map((tr) =>
    tr.id === trackId ? { ...tr, favorite: next } : tr,
  );
  await updateTrack(trackId, { favorite: next });
}

export async function attachLrcToTrack(trackId: string, rawLrc: string): Promise<void> {
  tracksSignal.value = tracksSignal.value.map((tr) =>
    tr.id === trackId ? { ...tr, lyricsLrc: rawLrc } : tr,
  );
  await updateTrack(trackId, { lyricsLrc: rawLrc });
}

export async function clearLrcFromTrack(trackId: string): Promise<void> {
  tracksSignal.value = tracksSignal.value.map((tr) =>
    tr.id === trackId ? { ...tr, lyricsLrc: null } : tr,
  );
  await updateTrack(trackId, { lyricsLrc: null });
}

export async function attachSubtitleAction(
  trackId: string,
  rawSub: string,
  label: string,
): Promise<void> {
  tracksSignal.value = tracksSignal.value.map((tr) =>
    tr.id === trackId ? { ...tr, subtitleContent: rawSub, subtitleLabel: label } : tr,
  );
  await updateTrack(trackId, { subtitleContent: rawSub, subtitleLabel: label });
}

export async function clearSubtitleAction(trackId: string): Promise<void> {
  tracksSignal.value = tracksSignal.value.map((tr) =>
    tr.id === trackId ? { ...tr, subtitleContent: null, subtitleLabel: null } : tr,
  );
  await updateTrack(trackId, { subtitleContent: null, subtitleLabel: null });
}

export async function createPlaylistAction(
  name: string,
  initialTrackIds: string[] = [],
): Promise<Playlist> {
  const created = await createPlaylist(name, initialTrackIds);
  playlistsSignal.value = [...playlistsSignal.value, created];
  return created;
}

export async function renamePlaylistAction(id: string, name: string): Promise<void> {
  const updated = await renamePlaylist(id, name);
  if (!updated) return;
  playlistsSignal.value = playlistsSignal.value.map((pl) => (pl.id === id ? updated : pl));
}

export async function deletePlaylistAction(id: string): Promise<void> {
  await deletePlaylist(id);
  playlistsSignal.value = playlistsSignal.value.filter((pl) => pl.id !== id);
  if (activeViewSignal.value === `playlist:${id}`) {
    activeViewSignal.value = 'all';
  }
}

export async function addTrackToPlaylistAction(
  playlistId: string,
  trackId: string,
): Promise<void> {
  const updated = await addTrackToPlaylist(playlistId, trackId);
  if (!updated) return;
  playlistsSignal.value = playlistsSignal.value.map((pl) =>
    pl.id === playlistId ? updated : pl,
  );
}

export async function removeTrackFromPlaylistAction(
  playlistId: string,
  trackId: string,
): Promise<void> {
  const updated = await removeTrackFromPlaylist(playlistId, trackId);
  if (!updated) return;
  playlistsSignal.value = playlistsSignal.value.map((pl) =>
    pl.id === playlistId ? updated : pl,
  );
}

export function triggerDownloadFile(
  filename: string,
  content: string | Blob,
  mimeType: string,
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function requestRemoveTrack(trackId: string): void {
  const track = tracksByIdSignal.value.get(trackId);
  if (!track) return;
  const trackBookmarks = bookmarksByTrackSignal.value[trackId] ?? [];
  if (trackBookmarks.length > 0) {
    removeConfirmTrackIdSignal.value = trackId;
    return;
  }
  void confirmRemoveTrack(trackId, false);
}

export async function confirmRemoveTrack(
  trackId: string,
  exportMarkdownFirst: boolean,
): Promise<void> {
  const track = tracksByIdSignal.value.get(trackId);
  removeConfirmTrackIdSignal.value = null;
  if (!track) return;

  const trackBookmarks = bookmarksByTrackSignal.value[trackId] ?? [];
  if (exportMarkdownFirst && trackBookmarks.length > 0) {
    const md = formatMarkdownNotes({
      trackTitle: track.title,
      bookmarks: trackBookmarks,
      trackDurationSec: track.durationSec,
    });
    triggerDownloadFile(`${slugifyTitle(track.title)}-notes.md`, md, 'text/markdown;charset=utf-8');
  }

  const wasActive = activeTrackIdSignal.value === trackId;
  const prevQueue = queueIdsSignal.value;
  const oldQueueIdx = prevQueue.indexOf(trackId);

  if (wasActive) {
    playerEngine.unload();
  }

  unregisterRuntimeMediaBlob(trackId);
  await removeTrack(trackId);

  tracksSignal.value = tracksSignal.value.filter((tr) => tr.id !== trackId);
  allBookmarksSignal.value = allBookmarksSignal.value.filter((bm) => bm.trackId !== trackId);
  playlistsSignal.value = playlistsSignal.value.map((pl) =>
    pl.trackIds.includes(trackId)
      ? { ...pl, trackIds: pl.trackIds.filter((tid) => tid !== trackId) }
      : pl,
  );
  const nextQueue = prevQueue.filter((id) => id !== trackId);
  queueIdsSignal.value = nextQueue;

  if (wasActive) {
    pendingBookmarkEditIdSignal.value = null;
    const replacementId =
      nextQueue[oldQueueIdx] ?? nextQueue[oldQueueIdx - 1] ?? tracksSignal.value[0]?.id ?? null;
    if (replacementId) {
      selectTrack(replacementId, false);
    } else {
      activeTrackIdSignal.value = null;
      playbackStatusSignal.value = 'empty';
      currentTimeSecSignal.value = 0;
      durationSecSignal.value = 0;
      loopASignal.value = null;
      loopBSignal.value = null;
    }
  }
}

export async function togglePlayPause(): Promise<void> {
  if (!activeTrackSignal.value) return;
  if (playerEngine.isPlaying()) {
    playerEngine.pause();
    playbackStatusSignal.value = 'paused';
  } else {
    const ok = await playerEngine.play();
    if (ok) {
      playbackStatusSignal.value = 'playing';
    }
  }
}

export function stopPlayback(): void {
  if (!activeTrackSignal.value) return;
  playerEngine.stop();
  playbackStatusSignal.value = 'paused';
  currentTimeSecSignal.value = 0;
}

export function seekTo(seconds: number): void {
  const track = activeTrackSignal.value;
  if (!track) return;
  const maxDur = durationSecSignal.value || track.durationSec;
  const clamped = Math.max(0, Math.min(seconds, maxDur > 0 ? maxDur : seconds));
  playerEngine.seek(clamped);
  if (playbackStatusSignal.value === 'ended') {
    playbackStatusSignal.value = 'paused';
  }
}

export function seekRelative(deltaSec: number): void {
  if (!activeTrackSignal.value) return;
  seekTo(currentTimeSecSignal.value + deltaSec);
}

export function setSpeed(rate: number): void {
  const clamped = clampSpeed(rate, 1);
  playbackRateSignal.value = clamped;
  playerEngine.setPlaybackRate(clamped);

  const trackId = activeTrackIdSignal.value;
  if (trackId) {
    tracksSignal.value = tracksSignal.value.map((tr) =>
      tr.id === trackId ? { ...tr, playbackRate: clamped } : tr,
    );
    void updateTrack(trackId, { playbackRate: clamped });
  }
}

export async function toggleShuffleAction(): Promise<void> {
  const next = !preferencesSignal.value.shuffle;
  preferencesSignal.value = { ...preferencesSignal.value, shuffle: next };
  await setPreference('shuffle', next);
}

export async function cycleRepeatModeAction(): Promise<RepeatMode> {
  const order: RepeatMode[] = ['off', 'all', 'one'];
  const idx = order.indexOf(preferencesSignal.value.repeatMode);
  const next = order[(idx + 1) % order.length];
  preferencesSignal.value = { ...preferencesSignal.value, repeatMode: next };
  await setPreference('repeatMode', next);
  return next;
}

export function cycleAbLoop(): void {
  if (!activeTrackSignal.value) return;
  const now = currentTimeSecSignal.value;
  const a = loopASignal.value;
  const b = loopBSignal.value;

  if (a === null) {
    loopASignal.value = now;
    loopBSignal.value = null;
    playerEngine.setLoopRange(now, null);
  } else if (b === null) {
    if (now > a + 0.5) {
      loopBSignal.value = now;
      playerEngine.setLoopRange(a, now);
      seekTo(a);
    } else {
      const dur = durationSecSignal.value || a + 5;
      const fallbackB = Math.min(dur, a + 5);
      if (fallbackB > a + 0.5) {
        loopBSignal.value = fallbackB;
        playerEngine.setLoopRange(a, fallbackB);
        seekTo(a);
      }
    }
  } else {
    clearAbLoop();
  }
}

export function clearAbLoop(): void {
  loopASignal.value = null;
  loopBSignal.value = null;
  playerEngine.setLoopRange(null, null);
}

export function clearSleepTimer(): void {
  if (sleepTimerInterval) {
    clearInterval(sleepTimerInterval);
    sleepTimerInterval = null;
  }
  sleepTimerModeSignal.value = 'off';
  sleepTimerRemainingSecSignal.value = 0;
  playerEngine.setFadeMultiplier(1);
}

export function setSleepTimer(mode: SleepTimerMode): void {
  clearSleepTimer();
  if (mode === 'off') return;

  sleepTimerModeSignal.value = mode;
  if (mode === 'end-of-track') {
    sleepTimerRemainingSecSignal.value = 0;
    return;
  }

  const totalSec = Number(mode) * 60;
  sleepTimerRemainingSecSignal.value = totalSec;

  sleepTimerInterval = setInterval(() => {
    const next = sleepTimerRemainingSecSignal.value - 1;
    sleepTimerRemainingSecSignal.value = Math.max(0, next);

    if (next <= 5 && next > 0) {
      playerEngine.setFadeMultiplier(next / 5);
    }

    if (next <= 0) {
      playerEngine.pause();
      if (activeTrackIdSignal.value) {
        playbackStatusSignal.value = 'paused';
      }
      clearSleepTimer();
    }
  }, 1000);
}

export function extendSleepTimerMinutes(minutes: number): void {
  if (sleepTimerModeSignal.value === 'off' || sleepTimerModeSignal.value === 'end-of-track') {
    return;
  }
  sleepTimerRemainingSecSignal.value += minutes * 60;
  playerEngine.setFadeMultiplier(1);
}

export async function applyEqPreset(preset: Exclude<EqPresetId, 'custom'>): Promise<void> {
  const gains = [...EQ_PRESETS[preset]] as EqGains;
  playerEngine.setEqGains(gains);
  preferencesSignal.value = {
    ...preferencesSignal.value,
    eqPreset: preset,
    eqGains: gains,
  };
  await Promise.all([setPreference('eqPreset', preset), setPreference('eqGains', gains)]);
}

export async function setEqBandGain(index: number, gainDb: number): Promise<void> {
  if (index < 0 || index > 4) return;
  const clamped = Math.max(-12, Math.min(12, Math.round(gainDb * 2) / 2));
  const nextGains = [...preferencesSignal.value.eqGains] as EqGains;
  nextGains[index] = clamped;

  playerEngine.setEqGains(nextGains);
  preferencesSignal.value = {
    ...preferencesSignal.value,
    eqPreset: 'custom',
    eqGains: nextGains,
  };
  await Promise.all([setPreference('eqPreset', 'custom'), setPreference('eqGains', nextGains)]);
}

export async function setTrimSilenceAction(mode: TrimSilenceMode): Promise<void> {
  playerEngine.setTrimSilenceMode(mode);
  preferencesSignal.value = { ...preferencesSignal.value, trimSilence: mode };
  await setPreference('trimSilence', mode);
}

export async function setVoiceBoostAction(enabled: boolean): Promise<void> {
  playerEngine.setVoiceBoost(enabled);
  preferencesSignal.value = { ...preferencesSignal.value, voiceBoost: enabled };
  await setPreference('voiceBoost', enabled);
}

export async function setSmartRewindAction(seconds: number): Promise<void> {
  playerEngine.setSmartRewindSec(seconds);
  preferencesSignal.value = { ...preferencesSignal.value, smartRewindSec: seconds };
  await setPreference('smartRewindSec', seconds);
}

export async function setSkipIntervalsAction(
  backSec: number,
  forwardSec: number,
): Promise<void> {
  playerEngine.setSkipIntervals(backSec, forwardSec);
  preferencesSignal.value = {
    ...preferencesSignal.value,
    skipBackSec: backSec,
    skipForwardSec: forwardSec,
  };
  await Promise.all([
    setPreference('skipBackSec', backSec),
    setPreference('skipForwardSec', forwardSec),
  ]);
}

export async function setVolumeAction(volume: number): Promise<void> {
  const clamped = clampVolume(volume, 1);
  if (clamped > 0) lastUnmutedVolume = clamped;
  playerEngine.setMasterVolume(clamped);
  preferencesSignal.value = { ...preferencesSignal.value, volume: clamped };
  await setPreference('volume', clamped);
}

export async function toggleMuteAction(): Promise<void> {
  const cur = preferencesSignal.value.volume;
  await setVolumeAction(cur > 0 ? 0 : lastUnmutedVolume || 1);
}

export async function setAudioDelayAction(delayMs: number): Promise<void> {
  const clamped = Math.max(0, Math.min(2000, Math.round(delayMs)));
  playerEngine.setAudioDelayMs(clamped);
  preferencesSignal.value = { ...preferencesSignal.value, audioDelayMs: clamped };
  await setPreference('audioDelayMs', clamped);
}

export async function setDefaultSpeedAction(speed: number): Promise<void> {
  const clamped = clampSpeed(speed, 1);
  preferencesSignal.value = { ...preferencesSignal.value, defaultSpeed: clamped };
  await setPreference('defaultSpeed', clamped);
}

export async function setVideoAdjustmentsAction(
  patch: Partial<VideoAdjustments>,
): Promise<void> {
  const next: VideoAdjustments = {
    ...preferencesSignal.value.videoAdjustments,
    ...patch,
  };
  preferencesSignal.value = { ...preferencesSignal.value, videoAdjustments: next };
  await setPreference('videoAdjustments', next);
}

export async function resetVideoAdjustmentsAction(): Promise<void> {
  const next: VideoAdjustments = { ...DEFAULT_VIDEO_ADJUSTMENTS };
  preferencesSignal.value = { ...preferencesSignal.value, videoAdjustments: next };
  await setPreference('videoAdjustments', next);
}

export async function setSubtitleStyleAction(patch: Partial<SubtitleStyle>): Promise<void> {
  const next: SubtitleStyle = {
    ...preferencesSignal.value.subtitleStyle,
    ...patch,
  };
  preferencesSignal.value = { ...preferencesSignal.value, subtitleStyle: next };
  await setPreference('subtitleStyle', next);
}

export async function resetSubtitleStyleAction(): Promise<void> {
  const next: SubtitleStyle = { ...DEFAULT_SUBTITLE_STYLE };
  preferencesSignal.value = { ...preferencesSignal.value, subtitleStyle: next };
  await setPreference('subtitleStyle', next);
}

export async function setHotkeyAction(action: HotkeyAction, code: string): Promise<void> {
  const next = { ...preferencesSignal.value.hotkeys, [action]: code };
  preferencesSignal.value = { ...preferencesSignal.value, hotkeys: next };
  await setPreference('hotkeys', next);
}

export async function resetHotkeysAction(): Promise<void> {
  const next = { ...DEFAULT_HOTKEYS };
  preferencesSignal.value = { ...preferencesSignal.value, hotkeys: next };
  await setPreference('hotkeys', next);
}

export function selectAudioTrackAction(trackId: string | number): void {
  playerEngine.selectAudioTrack(trackId);
  refreshDynamicMediaTracks();
}

export function selectNativeTextTrackAction(index: number | null): void {
  playerEngine.selectNativeTextTrack(index);
  refreshDynamicMediaTracks();
}

export async function togglePictureInPictureAction(): Promise<void> {
  const res = await playerEngine.togglePictureInPicture();
  if (res === 'unsupported') {
    showToast(t.value.videoFx.pipUnsupported);
  }
}

export async function captureSnapshotAction(): Promise<void> {
  const track = activeTrackSignal.value;
  if (!track) return;
  const blob = await playerEngine.captureSnapshotBlob();
  if (!blob) {
    showToast(t.value.videoFx.snapshotUnavailable);
    return;
  }
  const stamp = formatDuration(currentTimeSecSignal.value).replace(/:/g, '-');
  triggerDownloadFile(`${slugifyTitle(track.title)}-${stamp}.png`, blob, 'image/png');
  showToast(t.value.videoFx.snapshotSaved);
}

export async function promptCastAction(): Promise<void> {
  const ok = await playerEngine.promptRemotePlayback();
  if (!ok) {
    showToast(t.value.stream.castUnavailable);
  }
}

export async function pinBookmarkNow(): Promise<BookmarkItem | null> {
  const track = activeTrackSignal.value;
  if (!track) return null;

  const timestampSec = Math.floor(currentTimeSecSignal.value);
  const created = await addBookmark({
    trackId: track.id,
    trackTitle: track.title,
    timestampSec,
    note: '',
  });

  allBookmarksSignal.value = [created, ...allBookmarksSignal.value];
  pendingBookmarkEditIdSignal.value = created.id;
  nowPlayingOpenSignal.value = true;
  nowPlayingTabSignal.value = 'notes';
  return created;
}

export async function updateBookmarkNoteAction(
  bookmarkId: string,
  note: string,
): Promise<void> {
  const updated = await updateBookmarkNote(bookmarkId, note);
  if (!updated) return;

  allBookmarksSignal.value = allBookmarksSignal.value.map((b) =>
    b.id === bookmarkId ? updated : b,
  );
  if (pendingBookmarkEditIdSignal.value === bookmarkId) {
    pendingBookmarkEditIdSignal.value = null;
  }
}

export async function deleteBookmarkAction(bookmarkId: string): Promise<void> {
  await deleteBookmark(bookmarkId);
  allBookmarksSignal.value = allBookmarksSignal.value.filter((b) => b.id !== bookmarkId);
  if (pendingBookmarkEditIdSignal.value === bookmarkId) {
    pendingBookmarkEditIdSignal.value = null;
  }
}

export async function setLocalePreference(locale: LocaleCode): Promise<void> {
  setLocale(locale);
  preferencesSignal.value = { ...preferencesSignal.value, locale };
  await setPreference('locale', locale);
}

export async function setThemePreference(theme: ThemeMode): Promise<void> {
  preferencesSignal.value = { ...preferencesSignal.value, theme };
  applyThemeToDom(theme);
  await setPreference('theme', theme);
}

export async function toggleThemeQuick(): Promise<void> {
  const currentResolved = resolveTheme(preferencesSignal.value.theme);
  await setThemePreference(currentResolved === 'dark' ? 'light' : 'dark');
}

export async function exportJsonBackupAction(): Promise<void> {
  const json = await serializeBackupJson();
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownloadFile(`tapetomy-backup-${stamp}.json`, json, 'application/json;charset=utf-8');
}

export async function importJsonBackupAction(rawJson: string): Promise<{
  importedBookmarks: number;
  importedPlaylists: number;
}> {
  const result = await importBackupJson(rawJson);
  preferencesSignal.value = result.preferences;
  setLocale(result.preferences.locale ?? detectSystemLocale());
  applyThemeToDom(result.preferences.theme);
  syncEnginePrefs(result.preferences);
  await refreshLibrary();
  return {
    importedBookmarks: result.importedBookmarks,
    importedPlaylists: result.importedPlaylists,
  };
}
