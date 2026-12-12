import { getDb, type PreferenceKey } from './schema';
import type {
  AudioTrack,
  BackupPayload,
  BookmarkItem,
  EqGains,
  EqPresetId,
  HotkeyMap,
  LocaleCode,
  MediaChapter,
  MediaKind,
  MediaSourceType,
  Playlist,
  RepeatMode,
  SubtitleStyle,
  ThemeMode,
  TrimSilenceMode,
  UserPreferences,
  VideoAdjustments,
} from '../types/domain';

export const MAX_PERSISTED_AUDIO_BLOB_BYTES = 32 * 1024 * 1024;

export const EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, EqGains> = {
  normal: [0, 0, 0, 0, 0],
  rock: [4.5, 2.5, -1.5, 2.5, 4.5],
  pop: [-1.5, 2, 4, 2, -1],
  jazz: [3, 1.5, -1, 2.5, 3.5],
  bass: [6.5, 4, 0, 0, 1],
  vocal: [-2, 1.5, 4.5, 3, 1],
  podcast: [-2, 1, 4, 3, 1],
  night: [2, 1, 0, -2, -4],
};

export const DEFAULT_VIDEO_ADJUSTMENTS: VideoAdjustments = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  gamma: 1,
  hue: 0,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  aspectRatio: 'fit',
  deinterlace: false,
  hwAccelHint: true,
};

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  enabled: true,
  fontSizePx: 18,
  color: '#FAF6EE',
  bgOpacity: 0.72,
  bottomOffsetPct: 8,
  delayMs: 0,
};

export const DEFAULT_HOTKEYS: HotkeyMap = {
  playPause: 'Space',
  stop: 'KeyX',
  skipBack: 'ArrowLeft',
  skipForward: 'ArrowRight',
  speedDown: 'BracketLeft',
  speedUp: 'BracketRight',
  mute: 'KeyM',
  fullscreen: 'KeyF',
  pip: 'KeyP',
  snapshot: 'KeyC',
  bookmark: 'KeyB',
  repeat: 'KeyR',
  shuffle: 'KeyS',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  locale: null,
  theme: 'light',
  shuffle: false,
  repeatMode: 'off',
  smartRewindSec: 2,
  skipBackSec: 10,
  skipForwardSec: 10,
  trimSilence: 'off',
  voiceBoost: false,
  eqPreset: 'normal',
  eqGains: [0, 0, 0, 0, 0],
  volume: 1,
  audioDelayMs: 0,
  defaultSpeed: 1,
  subtitleStyle: { ...DEFAULT_SUBTITLE_STYLE },
  videoAdjustments: { ...DEFAULT_VIDEO_ADJUSTMENTS },
  hotkeys: { ...DEFAULT_HOTKEYS },
};

function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function clampSpeed(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0.25, Math.min(4, Math.round(value * 20) / 20));
}

export function clampVolume(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(2, Math.round(value * 100) / 100));
}

function clampSkipSec(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(5, Math.min(120, Math.round(value)));
}

function clampRewindSec(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(15, Math.round(value)));
}

function clampAudioDelayMs(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(2000, Math.round(value)));
}

function isValidTheme(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isValidLocale(value: unknown): value is LocaleCode | null {
  return value === null || value === 'id' || value === 'en';
}

function isValidRepeat(value: unknown): value is RepeatMode {
  return value === 'off' || value === 'all' || value === 'one';
}

function isValidTrimSilence(value: unknown): value is TrimSilenceMode {
  return value === 'off' || value === 'mild' || value === 'strong';
}

function isValidEqPreset(value: unknown): value is EqPresetId {
  return (
    value === 'normal' ||
    value === 'rock' ||
    value === 'pop' ||
    value === 'jazz' ||
    value === 'bass' ||
    value === 'vocal' ||
    value === 'podcast' ||
    value === 'night' ||
    value === 'custom'
  );
}

function sanitizeEqGains(value: unknown, fallback: EqGains): EqGains {
  if (!Array.isArray(value) || value.length !== 5) return [...fallback] as EqGains;
  return value.map((v, i) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fallback[i];
    return Math.max(-12, Math.min(12, Math.round(v * 2) / 2));
  }) as EqGains;
}

function sanitizeVideoAdjustments(raw: unknown): VideoAdjustments {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_VIDEO_ADJUSTMENTS };
  const obj = raw as Partial<VideoAdjustments>;
  const clampRange = (val: unknown, min: number, max: number, fb: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fb;
  const rot = obj.rotateDeg;
  const rotateDeg = rot === 90 || rot === 180 || rot === 270 ? rot : 0;
  const ar = obj.aspectRatio;
  const aspectRatio =
    ar === '16:9' || ar === '4:3' || ar === '21:9' || ar === 'fill' || ar === 'zoom' ? ar : 'fit';
  return {
    brightness: clampRange(obj.brightness, 0.5, 1.8, 1),
    contrast: clampRange(obj.contrast, 0.5, 1.8, 1),
    saturation: clampRange(obj.saturation, 0, 2, 1),
    gamma: clampRange(obj.gamma, 0.5, 2, 1),
    hue: clampRange(obj.hue, -180, 180, 0),
    rotateDeg,
    flipH: Boolean(obj.flipH),
    flipV: Boolean(obj.flipV),
    aspectRatio,
    deinterlace: Boolean(obj.deinterlace),
    hwAccelHint: obj.hwAccelHint !== false,
  };
}

function sanitizeSubtitleStyle(raw: unknown): SubtitleStyle {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SUBTITLE_STYLE };
  const obj = raw as Partial<SubtitleStyle>;
  return {
    enabled: obj.enabled !== false,
    fontSizePx:
      typeof obj.fontSizePx === 'number' && Number.isFinite(obj.fontSizePx)
        ? Math.max(12, Math.min(36, Math.round(obj.fontSizePx)))
        : DEFAULT_SUBTITLE_STYLE.fontSizePx,
    color: typeof obj.color === 'string' && obj.color.trim() ? obj.color : DEFAULT_SUBTITLE_STYLE.color,
    bgOpacity:
      typeof obj.bgOpacity === 'number' && Number.isFinite(obj.bgOpacity)
        ? Math.max(0, Math.min(1, obj.bgOpacity))
        : DEFAULT_SUBTITLE_STYLE.bgOpacity,
    bottomOffsetPct:
      typeof obj.bottomOffsetPct === 'number' && Number.isFinite(obj.bottomOffsetPct)
        ? Math.max(2, Math.min(35, Math.round(obj.bottomOffsetPct)))
        : DEFAULT_SUBTITLE_STYLE.bottomOffsetPct,
    delayMs:
      typeof obj.delayMs === 'number' && Number.isFinite(obj.delayMs)
        ? Math.max(-5000, Math.min(5000, Math.round(obj.delayMs)))
        : 0,
  };
}

function sanitizeHotkeys(raw: unknown): HotkeyMap {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_HOTKEYS };
  const obj = raw as Partial<HotkeyMap>;
  const out: HotkeyMap = { ...DEFAULT_HOTKEYS };
  for (const key of Object.keys(DEFAULT_HOTKEYS) as Array<keyof HotkeyMap>) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = val.trim();
    }
  }
  return out;
}

function normalizeTrackRecord(raw: AudioTrack): AudioTrack {
  const mime = raw.mimeType || 'audio/mpeg';
  const inferredKind: MediaKind =
    raw.mediaKind === 'video' || mime.startsWith('video/') ? 'video' : 'audio';
  return {
    ...raw,
    genre: typeof raw.genre === 'string' ? raw.genre : '',
    year: typeof raw.year === 'number' && Number.isFinite(raw.year) ? raw.year : null,
    folderPath: typeof raw.folderPath === 'string' ? raw.folderPath : '',
    mediaKind: inferredKind,
    sourceType: raw.sourceType === 'stream' ? 'stream' : 'file',
    streamUrl: raw.streamUrl ?? null,
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    subtitleContent: raw.subtitleContent ?? null,
    subtitleLabel: raw.subtitleLabel ?? null,
    blob: raw.blob ?? null,
    fileHandle: raw.fileHandle ?? null,
  };
}

function sortBookmarks(items: BookmarkItem[]): BookmarkItem[] {
  return [...items].sort((a, b) => {
    if (a.timestampSec !== b.timestampSec) return a.timestampSec - b.timestampSec;
    return a.createdAt - b.createdAt;
  });
}

export async function getAllTracks(): Promise<AudioTrack[]> {
  const db = await getDb();
  const rows = await db.getAll('tracks');
  return rows.map(normalizeTrackRecord).sort((a, b) => b.addedAt - a.addedAt);
}

export async function getTrack(id: string): Promise<AudioTrack | null> {
  const db = await getDb();
  const track = await db.get('tracks', id);
  return track ? normalizeTrackRecord(track) : null;
}

export interface AddTrackInput {
  id?: string;
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number | null;
  folderPath?: string;
  mediaKind?: MediaKind;
  sourceType?: MediaSourceType;
  streamUrl?: string | null;
  durationSec: number;
  fileSize: number;
  mimeType: string;
  codec?: string;
  videoCodec?: string;
  audioCodec?: string;
  videoWidth?: number;
  videoHeight?: number;
  fps?: number;
  bitrate?: number;
  sampleRate?: number;
  addedAt?: number;
  lastPlayedAt?: number | null;
  playbackPosition?: number;
  playbackRate?: number;
  favorite?: boolean;
  completed?: boolean;
  peaks: number[];
  artworkDataUrl?: string | null;
  lyricsLrc?: string | null;
  subtitleContent?: string | null;
  subtitleLabel?: string | null;
  chapters?: MediaChapter[];
  fileHandle?: FileSystemFileHandle | null;
  blob?: Blob | null;
}

export async function addTrack(input: AddTrackInput): Promise<AudioTrack> {
  const db = await getDb();
  const mime = input.mimeType || input.blob?.type || 'audio/mpeg';
  const mediaKind: MediaKind =
    input.mediaKind ?? (mime.startsWith('video/') ? 'video' : 'audio');
  const fileSize = Math.max(
    0,
    Number.isFinite(input.fileSize) ? input.fileSize : (input.blob?.size ?? 0),
  );

  // Optimization #3: never persist large blobs or video blobs in IndexedDB (prevents Android OOM).
  const shouldPersistBlob =
    input.sourceType !== 'stream' &&
    mediaKind === 'audio' &&
    Boolean(input.blob) &&
    fileSize <= MAX_PERSISTED_AUDIO_BLOB_BYTES;

  const record: AudioTrack = {
    id: input.id || generateId('trk'),
    title: input.title.trim() || 'Untitled Media',
    artist: (input.artist ?? '').trim(),
    album: (input.album ?? '').trim(),
    genre: (input.genre ?? '').trim(),
    year:
      typeof input.year === 'number' && Number.isFinite(input.year) && input.year > 0
        ? Math.round(input.year)
        : null,
    folderPath: (input.folderPath ?? '').trim(),
    mediaKind,
    sourceType: input.sourceType ?? 'file',
    streamUrl: input.streamUrl ?? null,
    durationSec: Math.max(0, Number.isFinite(input.durationSec) ? input.durationSec : 0),
    fileSize,
    mimeType: mime,
    codec: (input.codec ?? '').trim(),
    videoCodec: input.videoCodec?.trim() || undefined,
    audioCodec: input.audioCodec?.trim() || undefined,
    videoWidth: input.videoWidth,
    videoHeight: input.videoHeight,
    fps: input.fps,
    bitrate: Math.max(0, Math.round(input.bitrate ?? 0)),
    sampleRate: Math.max(0, Math.round(input.sampleRate ?? 0)),
    addedAt: input.addedAt ?? Date.now(),
    lastPlayedAt: input.lastPlayedAt ?? null,
    playbackPosition: Math.max(
      0,
      Number.isFinite(input.playbackPosition) ? (input.playbackPosition as number) : 0,
    ),
    playbackRate: clampSpeed(input.playbackRate, 1),
    favorite: Boolean(input.favorite),
    completed: Boolean(input.completed),
    peaks: Array.isArray(input.peaks) && input.peaks.length > 0 ? [...input.peaks] : [],
    artworkDataUrl: input.artworkDataUrl ?? null,
    lyricsLrc: input.lyricsLrc ?? null,
    subtitleContent: input.subtitleContent ?? null,
    subtitleLabel: input.subtitleLabel ?? null,
    chapters: Array.isArray(input.chapters) ? [...input.chapters] : [],
    fileHandle: input.fileHandle ?? null,
    blob: shouldPersistBlob ? (input.blob ?? null) : null,
  };

  await db.put('tracks', record);
  return record;
}

export async function updateTrack(
  id: string,
  patch: Partial<
    Pick<
      AudioTrack,
      | 'title'
      | 'artist'
      | 'album'
      | 'genre'
      | 'year'
      | 'artworkDataUrl'
      | 'durationSec'
      | 'videoWidth'
      | 'videoHeight'
      | 'fps'
      | 'codec'
      | 'videoCodec'
      | 'audioCodec'
      | 'bitrate'
      | 'sampleRate'
      | 'playbackPosition'
      | 'playbackRate'
      | 'lastPlayedAt'
      | 'favorite'
      | 'completed'
      | 'peaks'
      | 'lyricsLrc'
      | 'subtitleContent'
      | 'subtitleLabel'
      | 'chapters'
    >
  >,
): Promise<AudioTrack | null> {
  const db = await getDb();
  const tx = db.transaction('tracks', 'readwrite');
  const store = tx.objectStore('tracks');
  const rawExisting = await store.get(id);
  if (!rawExisting) {
    await tx.done;
    return null;
  }
  const existing = normalizeTrackRecord(rawExisting);

  const nextDuration =
    patch.durationSec !== undefined && Number.isFinite(patch.durationSec) && patch.durationSec > 0
      ? patch.durationSec
      : existing.durationSec;

  const nextPos =
    patch.playbackPosition !== undefined && Number.isFinite(patch.playbackPosition)
      ? Math.max(
          0,
          nextDuration > 0
            ? Math.min(patch.playbackPosition, nextDuration)
            : patch.playbackPosition,
        )
      : existing.playbackPosition;

  const updated: AudioTrack = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
    artist: patch.artist !== undefined ? patch.artist.trim() : existing.artist,
    album: patch.album !== undefined ? patch.album.trim() : existing.album,
    genre: patch.genre !== undefined ? patch.genre.trim() : existing.genre,
    year: patch.year !== undefined ? patch.year : existing.year,
    artworkDataUrl:
      patch.artworkDataUrl !== undefined ? patch.artworkDataUrl : existing.artworkDataUrl,
    durationSec: nextDuration,
    videoWidth: patch.videoWidth !== undefined ? patch.videoWidth : existing.videoWidth,
    videoHeight: patch.videoHeight !== undefined ? patch.videoHeight : existing.videoHeight,
    fps: patch.fps !== undefined ? patch.fps : existing.fps,
    codec: patch.codec !== undefined ? patch.codec : existing.codec,
    videoCodec: patch.videoCodec !== undefined ? patch.videoCodec : existing.videoCodec,
    audioCodec: patch.audioCodec !== undefined ? patch.audioCodec : existing.audioCodec,
    bitrate: patch.bitrate !== undefined ? patch.bitrate : existing.bitrate,
    sampleRate: patch.sampleRate !== undefined ? patch.sampleRate : existing.sampleRate,
    playbackPosition: nextPos,
    playbackRate:
      patch.playbackRate !== undefined
        ? clampSpeed(patch.playbackRate, existing.playbackRate)
        : existing.playbackRate,
    lastPlayedAt: patch.lastPlayedAt !== undefined ? patch.lastPlayedAt : existing.lastPlayedAt,
    favorite: patch.favorite !== undefined ? patch.favorite : existing.favorite,
    completed: patch.completed !== undefined ? patch.completed : existing.completed,
    peaks: patch.peaks && patch.peaks.length > 0 ? [...patch.peaks] : existing.peaks,
    lyricsLrc: patch.lyricsLrc !== undefined ? patch.lyricsLrc : existing.lyricsLrc,
    subtitleContent:
      patch.subtitleContent !== undefined ? patch.subtitleContent : existing.subtitleContent,
    subtitleLabel:
      patch.subtitleLabel !== undefined ? patch.subtitleLabel : existing.subtitleLabel,
    chapters: patch.chapters !== undefined ? [...patch.chapters] : existing.chapters,
  };

  await store.put(updated);
  await tx.done;
  return updated;
}

export async function removeTrack(id: string): Promise<{ removedBookmarksCount: number }> {
  const db = await getDb();
  const tx = db.transaction(['tracks', 'bookmarks', 'playlists'], 'readwrite');
  const trackStore = tx.objectStore('tracks');
  const bookmarkStore = tx.objectStore('bookmarks');
  const playlistStore = tx.objectStore('playlists');

  const trackIndex = bookmarkStore.index('trackId');
  const bookmarkKeys = await trackIndex.getAllKeys(id);
  for (const key of bookmarkKeys) {
    await bookmarkStore.delete(key);
  }

  const playlists = await playlistStore.getAll();
  for (const pl of playlists) {
    if (pl.trackIds.includes(id)) {
      await playlistStore.put({
        ...pl,
        trackIds: pl.trackIds.filter((tid) => tid !== id),
        updatedAt: Date.now(),
      });
    }
  }

  await trackStore.delete(id);
  await tx.done;

  return { removedBookmarksCount: bookmarkKeys.length };
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await getDb();
  const rows = await db.getAll('playlists');
  return [...rows].sort((a, b) => a.createdAt - b.createdAt);
}

export async function createPlaylist(name: string, initialTrackIds: string[] = []): Promise<Playlist> {
  const now = Date.now();
  const playlist: Playlist = {
    id: generateId('pl'),
    name: name.trim() || 'Untitled Playlist',
    trackIds: [...new Set(initialTrackIds)],
    createdAt: now,
    updatedAt: now,
  };
  const db = await getDb();
  await db.put('playlists', playlist);
  return playlist;
}

export async function renamePlaylist(id: string, name: string): Promise<Playlist | null> {
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  const store = tx.objectStore('playlists');
  const existing = await store.get(id);
  if (!existing) {
    await tx.done;
    return null;
  }
  const updated: Playlist = {
    ...existing,
    name: name.trim() || existing.name,
    updatedAt: Date.now(),
  };
  await store.put(updated);
  await tx.done;
  return updated;
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('playlists', id);
}

export async function addTrackToPlaylist(playlistId: string, trackId: string): Promise<Playlist | null> {
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  const store = tx.objectStore('playlists');
  const existing = await store.get(playlistId);
  if (!existing) {
    await tx.done;
    return null;
  }
  if (existing.trackIds.includes(trackId)) {
    await tx.done;
    return existing;
  }
  const updated: Playlist = {
    ...existing,
    trackIds: [...existing.trackIds, trackId],
    updatedAt: Date.now(),
  };
  await store.put(updated);
  await tx.done;
  return updated;
}

export async function removeTrackFromPlaylist(
  playlistId: string,
  trackId: string,
): Promise<Playlist | null> {
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  const store = tx.objectStore('playlists');
  const existing = await store.get(playlistId);
  if (!existing) {
    await tx.done;
    return null;
  }
  const updated: Playlist = {
    ...existing,
    trackIds: existing.trackIds.filter((tid) => tid !== trackId),
    updatedAt: Date.now(),
  };
  await store.put(updated);
  await tx.done;
  return updated;
}

export async function reorderPlaylistTracks(
  playlistId: string,
  orderedTrackIds: string[],
): Promise<Playlist | null> {
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  const store = tx.objectStore('playlists');
  const existing = await store.get(playlistId);
  if (!existing) {
    await tx.done;
    return null;
  }
  const updated: Playlist = {
    ...existing,
    trackIds: [...new Set(orderedTrackIds)],
    updatedAt: Date.now(),
  };
  await store.put(updated);
  await tx.done;
  return updated;
}

export async function getBookmarksByTrack(trackId: string): Promise<BookmarkItem[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('bookmarks', 'trackId', trackId);
  return sortBookmarks(items);
}

export async function getAllBookmarks(): Promise<BookmarkItem[]> {
  const db = await getDb();
  const items = await db.getAll('bookmarks');
  return [...items].sort((a, b) => b.createdAt - a.createdAt);
}

export interface AddBookmarkInput {
  id?: string;
  trackId: string;
  trackTitle: string;
  timestampSec: number;
  note?: string;
  createdAt?: number;
}

export async function addBookmark(input: AddBookmarkInput): Promise<BookmarkItem> {
  if (!input.trackId.trim()) {
    throw new Error('trackId is required to create a bookmark.');
  }

  const bookmark: BookmarkItem = {
    id: input.id || generateId('bm'),
    trackId: input.trackId,
    trackTitle: input.trackTitle.trim() || 'Untitled Media',
    timestampSec: Math.max(
      0,
      Math.floor(Number.isFinite(input.timestampSec) ? input.timestampSec : 0),
    ),
    note: (input.note ?? '').trim(),
    createdAt: input.createdAt ?? Date.now(),
  };

  const db = await getDb();
  await db.put('bookmarks', bookmark);
  return bookmark;
}

export async function updateBookmarkNote(id: string, note: string): Promise<BookmarkItem | null> {
  const db = await getDb();
  const tx = db.transaction('bookmarks', 'readwrite');
  const store = tx.objectStore('bookmarks');
  const existing = await store.get(id);
  if (!existing) {
    await tx.done;
    return null;
  }
  const updated: BookmarkItem = {
    ...existing,
    note: note.trim(),
  };
  await store.put(updated);
  await tx.done;
  return updated;
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('bookmarks', id);
}

export async function getPreferences(): Promise<UserPreferences> {
  const db = await getDb();
  const tx = db.transaction('preferences', 'readonly');
  const store = tx.objectStore('preferences');

  const [
    locale,
    theme,
    shuffle,
    repeatMode,
    smartRewindSec,
    skipBackSec,
    skipForwardSec,
    trimSilence,
    voiceBoost,
    eqPreset,
    eqGains,
    volume,
    audioDelayMs,
    defaultSpeed,
    subtitleStyle,
    videoAdjustments,
    hotkeys,
  ] = await Promise.all([
    store.get('locale'),
    store.get('theme'),
    store.get('shuffle'),
    store.get('repeatMode'),
    store.get('smartRewindSec'),
    store.get('skipBackSec'),
    store.get('skipForwardSec'),
    store.get('trimSilence'),
    store.get('voiceBoost'),
    store.get('eqPreset'),
    store.get('eqGains'),
    store.get('volume'),
    store.get('audioDelayMs'),
    store.get('defaultSpeed'),
    store.get('subtitleStyle'),
    store.get('videoAdjustments'),
    store.get('hotkeys'),
  ]);
  await tx.done;

  return {
    locale: isValidLocale(locale) ? locale : DEFAULT_PREFERENCES.locale,
    theme: isValidTheme(theme) ? theme : DEFAULT_PREFERENCES.theme,
    shuffle: typeof shuffle === 'boolean' ? shuffle : DEFAULT_PREFERENCES.shuffle,
    repeatMode: isValidRepeat(repeatMode) ? repeatMode : DEFAULT_PREFERENCES.repeatMode,
    smartRewindSec: clampRewindSec(smartRewindSec, DEFAULT_PREFERENCES.smartRewindSec),
    skipBackSec: clampSkipSec(skipBackSec, DEFAULT_PREFERENCES.skipBackSec),
    skipForwardSec: clampSkipSec(skipForwardSec, DEFAULT_PREFERENCES.skipForwardSec),
    trimSilence: isValidTrimSilence(trimSilence) ? trimSilence : DEFAULT_PREFERENCES.trimSilence,
    voiceBoost: typeof voiceBoost === 'boolean' ? voiceBoost : DEFAULT_PREFERENCES.voiceBoost,
    eqPreset: isValidEqPreset(eqPreset) ? eqPreset : DEFAULT_PREFERENCES.eqPreset,
    eqGains: sanitizeEqGains(eqGains, DEFAULT_PREFERENCES.eqGains),
    volume: clampVolume(volume, DEFAULT_PREFERENCES.volume),
    audioDelayMs: clampAudioDelayMs(audioDelayMs, DEFAULT_PREFERENCES.audioDelayMs),
    defaultSpeed: clampSpeed(defaultSpeed, DEFAULT_PREFERENCES.defaultSpeed),
    subtitleStyle: sanitizeSubtitleStyle(subtitleStyle),
    videoAdjustments: sanitizeVideoAdjustments(videoAdjustments),
    hotkeys: sanitizeHotkeys(hotkeys),
  };
}

export async function setPreference<K extends PreferenceKey>(
  key: K,
  value: UserPreferences[K],
): Promise<void> {
  const db = await getDb();
  await db.put('preferences', value, key);
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('preferences', 'readwrite');
  const store = tx.objectStore('preferences');
  const entries = Object.entries(prefs) as Array<[PreferenceKey, UserPreferences[PreferenceKey]]>;
  for (const [key, val] of entries) {
    await store.put(val, key);
  }
  await tx.done;
}

export async function exportBackupData(): Promise<BackupPayload> {
  const [preferences, playlists, bookmarks] = await Promise.all([
    getPreferences(),
    getAllPlaylists(),
    getAllBookmarks(),
  ]);
  return {
    app: 'tapetomy',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    preferences,
    playlists,
    bookmarks,
  };
}

export async function serializeBackupJson(): Promise<string> {
  const payload = await exportBackupData();
  return JSON.stringify(payload, null, 2);
}

function validateBookmark(raw: unknown): BookmarkItem {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid bookmark record in backup.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    !obj.id.trim() ||
    typeof obj.trackId !== 'string' ||
    !obj.trackId.trim() ||
    typeof obj.trackTitle !== 'string' ||
    typeof obj.timestampSec !== 'number' ||
    !Number.isFinite(obj.timestampSec) ||
    obj.timestampSec < 0 ||
    typeof obj.note !== 'string' ||
    typeof obj.createdAt !== 'number' ||
    !Number.isFinite(obj.createdAt)
  ) {
    throw new Error('Malformed bookmark entry in backup file.');
  }

  return {
    id: obj.id,
    trackId: obj.trackId,
    trackTitle: obj.trackTitle,
    timestampSec: Math.floor(obj.timestampSec),
    note: obj.note,
    createdAt: obj.createdAt,
  };
}

function validatePlaylist(raw: unknown): Playlist {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid playlist record in backup.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    !obj.id.trim() ||
    typeof obj.name !== 'string' ||
    !Array.isArray(obj.trackIds) ||
    typeof obj.createdAt !== 'number' ||
    typeof obj.updatedAt !== 'number'
  ) {
    throw new Error('Malformed playlist entry in backup file.');
  }

  return {
    id: obj.id,
    name: obj.name,
    trackIds: obj.trackIds.filter((tid): tid is string => typeof tid === 'string'),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export async function importBackupJson(rawJson: string): Promise<{
  importedBookmarks: number;
  importedPlaylists: number;
  preferences: UserPreferences;
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup payload must be a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== 'tapetomy' || record.schemaVersion !== 1) {
    throw new Error('Unsupported or invalid Tapetomy backup format.');
  }

  if (!Array.isArray(record.bookmarks)) {
    throw new Error('Backup payload is missing bookmarks array.');
  }

  const bookmarks = record.bookmarks.map(validateBookmark);
  const playlists = Array.isArray(record.playlists) ? record.playlists.map(validatePlaylist) : [];
  const rawPrefs =
    record.preferences && typeof record.preferences === 'object'
      ? (record.preferences as Record<string, unknown>)
      : {};

  const preferences: UserPreferences = {
    locale: isValidLocale(rawPrefs.locale) ? rawPrefs.locale : DEFAULT_PREFERENCES.locale,
    theme: isValidTheme(rawPrefs.theme) ? rawPrefs.theme : DEFAULT_PREFERENCES.theme,
    shuffle: typeof rawPrefs.shuffle === 'boolean' ? rawPrefs.shuffle : DEFAULT_PREFERENCES.shuffle,
    repeatMode: isValidRepeat(rawPrefs.repeatMode)
      ? rawPrefs.repeatMode
      : DEFAULT_PREFERENCES.repeatMode,
    smartRewindSec: clampRewindSec(rawPrefs.smartRewindSec, DEFAULT_PREFERENCES.smartRewindSec),
    skipBackSec: clampSkipSec(rawPrefs.skipBackSec, DEFAULT_PREFERENCES.skipBackSec),
    skipForwardSec: clampSkipSec(rawPrefs.skipForwardSec, DEFAULT_PREFERENCES.skipForwardSec),
    trimSilence: isValidTrimSilence(rawPrefs.trimSilence)
      ? rawPrefs.trimSilence
      : DEFAULT_PREFERENCES.trimSilence,
    voiceBoost:
      typeof rawPrefs.voiceBoost === 'boolean'
        ? rawPrefs.voiceBoost
        : DEFAULT_PREFERENCES.voiceBoost,
    eqPreset: isValidEqPreset(rawPrefs.eqPreset)
      ? rawPrefs.eqPreset
      : DEFAULT_PREFERENCES.eqPreset,
    eqGains: sanitizeEqGains(rawPrefs.eqGains, DEFAULT_PREFERENCES.eqGains),
    volume: clampVolume(rawPrefs.volume, DEFAULT_PREFERENCES.volume),
    audioDelayMs: clampAudioDelayMs(rawPrefs.audioDelayMs, DEFAULT_PREFERENCES.audioDelayMs),
    defaultSpeed: clampSpeed(rawPrefs.defaultSpeed, DEFAULT_PREFERENCES.defaultSpeed),
    subtitleStyle: sanitizeSubtitleStyle(rawPrefs.subtitleStyle),
    videoAdjustments: sanitizeVideoAdjustments(rawPrefs.videoAdjustments),
    hotkeys: sanitizeHotkeys(rawPrefs.hotkeys),
  };

  const db = await getDb();
  const tx = db.transaction(['bookmarks', 'playlists', 'preferences'], 'readwrite');
  const bookmarkStore = tx.objectStore('bookmarks');
  const playlistStore = tx.objectStore('playlists');
  const prefStore = tx.objectStore('preferences');

  for (const bm of bookmarks) {
    await bookmarkStore.put(bm);
  }
  for (const pl of playlists) {
    await playlistStore.put(pl);
  }

  const entries = Object.entries(preferences) as Array<
    [PreferenceKey, UserPreferences[PreferenceKey]]
  >;
  for (const [key, val] of entries) {
    await prefStore.put(val, key);
  }
  await tx.done;

  return {
    importedBookmarks: bookmarks.length,
    importedPlaylists: playlists.length,
    preferences,
  };
}
