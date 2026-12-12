export type LocaleCode = 'id' | 'en';

export type ThemeMode = 'light' | 'dark' | 'system';

export type MediaKind = 'audio' | 'video';

export type MediaSourceType = 'file' | 'stream';

export type PlaybackStatus = 'empty' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended';

export type RepeatMode = 'off' | 'all' | 'one';

export type TrimSilenceMode = 'off' | 'mild' | 'strong';

export type EqPresetId =
  | 'normal'
  | 'rock'
  | 'pop'
  | 'jazz'
  | 'bass'
  | 'vocal'
  | 'podcast'
  | 'night'
  | 'custom';

export type EqGains = [number, number, number, number, number];

export const EQ_BAND_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

export type SortOption = 'recent' | 'title' | 'duration' | 'progress' | 'year' | 'artist';

export type LibraryGroupMode = 'none' | 'artist' | 'album' | 'genre' | 'year' | 'folder';

export type AspectRatioMode = 'fit' | '16:9' | '4:3' | '21:9' | 'fill' | 'zoom';

export type SleepTimerMode = 'off' | '10' | '15' | '30' | '45' | '60' | 'end-of-track';

export type LibraryViewId =
  | 'all'
  | 'continue'
  | 'favorites'
  | 'videos'
  | 'streams'
  | 'bookmarks'
  | `playlist:${string}`;

export type NowPlayingTab = 'queue' | 'lyrics' | 'notes' | 'audio' | 'video';

export type MobileMainTab = 'library' | 'playlists' | 'bookmarks';

export interface LrcLine {
  timeSec: number;
  text: string;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface MediaChapter {
  title: string;
  startSec: number;
  endSec?: number;
}

export interface MediaAudioTrackOption {
  id: string | number;
  label: string;
  language: string;
  active: boolean;
}

export interface MediaTextTrackOption {
  id: string | number;
  label: string;
  language: string;
  active: boolean;
}

export interface VideoAdjustments {
  brightness: number; // 0.5 - 1.8 (1.0 default)
  contrast: number; // 0.5 - 1.8 (1.0 default)
  saturation: number; // 0 - 2.0 (1.0 default)
  gamma: number; // 0.5 - 2.0 (1.0 default)
  hue: number; // -180 - 180 deg (0 default)
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  aspectRatio: AspectRatioMode;
  deinterlace: boolean;
  hwAccelHint: boolean;
}

export interface SubtitleStyle {
  enabled: boolean;
  fontSizePx: number;
  color: string;
  bgOpacity: number;
  bottomOffsetPct: number;
  delayMs: number;
}

export type HotkeyAction =
  | 'playPause'
  | 'stop'
  | 'skipBack'
  | 'skipForward'
  | 'speedDown'
  | 'speedUp'
  | 'mute'
  | 'fullscreen'
  | 'pip'
  | 'snapshot'
  | 'bookmark'
  | 'repeat'
  | 'shuffle';

export type HotkeyMap = Record<HotkeyAction, string>;

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: number | null;
  folderPath: string;
  mediaKind: MediaKind;
  sourceType: MediaSourceType;
  streamUrl?: string | null;
  durationSec: number;
  fileSize: number;
  mimeType: string;
  codec: string;
  videoCodec?: string;
  audioCodec?: string;
  videoWidth?: number;
  videoHeight?: number;
  fps?: number;
  bitrate: number;
  sampleRate: number;
  addedAt: number;
  lastPlayedAt: number | null;
  playbackPosition: number;
  playbackRate: number;
  favorite: boolean;
  completed: boolean;
  peaks: number[];
  artworkDataUrl: string | null;
  lyricsLrc: string | null;
  subtitleContent?: string | null;
  subtitleLabel?: string | null;
  chapters?: MediaChapter[];
  fileHandle?: FileSystemFileHandle | null;
  blob?: Blob | null;
}

export type MediaItem = AudioTrack;

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  trackId: string;
  trackTitle: string;
  timestampSec: number;
  note: string;
  createdAt: number;
}

export interface UserPreferences {
  locale: LocaleCode | null;
  theme: ThemeMode;
  shuffle: boolean;
  repeatMode: RepeatMode;
  smartRewindSec: number;
  skipBackSec: number;
  skipForwardSec: number;
  trimSilence: TrimSilenceMode;
  voiceBoost: boolean;
  eqPreset: EqPresetId;
  eqGains: EqGains;
  volume: number; // 0.0 to 2.0 (200% boost)
  audioDelayMs: number; // 0 to 2000 ms
  defaultSpeed: number; // 0.25 to 4.0
  subtitleStyle: SubtitleStyle;
  videoAdjustments: VideoAdjustments;
  hotkeys: HotkeyMap;
}

export interface BackupPayload {
  app: 'tapetomy';
  schemaVersion: 1;
  exportedAt: string;
  preferences: UserPreferences;
  playlists: Playlist[];
  bookmarks: BookmarkItem[];
}
