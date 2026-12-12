import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Camera,
  Cast,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileText,
  FlipHorizontal,
  FlipVertical,
  Heart,
  Info,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Subtitles,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { findActiveLrcIndex, parseLrc } from '../audio/lrcParser';
import { interpolate, t } from '../i18n';
import {
  activeBookmarksSignal,
  activeNativeTextTrackIndexSignal,
  activeTrackSignal,
  applyEqPreset,
  attachLrcToTrack,
  attachSubtitleAction,
  audioTracksListSignal,
  captureSnapshotAction,
  clearAbLoop,
  clearLrcFromTrack,
  clearQueueKeepActive,
  clearSubtitleAction,
  codecInspectorOpenSignal,
  currentTimeSecSignal,
  cycleAbLoop,
  cycleRepeatModeAction,
  deleteBookmarkAction,
  durationSecSignal,
  extendSleepTimerMinutes,
  loopASignal,
  loopBSignal,
  moveQueueItem,
  nativeTextTracksSignal,
  nowPlayingOpenSignal,
  nowPlayingTabSignal,
  pendingBookmarkEditIdSignal,
  pinBookmarkNow,
  playNextTrack,
  playPreviousTrack,
  playbackRateSignal,
  playbackStatusSignal,
  preferencesSignal,
  promptCastAction,
  queueTracksSignal,
  removeFromQueue,
  resetSubtitleStyleAction,
  resetVideoAdjustmentsAction,
  seekRelative,
  seekTo,
  selectAudioTrackAction,
  selectNativeTextTrackAction,
  selectTrack,
  setAudioDelayAction,
  setEqBandGain,
  setSkipIntervalsAction,
  setSleepTimer,
  setSmartRewindAction,
  setSpeed,
  setSubtitleStyleAction,
  setTrimSilenceAction,
  setVideoAdjustmentsAction,
  setVoiceBoostAction,
  setVolumeAction,
  showToast,
  sleepTimerModeSignal,
  sleepTimerRemainingSecSignal,
  stopPlayback,
  toggleFavoriteAction,
  toggleMuteAction,
  togglePictureInPictureAction,
  togglePlayPause,
  toggleShuffleAction,
  triggerDownloadFile,
  updateBookmarkNoteAction,
} from '../state/store';
import {
  EQ_BAND_LABELS,
  type AspectRatioMode,
  type EqPresetId,
  type NowPlayingTab,
  type SleepTimerMode,
  type TrimSilenceMode,
} from '../types/domain';
import {
  formatBitrateKbps,
  formatBookmarkStamp,
  formatDuration,
  formatMarkdownNotes,
  formatNotesTxt,
  formatRemaining,
  formatSpeed,
  slugifyTitle,
} from '../utils/formatters';
import { AudioVisualizer } from './AudioVisualizer';
import { CoverArt } from './CoverArt';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './ui/Popover';
import { Slider } from './ui/Slider';
import { Switch } from './ui/Switch';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from './ui/Tabs';
import { VideoStage } from './VideoStage';
import { WaveSurferBar } from './WaveSurferBar';

const ASPECT_OPTIONS: AspectRatioMode[] = ['fit', '16:9', '4:3', '21:9', 'fill', 'zoom'];
const SUB_COLORS = ['#FAF6EE', '#FDE047', '#67E8F9', '#FCA5A5'] as const;

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function NowPlayingPanel() {
  const isOpen = nowPlayingOpenSignal.value;
  if (!isOpen) return null;

  const dict = t.value;
  const track = activeTrackSignal.value;
  const queueTracks = queueTracksSignal.value;
  const bookmarks = activeBookmarksSignal.value;
  const activeTab = nowPlayingTabSignal.value;
  const status = playbackStatusSignal.value;
  const elapsed = currentTimeSecSignal.value;
  const duration = durationSecSignal.value || track?.durationSec || 0;
  const rate = playbackRateSignal.value;
  const loopA = loopASignal.value;
  const loopB = loopBSignal.value;
  const prefs = preferencesSignal.value;
  const adj = prefs.videoAdjustments;
  const subStyle = prefs.subtitleStyle;
  const audioTracks = audioTracksListSignal.value;
  const nativeSubs = nativeTextTracksSignal.value;
  const activeNativeSubIdx = activeNativeTextTrackIndexSignal.value;
  const sleepMode = sleepTimerModeSignal.value;
  const sleepRemaining = sleepTimerRemainingSecSignal.value;
  const pendingEditId = pendingBookmarkEditIdSignal.value;

  const isPlaying = status === 'playing';
  const isVideo = track?.mediaKind === 'video';

  const [notesQuery, setNotesQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [copiedJustNow, setCopiedJustNow] = useState(false);

  const noteInputRef = useRef<HTMLInputElement>(null);
  const lrcInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const activeLrcLineRef = useRef<HTMLButtonElement>(null);

  const lrcLines = track?.lyricsLrc ? parseLrc(track.lyricsLrc) : [];
  const activeLrcIdx = lrcLines.length > 0 ? findActiveLrcIndex(lrcLines, elapsed) : -1;

  useEffect(() => {
    if (!pendingEditId) return;
    const match = bookmarks.find((b) => b.id === pendingEditId);
    if (match) {
      setEditingId(match.id);
      setDraftNote(match.note);
      requestAnimationFrame(() => {
        noteInputRef.current?.focus();
      });
    }
  }, [pendingEditId, bookmarks]);

  useEffect(() => {
    if (activeTab === 'lyrics' && activeLrcLineRef.current) {
      activeLrcLineRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeLrcIdx, activeTab]);

  const startManualEdit = (id: string, currentNote: string) => {
    setEditingId(id);
    setDraftNote(currentNote);
    requestAnimationFrame(() => {
      noteInputRef.current?.focus();
      noteInputRef.current?.select();
    });
  };

  const commitDraft = async (id: string, noteValue: string) => {
    setEditingId(null);
    await updateBookmarkNoteAction(id, noteValue);
  };

  const handleLrcFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !track) return;
    const text = await file.text();
    await attachLrcToTrack(track.id, text);
    input.value = '';
  };

  const handleSubtitleFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !track) return;
    const text = await file.text();
    await attachSubtitleAction(track.id, text, file.name);
    showToast(dict.videoFx.subtitleLoaded);
    input.value = '';
  };

  const handleCopyMarkdown = async () => {
    if (!track) return;
    const md = formatMarkdownNotes({
      trackTitle: track.title,
      bookmarks,
      trackDurationSec: duration,
    });
    const ok = await copyTextToClipboard(md);
    if (ok) {
      setCopiedJustNow(true);
      showToast(dict.nowPlaying.copiedMarkdown);
      setTimeout(() => setCopiedJustNow(false), 1800);
    }
  };

  const handleDownloadMd = () => {
    if (!track) return;
    const md = formatMarkdownNotes({
      trackTitle: track.title,
      bookmarks,
      trackDurationSec: duration,
    });
    triggerDownloadFile(`${slugifyTitle(track.title)}-notes.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleDownloadTxt = () => {
    if (!track) return;
    const txt = formatNotesTxt({
      trackTitle: track.title,
      artist: track.artist,
      durationSec: duration,
      bookmarks,
    });
    triggerDownloadFile(`${slugifyTitle(track.title)}-notes.txt`, txt, 'text/plain;charset=utf-8');
  };

  const techBadge = track
    ? [
        track.mediaKind.toUpperCase(),
        track.videoWidth && track.videoHeight ? `${track.videoWidth}×${track.videoHeight}` : '',
        track.codec,
        formatBitrateKbps(track.bitrate),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const eqPresets: Array<{ id: Exclude<EqPresetId, 'custom'>; label: string }> = [
    { id: 'normal', label: dict.audioFx.presetNormal },
    { id: 'rock', label: dict.audioFx.presetRock },
    { id: 'pop', label: dict.audioFx.presetPop },
    { id: 'jazz', label: dict.audioFx.presetJazz },
    { id: 'bass', label: dict.audioFx.presetBass },
    { id: 'vocal', label: dict.audioFx.presetVocal },
    { id: 'podcast', label: dict.audioFx.presetPodcast },
    { id: 'night', label: dict.audioFx.presetNight },
  ];

  const trimOptions: Array<{ mode: TrimSilenceMode; label: string }> = [
    { mode: 'off', label: dict.audioFx.trimOff },
    { mode: 'mild', label: dict.audioFx.trimMild },
    { mode: 'strong', label: dict.audioFx.trimStrong },
  ];

  const sleepOptions: Array<{ mode: SleepTimerMode; label: string }> = [
    { mode: 'off', label: dict.player.sleepOff },
    { mode: '10', label: interpolate(dict.player.sleepMinutes, { min: 10 }) },
    { mode: '15', label: interpolate(dict.player.sleepMinutes, { min: 15 }) },
    { mode: '30', label: interpolate(dict.player.sleepMinutes, { min: 30 }) },
    { mode: '45', label: interpolate(dict.player.sleepMinutes, { min: 45 }) },
    { mode: '60', label: interpolate(dict.player.sleepMinutes, { min: 60 }) },
    { mode: 'end-of-track', label: dict.player.sleepEndOfTrack },
  ];

  const filteredNotes = track
    ? bookmarks.filter((bm) => {
        const q = notesQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          bm.note.toLowerCase().includes(q) ||
          formatBookmarkStamp(bm.timestampSec, duration).toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <aside
      class="fixed inset-0 z-40 md:static md:inset-auto md:w-[400px] lg:w-[440px] md:shrink-0 md:border-l md:border-[var(--tp-border)] bg-[var(--tp-surface)] flex flex-col overflow-hidden tp-sheet-enter"
      aria-label={dict.player.nowPlaying}
    >
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={(e) => void handleLrcFile(e)}
        class="hidden"
      />
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.ass,.ssa,.vtt,text/plain"
        onChange={(e) => void handleSubtitleFile(e)}
        class="hidden"
      />

      {/* Panel Header */}
      <div class="tp-safe-top shrink-0 border-b border-[var(--tp-border)] bg-[var(--tp-surface)]">
        <div class="h-13 px-3 md:px-4 flex items-center justify-between relative">
          <span
            class="md:hidden w-9 h-1 rounded-full bg-[var(--tp-border-strong)]/40 absolute top-1.5 left-1/2 -translate-x-1/2 pointer-events-none"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => {
              nowPlayingOpenSignal.value = false;
            }}
            aria-label={dict.player.back}
            class="md:hidden tp-icon-btn w-10 h-10 text-[var(--tp-ink-muted)]"
          >
            <ChevronDown size={20} strokeWidth={2.2} />
          </button>

          <span class="tp-badge">{dict.player.nowPlaying}</span>

          <div class="flex items-center gap-1">
            {track && (
              <button
                type="button"
                onClick={() => {
                  codecInspectorOpenSignal.value = true;
                }}
                aria-label={dict.inspector.title}
                title={dict.inspector.title}
                class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
              >
                <Info size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                nowPlayingOpenSignal.value = false;
              }}
              aria-label={dict.player.back}
              class="hidden md:inline-flex tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div class="flex-1 overflow-y-auto p-4 sm:p-5 tp-safe-bottom-sheet space-y-4">
        {track ? (
          <>
            {/* Media Stage: Video Player OR Mid-Century Audio Deck + Visualizer */}
            {isVideo ? (
              <VideoStage />
            ) : (
              <div class="space-y-3">
                <div class="flex flex-col items-center text-center gap-3 pt-1">
                  <CoverArt
                    title={track.title}
                    artworkDataUrl={track.artworkDataUrl}
                    size="lg"
                    mediaKind={track.mediaKind}
                  />
                </div>
                <AudioVisualizer />
              </div>
            )}

            {/* Track Title, Artist, Tech Badge */}
            <div class="text-center space-y-1">
              <div class="flex items-center justify-center gap-2">
                <h2 class="tp-display text-lg font-bold truncate">{track.title}</h2>
                <button
                  type="button"
                  onClick={() => void toggleFavoriteAction(track.id)}
                  aria-label={dict.library.favorite}
                  class={`tp-icon-btn w-7 h-7 shrink-0 ${
                    track.favorite ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                  }`}
                >
                  <Heart
                    size={14}
                    strokeWidth={2}
                    fill={track.favorite ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
              <p class="text-xs text-[var(--tp-ink-muted)] truncate">
                {track.artist || dict.library.unknownArtist}
                {track.album ? ` · ${track.album}` : ''}
              </p>
              {techBadge && <span class="tp-badge mt-1">{techBadge}</span>}
            </div>

            {/* Waveform Scrubber for Audio */}
            {!isVideo && (
              <div>
                <WaveSurferBar
                  track={track}
                  durationSec={duration}
                  bookmarks={bookmarks}
                  loopA={loopA}
                  loopB={loopB}
                />
                <div class="mt-1.5 flex items-center justify-between text-[11px] tp-mono text-[var(--tp-ink-muted)]">
                  <span>{formatDuration(elapsed)}</span>
                  <span>{formatRemaining(elapsed, duration)}</span>
                </div>
              </div>
            )}

            {/* Mobile Transport Controls */}
            <div class="md:hidden flex items-center justify-between max-w-xs mx-auto w-full pt-1">
              <button
                type="button"
                onClick={() => void toggleShuffleAction()}
                class={`tp-icon-btn w-9 h-9 ${
                  prefs.shuffle ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                }`}
                aria-label={dict.player.shuffle}
              >
                <Shuffle size={16} />
              </button>
              <button
                type="button"
                onClick={playPreviousTrack}
                class="tp-icon-btn w-10 h-10"
                aria-label={dict.player.prev}
              >
                <SkipBack size={18} />
              </button>
              <button
                type="button"
                onClick={() => seekRelative(-prefs.skipBackSec)}
                class="tp-icon-btn px-2 h-10 gap-0.5 text-[var(--tp-ink-muted)]"
              >
                <RotateCcw size={16} />
                <span class="tp-mono text-[10px] font-semibold">{prefs.skipBackSec}</span>
              </button>
              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? dict.player.pause : dict.player.play}
                class="tp-btn-primary w-13 h-13 rounded-full"
              >
                {isPlaying ? (
                  <Pause size={21} fill="currentColor" />
                ) : (
                  <Play size={21} fill="currentColor" class="ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={stopPlayback}
                aria-label={dict.player.stop}
                class="tp-icon-btn w-9 h-9 text-[var(--tp-ink-muted)]"
              >
                <Square size={14} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={() => seekRelative(prefs.skipForwardSec)}
                class="tp-icon-btn px-2 h-10 gap-0.5 text-[var(--tp-ink-muted)]"
              >
                <span class="tp-mono text-[10px] font-semibold">{prefs.skipForwardSec}</span>
                <RotateCw size={16} />
              </button>
              <button
                type="button"
                onClick={playNextTrack}
                class="tp-icon-btn w-10 h-10"
                aria-label={dict.player.next}
              >
                <SkipForward size={18} />
              </button>
              <button
                type="button"
                onClick={() => void cycleRepeatModeAction()}
                class={`tp-icon-btn w-9 h-9 ${
                  prefs.repeatMode !== 'off'
                    ? 'text-[var(--tp-accent)]'
                    : 'text-[var(--tp-ink-muted)]'
                }`}
                aria-label="Repeat"
              >
                {prefs.repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
              </button>
            </div>

            {/* Quick Tools Row */}
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = rate >= 4 ? 0.5 : Math.round((rate + 0.25) * 100) / 100;
                  setSpeed(next);
                }}
                data-active={Math.abs(rate - 1) > 0.01 ? 'true' : 'false'}
                class="tp-btn px-2.5 py-1.5 text-xs tp-mono"
              >
                {formatSpeed(rate)}
              </button>

              <button
                type="button"
                onClick={() => void pinBookmarkNow()}
                class="tp-btn px-2.5 py-1.5 text-xs"
              >
                <Bookmark size={13} strokeWidth={2} />
                <span>{dict.player.bookmark}</span>
              </button>

              <div class="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-active={loopA !== null ? 'true' : 'false'}
                  onClick={cycleAbLoop}
                  class="tp-btn px-2.5 py-1.5 text-xs tp-mono"
                >
                  <Repeat size={13} strokeWidth={2} />
                  <span>
                    {loopA !== null && loopB !== null
                      ? `${formatDuration(loopA)}–${formatDuration(loopB)}`
                      : loopA !== null
                        ? `${dict.player.abSetB} (${formatDuration(loopA)})`
                        : dict.player.abLoop}
                  </span>
                </button>
                {loopA !== null && (
                  <button
                    type="button"
                    onClick={clearAbLoop}
                    class="tp-icon-btn w-6 h-6 text-xs text-[var(--tp-ink-muted)]"
                    title={dict.player.abClear}
                  >
                    ×
                  </button>
                )}
              </div>

              <PopoverRoot>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-active={sleepMode !== 'off' ? 'true' : 'false'}
                    class="tp-btn px-2.5 py-1.5 text-xs tp-mono"
                  >
                    <Timer size={13} strokeWidth={2} />
                    <span>
                      {sleepMode === 'off'
                        ? dict.player.sleepTimer
                        : sleepMode === 'end-of-track'
                          ? dict.player.sleepEndOfTrack
                          : formatDuration(sleepRemaining)}
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverPortal>
                  <PopoverContent
                    side="bottom"
                    align="center"
                    sideOffset={6}
                    className="z-50 w-44 tp-card p-1.5 shadow-lg text-xs"
                  >
                    {sleepOptions.map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => setSleepTimer(opt.mode)}
                        class={`w-full text-left px-3 py-1.5 rounded-lg border-0 cursor-pointer ${
                          sleepMode === opt.mode
                            ? 'bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] font-semibold'
                            : 'bg-transparent text-[var(--tp-ink)] hover:bg-[var(--tp-surface-hover)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                    {sleepMode !== 'off' && sleepMode !== 'end-of-track' && (
                      <button
                        type="button"
                        onClick={() => extendSleepTimerMinutes(5)}
                        class="w-full mt-1 pt-1 border-t border-[var(--tp-border)] text-center py-1.5 text-[var(--tp-accent)] font-semibold bg-transparent border-0 cursor-pointer"
                      >
                        {dict.player.sleepPlus5}
                      </button>
                    )}
                  </PopoverContent>
                </PopoverPortal>
              </PopoverRoot>

              <button
                type="button"
                onClick={() => void promptCastAction()}
                class="tp-btn px-2.5 py-1.5 text-xs"
                title={dict.stream.cast}
              >
                <Cast size={13} />
              </button>
            </div>

            {/* Embedded Chapters Strip (if present in MKV/MP4) */}
            {track.chapters && track.chapters.length > 0 && (
              <div class="space-y-1.5 pt-2 border-t border-[var(--tp-border)]">
                <p class="tp-mono text-[10px] uppercase tracking-wider font-semibold text-[var(--tp-ink-muted)]">
                  {dict.player.chapters}
                </p>
                <div class="flex gap-1.5 overflow-x-auto tp-no-scrollbar pb-0.5">
                  {track.chapters.map((ch, idx) => (
                    <button
                      key={`chap-${idx}`}
                      type="button"
                      onClick={() => seekTo(ch.startSec)}
                      class="tp-btn shrink-0 px-2.5 py-1 text-[11px]"
                    >
                      <span class="tp-mono text-[var(--tp-accent)]">{formatDuration(ch.startSec)}</span>
                      <span class="truncate max-w-36">{ch.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 5 Radix Tabs: Queue | Lyrics | Notes | Audio & EQ | Video & Sub */}
            <TabsRoot
              value={activeTab}
              onValueChange={(val) => {
                nowPlayingTabSignal.value = val as NowPlayingTab;
              }}
              className="pt-3 border-t border-[var(--tp-border)]"
            >
              <TabsList className="grid grid-cols-5 gap-1 p-1 rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] mb-4">
                {(
                  [
                    { id: 'queue', label: dict.nowPlaying.tabQueue },
                    { id: 'lyrics', label: dict.nowPlaying.tabLyrics },
                    { id: 'notes', label: dict.nowPlaying.tabNotes },
                    { id: 'audio', label: dict.nowPlaying.tabAudio },
                    { id: 'video', label: dict.nowPlaying.tabVideo },
                  ] as const
                ).map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className={`py-1.5 px-1 rounded-md text-[10px] sm:text-[11px] font-semibold border-0 cursor-pointer transition-colors truncate ${
                      activeTab === tab.id
                        ? 'bg-[var(--tp-surface)] text-[var(--tp-ink)] shadow-xs'
                        : 'bg-transparent text-[var(--tp-ink-muted)] hover:text-[var(--tp-ink)]'
                    }`}
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              {/* Tab 1: Up Next Queue */}
              <TabsContent value="queue" className="space-y-2">
                {queueTracks.length > 1 && (
                  <div class="flex justify-end">
                    <button
                      type="button"
                      onClick={clearQueueKeepActive}
                      class="text-[11px] text-[var(--tp-ink-muted)] hover:text-[var(--tp-ink)] bg-transparent border-0 cursor-pointer"
                    >
                      {dict.nowPlaying.queueClear}
                    </button>
                  </div>
                )}

                {queueTracks.length === 0 ? (
                  <p class="py-8 text-center text-xs text-[var(--tp-ink-muted)]">
                    {dict.nowPlaying.queueEmpty}
                  </p>
                ) : (
                  <div class="tp-card divide-y divide-[var(--tp-border)] overflow-hidden">
                    {queueTracks.map((qTr, idx) => {
                      const isCurrent = qTr.id === track.id;
                      return (
                        <div
                          key={`${qTr.id}-${idx}`}
                          class={`flex items-center gap-2.5 px-3 py-2 ${
                            isCurrent ? 'bg-[var(--tp-accent-soft)]/45' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectTrack(qTr.id, true)}
                            class="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
                          >
                            <CoverArt
                              title={qTr.title}
                              artworkDataUrl={qTr.artworkDataUrl}
                              size="xs"
                              mediaKind={qTr.mediaKind}
                            />
                            <div class="min-w-0 flex-1">
                              <p
                                class={`text-xs font-medium truncate ${
                                  isCurrent ? 'text-[var(--tp-accent)] font-semibold' : ''
                                }`}
                              >
                                {qTr.title}
                              </p>
                              <p class="text-[11px] text-[var(--tp-ink-muted)] tp-mono">
                                {formatDuration(qTr.durationSec)}
                              </p>
                            </div>
                          </button>

                          <div class="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveQueueItem(idx, 'up')}
                              class="tp-icon-btn w-6 h-6 text-[var(--tp-ink-muted)]"
                              aria-label={dict.library.playNext}
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === queueTracks.length - 1}
                              onClick={() => moveQueueItem(idx, 'down')}
                              class="tp-icon-btn w-6 h-6 text-[var(--tp-ink-muted)]"
                              aria-label="Move down"
                            >
                              <ArrowDown size={12} />
                            </button>
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => removeFromQueue(qTr.id)}
                                class="tp-icon-btn w-6 h-6 text-[var(--tp-ink-muted)] hover:text-[var(--tp-danger)]"
                                aria-label={dict.app.delete}
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              {/* Tab 2: Synced Lyrics (.lrc) */}
              <TabsContent value="lyrics" className="space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => lrcInputRef.current?.click()}
                    class="tp-btn px-3 py-1.5 text-xs"
                  >
                    <Upload size={13} strokeWidth={2} />
                    <span>
                      {lrcLines.length > 0
                        ? dict.nowPlaying.lyricsReplace
                        : dict.nowPlaying.lyricsUpload}
                    </span>
                  </button>

                  {track.lyricsLrc && (
                    <button
                      type="button"
                      onClick={() => void clearLrcFromTrack(track.id)}
                      class="tp-btn px-2.5 py-1.5 text-xs text-[var(--tp-ink-muted)]"
                    >
                      {dict.nowPlaying.lyricsClear}
                    </button>
                  )}
                </div>

                {lrcLines.length > 0 ? (
                  <div class="space-y-1 max-h-72 overflow-y-auto pr-1">
                    {lrcLines.map((line, i) => {
                      const active = i === activeLrcIdx;
                      return (
                        <button
                          key={`${line.timeSec}-${i}`}
                          ref={active ? activeLrcLineRef : undefined}
                          type="button"
                          onClick={() => seekTo(line.timeSec)}
                          class={`w-full text-left px-3 py-2 rounded-lg border-0 cursor-pointer transition-colors flex items-baseline gap-2.5 ${
                            active
                              ? 'bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] font-semibold'
                              : 'bg-transparent text-[var(--tp-ink)] hover:bg-[var(--tp-surface-muted)]'
                          }`}
                        >
                          <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)] shrink-0">
                            {formatDuration(line.timeSec)}
                          </span>
                          <span class="text-xs leading-relaxed">{line.text}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : track.lyricsLrc ? (
                  <pre class="whitespace-pre-wrap text-xs text-[var(--tp-ink)] font-sans leading-relaxed p-3 rounded-lg bg-[var(--tp-surface-muted)]">
                    {track.lyricsLrc}
                  </pre>
                ) : (
                  <p class="py-8 text-center text-xs text-[var(--tp-ink-muted)]">
                    {dict.nowPlaying.lyricsEmpty}
                  </p>
                )}
              </TabsContent>

              {/* Tab 3: Timestamp Notes */}
              <TabsContent value="notes" className="space-y-3">
                {bookmarks.length > 0 && (
                  <div class="relative">
                    <Search
                      size={13}
                      class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tp-ink-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      value={notesQuery}
                      placeholder={dict.nowPlaying.notesSearch}
                      onInput={(e) => setNotesQuery((e.currentTarget as HTMLInputElement).value)}
                      class="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/60 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
                    />
                  </div>
                )}

                {filteredNotes.length === 0 ? (
                  <p class="py-8 text-center text-xs text-[var(--tp-ink-muted)]">
                    {dict.nowPlaying.notesEmpty}
                  </p>
                ) : (
                  <div class="space-y-2.5">
                    {filteredNotes.map((bm) => {
                      const stamp = formatBookmarkStamp(bm.timestampSec, duration);
                      const isEditing = editingId === bm.id;
                      return (
                        <div key={bm.id} class="tp-card p-3">
                          <div class="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => seekTo(bm.timestampSec)}
                              class="px-2 py-0.5 rounded bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] text-[11px] font-semibold tp-mono border-0 cursor-pointer"
                            >
                              {stamp}
                            </button>
                            <div class="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startManualEdit(bm.id, bm.note)}
                                class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
                                aria-label="Edit note"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteBookmarkAction(bm.id)}
                                class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)] hover:text-[var(--tp-danger)]"
                                aria-label="Delete bookmark"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          {isEditing ? (
                            <input
                              ref={noteInputRef}
                              type="text"
                              value={draftNote}
                              placeholder={interpolate(dict.nowPlaying.notesPlaceholder, {
                                stamp,
                              })}
                              onInput={(e) =>
                                setDraftNote((e.currentTarget as HTMLInputElement).value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitDraft(bm.id, draftNote);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  if (pendingEditId === bm.id) {
                                    void commitDraft(bm.id, '');
                                  } else {
                                    setEditingId(null);
                                  }
                                }
                              }}
                              onBlur={() => void commitDraft(bm.id, draftNote)}
                              class="mt-2 w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--tp-accent)] bg-[var(--tp-surface)] text-[var(--tp-ink)] focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startManualEdit(bm.id, bm.note)}
                              class="mt-1.5 w-full text-left text-xs bg-transparent border-0 p-0 cursor-text text-[var(--tp-ink)]"
                            >
                              {bm.note.trim() || (
                                <span class="italic text-[var(--tp-ink-muted)]">Bookmark</span>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div class="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMarkdown()}
                    class="tp-btn-primary w-full py-2 px-3 text-xs"
                  >
                    {copiedJustNow ? <Check size={14} /> : <Copy size={14} />}
                    <span>
                      {copiedJustNow
                        ? dict.nowPlaying.copiedMarkdown
                        : dict.nowPlaying.copyMarkdown}
                    </span>
                  </button>
                  <div class="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadMd}
                      class="tp-btn py-1.5 px-3 text-xs"
                    >
                      <FileText size={13} />
                      <span>{dict.nowPlaying.exportMd}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      class="tp-btn py-1.5 px-3 text-xs"
                    >
                      <Download size={13} />
                      <span>{dict.nowPlaying.exportTxt}</span>
                    </button>
                  </div>
                </div>
              </TabsContent>

              {/* Tab 4: Audio & EQ (200% Boost, Multi-Audio Track, Audio Delay, EQ, DSP) */}
              <TabsContent value="audio" className="space-y-5">
                {/* Volume 0% - 200% Boost */}
                <div class="space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold">{dict.audioFx.volumeBoostTitle}</span>
                    <span
                      class={`tp-mono font-semibold ${
                        prefs.volume > 1.02 ? 'text-[var(--tp-accent)]' : ''
                      }`}
                    >
                      {Math.round(prefs.volume * 100)}%
                    </span>
                  </div>
                  <div class="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void toggleMuteAction()}
                      aria-label={dict.player.mute}
                      class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)] shrink-0"
                    >
                      {prefs.volume <= 0.01 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    </button>
                    <Slider
                      value={prefs.volume}
                      min={0}
                      max={2}
                      step={0.05}
                      ariaLabel={dict.player.volume}
                      onValueChange={(v) => void setVolumeAction(v)}
                    />
                  </div>
                </div>

                {/* Multi-Audio Track Selector */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2">
                  <p class="text-xs font-semibold">{dict.audioFx.audioTrackLabel}</p>
                  {audioTracks.length > 1 ? (
                    <div class="flex flex-wrap gap-1.5">
                      {audioTracks.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          data-active={tr.active ? 'true' : 'false'}
                          onClick={() => selectAudioTrackAction(tr.id)}
                          class="tp-btn px-2.5 py-1 text-[11px]"
                        >
                          {tr.label}
                          {tr.language ? ` (${tr.language})` : ''}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p class="text-[11px] text-[var(--tp-ink-muted)]">
                      {dict.audioFx.audioTrackDefault}
                    </p>
                  )}
                </div>

                {/* Audio Sync Delay (ms) */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold">{dict.audioFx.audioDelayLabel}</span>
                    <span class="tp-mono text-[11px]">+{prefs.audioDelayMs} ms</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <Slider
                      value={prefs.audioDelayMs}
                      min={0}
                      max={2000}
                      step={25}
                      ariaLabel={dict.audioFx.audioDelayLabel}
                      onValueChange={(v) => void setAudioDelayAction(v)}
                    />
                    {prefs.audioDelayMs !== 0 && (
                      <button
                        type="button"
                        onClick={() => void setAudioDelayAction(0)}
                        class="tp-btn px-2 py-1 text-[10px]"
                      >
                        0
                      </button>
                    )}
                  </div>
                </div>

                {/* 5-Band EQ */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-3">
                  <div class="flex items-center justify-between">
                    <h4 class="text-xs font-semibold">{dict.audioFx.eqTitle}</h4>
                    <button
                      type="button"
                      onClick={() => void applyEqPreset('normal')}
                      class="text-[11px] text-[var(--tp-ink-muted)] hover:text-[var(--tp-ink)] bg-transparent border-0 cursor-pointer"
                    >
                      {dict.audioFx.eqReset}
                    </button>
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    {eqPresets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        data-active={prefs.eqPreset === p.id ? 'true' : 'false'}
                        onClick={() => void applyEqPreset(p.id)}
                        class="tp-btn px-2.5 py-1 text-[11px]"
                      >
                        {p.label}
                      </button>
                    ))}
                    {prefs.eqPreset === 'custom' && (
                      <span class="tp-btn px-2.5 py-1 text-[11px]" data-active="true">
                        {dict.audioFx.presetCustom}
                      </span>
                    )}
                  </div>

                  <div class="space-y-2">
                    {EQ_BAND_LABELS.map((label, idx) => {
                      const gain = prefs.eqGains[idx];
                      return (
                        <div
                          key={label}
                          class="grid grid-cols-[54px_1fr_52px] items-center gap-2.5"
                        >
                          <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)]">
                            {label}
                          </span>
                          <Slider
                            value={gain}
                            min={-12}
                            max={12}
                            step={0.5}
                            ariaLabel={label}
                            onValueChange={(v) => void setEqBandGain(idx, v)}
                          />
                          <span class="tp-mono text-[11px] text-right">
                            {gain > 0 ? '+' : ''}
                            {gain.toFixed(1)} dB
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Trim Silence */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2">
                  <div>
                    <p class="text-xs font-semibold">{dict.audioFx.trimSilenceLabel}</p>
                    <p class="text-[11px] text-[var(--tp-ink-muted)]">
                      {dict.audioFx.trimSilenceDesc}
                    </p>
                  </div>
                  <div class="grid grid-cols-3 gap-1.5">
                    {trimOptions.map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        data-active={prefs.trimSilence === opt.mode ? 'true' : 'false'}
                        onClick={() => void setTrimSilenceAction(opt.mode)}
                        class="tp-btn py-1.5 text-xs"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Voice Boost */}
                <div class="pt-3 border-t border-[var(--tp-border)] flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-xs font-semibold">{dict.audioFx.voiceBoostLabel}</p>
                    <p class="text-[11px] text-[var(--tp-ink-muted)]">
                      {dict.audioFx.voiceBoostDesc}
                    </p>
                  </div>
                  <Switch
                    checked={prefs.voiceBoost}
                    onCheckedChange={(v) => void setVoiceBoostAction(v)}
                    ariaLabel={dict.audioFx.voiceBoostLabel}
                  />
                </div>

                {/* Smart Auto-Rewind */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2">
                  <div>
                    <p class="text-xs font-semibold">{dict.audioFx.smartRewindLabel}</p>
                    <p class="text-[11px] text-[var(--tp-ink-muted)]">
                      {dict.audioFx.smartRewindDesc}
                    </p>
                  </div>
                  <div class="grid grid-cols-4 gap-1.5">
                    {[0, 2, 5, 10].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        data-active={prefs.smartRewindSec === sec ? 'true' : 'false'}
                        onClick={() => void setSmartRewindAction(sec)}
                        class="tp-btn py-1.5 text-xs tp-mono"
                      >
                        {sec === 0 ? dict.audioFx.rewindOff : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Skip Intervals (5s, 10s, 15s, 30s) */}
                <div class="pt-3 border-t border-[var(--tp-border)] grid grid-cols-2 gap-3">
                  <div>
                    <p class="text-[11px] text-[var(--tp-ink-muted)] mb-1.5">
                      {dict.audioFx.skipBack}
                    </p>
                    <div class="grid grid-cols-4 gap-1">
                      {[5, 10, 15, 30].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          data-active={prefs.skipBackSec === sec ? 'true' : 'false'}
                          onClick={() => void setSkipIntervalsAction(sec, prefs.skipForwardSec)}
                          class="tp-btn py-1 text-[10px] tp-mono"
                        >
                          -{sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p class="text-[11px] text-[var(--tp-ink-muted)] mb-1.5">
                      {dict.audioFx.skipForward}
                    </p>
                    <div class="grid grid-cols-4 gap-1">
                      {[5, 10, 15, 30].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          data-active={prefs.skipForwardSec === sec ? 'true' : 'false'}
                          onClick={() => void setSkipIntervalsAction(prefs.skipBackSec, sec)}
                          class="tp-btn py-1 text-[10px] tp-mono"
                        >
                          +{sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab 5: Video Adjustments, Aspect Ratio, Deinterlace & Subtitles */}
              <TabsContent value="video" className="space-y-5">
                {!isVideo && (
                  <p class="text-[11px] text-[var(--tp-ink-muted)] rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 p-2.5">
                    {dict.videoFx.videoOnlyHint}
                  </p>
                )}

                {/* Quick Video Actions: Snapshot, PiP, Fullscreen */}
                <div class="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={!isVideo}
                    onClick={() => void captureSnapshotAction()}
                    class="tp-btn py-2 px-2 text-[11px]"
                  >
                    <Camera size={13} />
                    <span class="truncate">{dict.videoFx.snapshot}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isVideo}
                    onClick={() => void togglePictureInPictureAction()}
                    class="tp-btn py-2 px-2 text-[11px]"
                  >
                    <PictureInPicture2 size={13} />
                    <span class="truncate">PiP</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isVideo}
                    onClick={() => window.dispatchEvent(new CustomEvent('tapetomy:toggle-fullscreen'))}
                    class="tp-btn py-2 px-2 text-[11px]"
                  >
                    <span class="truncate">{dict.videoFx.fullscreen}</span>
                  </button>
                </div>

                {/* Aspect Ratio & Zoom/Crop */}
                <div class="space-y-2">
                  <p class="text-xs font-semibold">{dict.videoFx.aspectRatio}</p>
                  <div class="grid grid-cols-3 gap-1.5">
                    {ASPECT_OPTIONS.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        data-active={adj.aspectRatio === mode ? 'true' : 'false'}
                        onClick={() => void setVideoAdjustmentsAction({ aspectRatio: mode })}
                        class="tp-btn py-1.5 text-[11px] tp-mono uppercase"
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rotate & Flip */}
                <div class="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void setVideoAdjustmentsAction({
                        rotateDeg: (((adj.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                      })
                    }
                    class="tp-btn py-1.5 text-xs"
                  >
                    <RotateCw size={13} />
                    <span>{adj.rotateDeg}°</span>
                  </button>
                  <button
                    type="button"
                    data-active={adj.flipH ? 'true' : 'false'}
                    onClick={() => void setVideoAdjustmentsAction({ flipH: !adj.flipH })}
                    class="tp-btn py-1.5 text-xs"
                  >
                    <FlipHorizontal size={13} />
                    <span>{dict.videoFx.flipH}</span>
                  </button>
                  <button
                    type="button"
                    data-active={adj.flipV ? 'true' : 'false'}
                    onClick={() => void setVideoAdjustmentsAction({ flipV: !adj.flipV })}
                    class="tp-btn py-1.5 text-xs"
                  >
                    <FlipVertical size={13} />
                    <span>{dict.videoFx.flipV}</span>
                  </button>
                </div>

                {/* Video Filter Sliders (CSS GPU + lazy SVG Gamma) */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold">Filters</span>
                    <button
                      type="button"
                      onClick={() => void resetVideoAdjustmentsAction()}
                      class="text-[11px] text-[var(--tp-ink-muted)] hover:text-[var(--tp-ink)] bg-transparent border-0 cursor-pointer"
                    >
                      {dict.app.reset}
                    </button>
                  </div>

                  {(
                    [
                      {
                        label: dict.videoFx.brightness,
                        val: adj.brightness,
                        min: 0.5,
                        max: 1.8,
                        step: 0.05,
                        fmt: `${Math.round(adj.brightness * 100)}%`,
                        onChange: (v: number) => void setVideoAdjustmentsAction({ brightness: v }),
                      },
                      {
                        label: dict.videoFx.contrast,
                        val: adj.contrast,
                        min: 0.5,
                        max: 1.8,
                        step: 0.05,
                        fmt: `${Math.round(adj.contrast * 100)}%`,
                        onChange: (v: number) => void setVideoAdjustmentsAction({ contrast: v }),
                      },
                      {
                        label: dict.videoFx.saturation,
                        val: adj.saturation,
                        min: 0,
                        max: 2,
                        step: 0.05,
                        fmt: `${Math.round(adj.saturation * 100)}%`,
                        onChange: (v: number) => void setVideoAdjustmentsAction({ saturation: v }),
                      },
                      {
                        label: dict.videoFx.gamma,
                        val: adj.gamma,
                        min: 0.5,
                        max: 2,
                        step: 0.05,
                        fmt: adj.gamma.toFixed(2),
                        onChange: (v: number) => void setVideoAdjustmentsAction({ gamma: v }),
                      },
                      {
                        label: dict.videoFx.hue,
                        val: adj.hue,
                        min: -180,
                        max: 180,
                        step: 5,
                        fmt: `${adj.hue}°`,
                        onChange: (v: number) => void setVideoAdjustmentsAction({ hue: v }),
                      },
                    ] as const
                  ).map((row) => (
                    <div key={row.label} class="grid grid-cols-[78px_1fr_48px] items-center gap-2">
                      <span class="text-[11px] text-[var(--tp-ink-muted)] truncate">{row.label}</span>
                      <Slider
                        value={row.val}
                        min={row.min}
                        max={row.max}
                        step={row.step}
                        ariaLabel={row.label}
                        onValueChange={row.onChange}
                      />
                      <span class="tp-mono text-[11px] text-right">{row.fmt}</span>
                    </div>
                  ))}
                </div>

                {/* Deinterlace & Hardware Acceleration */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-medium">{dict.videoFx.deinterlace}</span>
                    <Switch
                      checked={adj.deinterlace}
                      onCheckedChange={(v) => void setVideoAdjustmentsAction({ deinterlace: v })}
                      ariaLabel={dict.videoFx.deinterlace}
                    />
                  </div>
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="text-[var(--tp-ink-muted)]">{dict.videoFx.hwAccel}</span>
                    <span class="tp-badge">
                      {adj.hwAccelHint && !adj.deinterlace
                        ? dict.videoFx.hwAccelActive
                        : dict.videoFx.hwAccelCanvas}
                    </span>
                  </div>
                </div>

                {/* Subtitles (.srt / .ass / .vtt + Customization + Delay Sync) */}
                <div class="pt-3 border-t border-[var(--tp-border)] space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                      <Subtitles size={14} class="text-[var(--tp-accent)]" />
                      <span class="text-xs font-semibold">{dict.videoFx.subtitlesTitle}</span>
                    </div>
                    <Switch
                      checked={subStyle.enabled}
                      onCheckedChange={(v) => void setSubtitleStyleAction({ enabled: v })}
                      ariaLabel={dict.videoFx.subtitleEnable}
                    />
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => subInputRef.current?.click()}
                      class="tp-btn px-3 py-1.5 text-xs"
                    >
                      <Upload size={13} />
                      <span>{track.subtitleLabel || dict.videoFx.subtitleUpload}</span>
                    </button>
                    {track.subtitleContent && (
                      <button
                        type="button"
                        onClick={() => void clearSubtitleAction(track.id)}
                        class="tp-btn px-2.5 py-1.5 text-xs text-[var(--tp-danger)]"
                      >
                        {dict.videoFx.subtitleClear}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void resetSubtitleStyleAction()}
                      class="tp-btn px-2.5 py-1.5 text-xs"
                    >
                      {dict.app.reset}
                    </button>
                  </div>

                  {nativeSubs.length > 0 && (
                    <div class="space-y-1">
                      <p class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.nativeSubtitles}
                      </p>
                      <div class="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          data-active={activeNativeSubIdx === null ? 'true' : 'false'}
                          onClick={() => selectNativeTextTrackAction(null)}
                          class="tp-btn px-2 py-1 text-[11px]"
                        >
                          {dict.videoFx.subtitlesOff}
                        </button>
                        {nativeSubs.map((ns) => (
                          <button
                            key={ns.id}
                            type="button"
                            data-active={activeNativeSubIdx === Number(ns.id) ? 'true' : 'false'}
                            onClick={() => selectNativeTextTrackAction(Number(ns.id))}
                            class="tp-btn px-2 py-1 text-[11px]"
                          >
                            {ns.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Subtitle Appearance & Delay Sync */}
                  <div class="space-y-2">
                    <div class="grid grid-cols-[88px_1fr_48px] items-center gap-2">
                      <span class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.subtitleFontSize}
                      </span>
                      <Slider
                        value={subStyle.fontSizePx}
                        min={12}
                        max={34}
                        step={1}
                        ariaLabel={dict.videoFx.subtitleFontSize}
                        onValueChange={(v) => void setSubtitleStyleAction({ fontSizePx: v })}
                      />
                      <span class="tp-mono text-[11px] text-right">{subStyle.fontSizePx}px</span>
                    </div>

                    <div class="grid grid-cols-[88px_1fr_48px] items-center gap-2">
                      <span class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.subtitleBgOpacity}
                      </span>
                      <Slider
                        value={subStyle.bgOpacity}
                        min={0}
                        max={1}
                        step={0.05}
                        ariaLabel={dict.videoFx.subtitleBgOpacity}
                        onValueChange={(v) => void setSubtitleStyleAction({ bgOpacity: v })}
                      />
                      <span class="tp-mono text-[11px] text-right">
                        {Math.round(subStyle.bgOpacity * 100)}%
                      </span>
                    </div>

                    <div class="grid grid-cols-[88px_1fr_48px] items-center gap-2">
                      <span class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.subtitlePosition}
                      </span>
                      <Slider
                        value={subStyle.bottomOffsetPct}
                        min={2}
                        max={30}
                        step={1}
                        ariaLabel={dict.videoFx.subtitlePosition}
                        onValueChange={(v) => void setSubtitleStyleAction({ bottomOffsetPct: v })}
                      />
                      <span class="tp-mono text-[11px] text-right">{subStyle.bottomOffsetPct}%</span>
                    </div>

                    <div class="grid grid-cols-[88px_1fr_48px] items-center gap-2">
                      <span class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.subtitleDelay}
                      </span>
                      <Slider
                        value={subStyle.delayMs}
                        min={-5000}
                        max={5000}
                        step={100}
                        ariaLabel={dict.videoFx.subtitleDelay}
                        onValueChange={(v) => void setSubtitleStyleAction({ delayMs: v })}
                      />
                      <span class="tp-mono text-[11px] text-right">
                        {subStyle.delayMs > 0 ? `+${subStyle.delayMs}` : subStyle.delayMs}
                      </span>
                    </div>

                    <div class="flex items-center justify-between pt-1">
                      <span class="text-[11px] text-[var(--tp-ink-muted)]">
                        {dict.videoFx.subtitleColor}
                      </span>
                      <div class="flex items-center gap-1.5">
                        {SUB_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => void setSubtitleStyleAction({ color: hex })}
                            aria-label={hex}
                            class={`w-5 h-5 rounded-full border cursor-pointer ${
                              subStyle.color === hex
                                ? 'ring-2 ring-[var(--tp-accent)] border-white'
                                : 'border-[var(--tp-border)]'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </TabsRoot>
          </>
        ) : (
          <div class="py-16 text-center text-sm text-[var(--tp-ink-muted)]">
            {dict.player.noTrack}
          </div>
        )}
      </div>
    </aside>
  );
}
