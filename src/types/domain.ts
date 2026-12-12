export type LocaleCode = 'id' | 'en';

export type ThemeMode = 'light' | 'dark' | 'system';

export type PlaybackStatus = 'empty' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended';

export type RepeatMode = 'off' | 'all' | 'one';

export type TrimSilenceMode = 'off' | 'mild' | 'strong';

export type EqPresetId =
  | 'normal'
  | 'podcast'
  | 'bass'
  | 'vocal'
  | 'acoustic'
  | 'night'
  | 'custom';

export type EqGains = [number, number, number, number, number];

export const EQ_BAND_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

export type SortOption = 'recent' | 'title' | 'duration' | 'progress';

export type SleepTimerMode = 'off' | '10' | '15' | '30' | '45' | '60' | 'end-of-track';

export type LibraryViewId =
  | 'all'
  | 'continue'
  | 'favorites'
  | 'bookmarks'
  | `playlist:${string}`;

export type NowPlayingTab = 'queue' | 'lyrics' | 'notes' | 'audio';

export type MobileMainTab = 'library' | 'playlists' | 'bookmarks';

export interface LrcLine {
  timeSec: number;
  text: string;
}

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  fileSize: number;
  mimeType: string;
  codec: string;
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
  blob: Blob;
}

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
  volume: number;
  defaultSpeed: number;
}

export interface BackupPayload {
  app: 'tapetomy';
  schemaVersion: 1;
  exportedAt: string;
  preferences: UserPreferences;
  playlists: Playlist[];
  bookmarks: BookmarkItem[];
}
