import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileText,
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { findActiveLrcIndex, parseLrc } from '../audio/lrcParser';
import { interpolate, t } from '../i18n';
import {
  activeBookmarksSignal,
  activeTrackSignal,
  applyEqPreset,
  attachLrcToTrack,
  clearAbLoop,
  clearLrcFromTrack,
  clearQueueKeepActive,
  currentTimeSecSignal,
  cycleAbLoop,
  cycleRepeatModeAction,
  deleteBookmarkAction,
  durationSecSignal,
  extendSleepTimerMinutes,
  loopASignal,
  loopBSignal,
  moveQueueItem,
  nowPlayingOpenSignal,
  nowPlayingTabSignal,
  pendingBookmarkEditIdSignal,
  pinBookmarkNow,
  playNextTrack,
  playPreviousTrack,
  playbackRateSignal,
  playbackStatusSignal,
  preferencesSignal,
  queueTracksSignal,
  removeFromQueue,
  seekRelative,
  seekTo,
  selectTrack,
  setEqBandGain,
  setSkipIntervalsAction,
  setSleepTimer,
  setSmartRewindAction,
  setSpeed,
  setTrimSilenceAction,
  setVoiceBoostAction,
  showToast,
  sleepTimerModeSignal,
  sleepTimerRemainingSecSignal,
  toggleFavoriteAction,
  togglePlayPause,
  toggleShuffleAction,
  triggerDownloadFile,
  updateBookmarkNoteAction,
} from '../state/store';
import {
  EQ_BAND_LABELS,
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
import { CoverArt, getSleevePalette } from './CoverArt';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './ui/Popover';
import { Slider } from './ui/Slider';
import { Switch } from './ui/Switch';
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from './ui/Tabs';
import { WaveSurferBar } from './WaveSurferBar';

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
  const sleepMode = sleepTimerModeSignal.value;
  const sleepRemaining = sleepTimerRemainingSecSignal.value;
  const pendingEditId = pendingBookmarkEditIdSignal.value;

  const isPlaying = status === 'playing';

  const [notesQuery, setNotesQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [copiedJustNow, setCopiedJustNow] = useState(false);

  const noteInputRef = useRef<HTMLInputElement>(null);
  const lrcInputRef = useRef<HTMLInputElement>(null);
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
    ? [track.codec, formatBitrateKbps(track.bitrate)].filter(Boolean).join(' · ')
    : '';
  const sleevePalette = track ? getSleevePalette(track.title) : null;
  const sleeveTint = sleevePalette ? sleevePalette.shapeA : '#C94A2A';
  const backingTint = sleevePalette ? sleevePalette.shapeB : '#D99B38';

  const eqPresets: Array<{ id: Exclude<EqPresetId, 'custom'>; label: string }> = [
    { id: 'normal', label: dict.audioFx.presetNormal },
    { id: 'podcast', label: dict.audioFx.presetPodcast },
    { id: 'bass', label: dict.audioFx.presetBass },
    { id: 'vocal', label: dict.audioFx.presetVocal },
    { id: 'acoustic', label: dict.audioFx.presetAcoustic },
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
      class="fixed inset-0 z-40 md:static md:inset-auto md:w-[390px] lg:w-[420px] md:shrink-0 md:border-l md:border-[var(--tp-border)] bg-[var(--tp-surface)] flex flex-col overflow-hidden tp-sheet-enter"
      aria-label={dict.player.nowPlaying}
    >
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={(e) => void handleLrcFile(e)}
        class="hidden"
      />

      {/* Panel Header */}
      <div class="tp-safe-top shrink-0 border-b border-[var(--tp-border)] bg-[var(--tp-surface)]">
        <div class="h-13 px-3 md:px-4 flex items-center justify-between relative">
          {/* Mobile sheet grab handle */}
          <span
            class="md:hidden w-9 h-1 rounded-full bg-[var(--tp-border-strong)]/35 absolute top-1.5 left-1/2 -translate-x-1/2 pointer-events-none"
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

          <span class="tp-stamp">{dict.player.nowPlaying}</span>

          {/* Spacer on mobile to balance left close button */}
          <span class="w-10 md:hidden" aria-hidden="true" />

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

      {/* Scrollable Body */}
      <div class="flex-1 overflow-y-auto p-4 sm:p-5 tp-safe-bottom-sheet space-y-5">
        {track ? (
          <>
            {/* Layered Collage Polaroid Cover & Track Info */}
            <div
              class="relative -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-7 pb-5 border-b border-dashed border-[var(--tp-border)] flex flex-col sm:flex-row md:flex-col items-center text-center sm:text-left md:text-center gap-4"
              style={{
                background: `radial-gradient(circle at 50% 25%, ${sleeveTint}24, transparent 74%)`,
              }}
            >
              <div class="tp-tilt-xs relative pt-1">
                {/* Angled paper-cut backing card peeking behind the Polaroid */}
                <div
                  class="absolute inset-2 -rotate-3 rounded-md border border-[var(--tp-border)] pointer-events-none opacity-85"
                  style={{ backgroundColor: backingTint }}
                  aria-hidden="true"
                />
                <span class="tp-tape-strip absolute -top-1 left-1/2 -translate-x-1/2 w-16 h-4 -rotate-2 z-20" />
                <div class="relative z-10">
                  <CoverArt
                    title={track.title}
                    artworkDataUrl={track.artworkDataUrl}
                    size="lg"
                    variant="polaroid"
                    caption={track.artist || dict.library.unknownArtist}
                  />
                </div>
              </div>

              <div class="min-w-0 w-full">
                <div class="flex items-center justify-center sm:justify-start md:justify-center gap-2">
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
                {track.album && (
                  <p class="text-xs text-[var(--tp-ink-muted)] truncate mt-0.5">{track.album}</p>
                )}
                {techBadge && <span class="tp-stamp mt-2">{techBadge}</span>}
              </div>
            </div>

            {/* Real WaveSurfer.js Waveform & Timestamps */}
            <div>
              <WaveSurferBar
                track={track}
                durationSec={duration}
                bookmarks={bookmarks}
                loopA={loopA}
                loopB={loopB}
              />
              <div class="mt-1.5 flex items-center justify-between text-[11px] tp-tabular text-[var(--tp-ink-muted)]">
                <span>{formatDuration(elapsed)}</span>
                <span>{formatRemaining(elapsed, duration)}</span>
              </div>
            </div>

            {/* Mobile Transport Controls (hidden on desktop where PlayerBar is persistent) */}
            <div class="md:hidden flex items-center justify-between max-w-xs mx-auto w-full pt-1">
              <button
                type="button"
                onClick={() => void toggleShuffleAction()}
                class={`tp-icon-btn w-10 h-10 ${
                  prefs.shuffle ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
                }`}
                aria-label={dict.player.shuffle}
              >
                <Shuffle size={17} />
              </button>
              <button
                type="button"
                onClick={playPreviousTrack}
                class="tp-icon-btn w-11 h-11"
                aria-label={dict.player.prev}
              >
                <SkipBack size={20} />
              </button>
              <button
                type="button"
                onClick={() => seekRelative(-prefs.skipBackSec)}
                class="tp-icon-btn px-2.5 h-11 gap-0.5 text-[var(--tp-ink-muted)]"
              >
                <RotateCcw size={17} />
                <span class="tp-tabular text-[11px] font-semibold">{prefs.skipBackSec}</span>
              </button>
              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? dict.player.pause : dict.player.play}
                class="tp-btn-primary w-14 h-14 rounded-full"
              >
                {isPlaying ? (
                  <Pause size={22} fill="currentColor" />
                ) : (
                  <Play size={22} fill="currentColor" class="ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekRelative(prefs.skipForwardSec)}
                class="tp-icon-btn px-2.5 h-11 gap-0.5 text-[var(--tp-ink-muted)]"
              >
                <span class="tp-tabular text-[11px] font-semibold">{prefs.skipForwardSec}</span>
                <RotateCw size={17} />
              </button>
              <button
                type="button"
                onClick={playNextTrack}
                class="tp-icon-btn w-11 h-11"
                aria-label={dict.player.next}
              >
                <SkipForward size={20} />
              </button>
              <button
                type="button"
                onClick={() => void cycleRepeatModeAction()}
                class={`tp-icon-btn w-10 h-10 ${
                  prefs.repeatMode !== 'off'
                    ? 'text-[var(--tp-accent)]'
                    : 'text-[var(--tp-ink-muted)]'
                }`}
                aria-label="Repeat"
              >
                {prefs.repeatMode === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
              </button>
            </div>

            {/* Quick Tools Row: Speed, A-B Loop, Bookmark, Sleep Timer */}
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = rate >= 2 ? 1 : Math.round((rate + 0.25) * 100) / 100;
                  setSpeed(next);
                }}
                data-active={Math.abs(rate - 1) > 0.01 ? 'true' : 'false'}
                class="tp-btn px-2.5 py-1.5 text-xs tp-tabular"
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
                  class="tp-btn px-2.5 py-1.5 text-xs tp-tabular"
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
                    class="tp-btn px-2.5 py-1.5 text-xs tp-tabular"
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
                    className="z-50 w-44 rounded-xl border border-[var(--tp-border)] bg-[var(--tp-surface)] p-1.5 shadow-lg text-xs"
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
            </div>

            {/* Radix Tabs: Up Next | Lyrics | Notes | Audio & EQ */}
            <TabsRoot
              value={activeTab}
              onValueChange={(val) => {
                nowPlayingTabSignal.value = val as NowPlayingTab;
              }}
              className="pt-3 border-t border-dashed border-[var(--tp-border)]"
            >
              <TabsList className="grid grid-cols-4 gap-1 p-1 rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] mb-4">
                {(
                  [
                    { id: 'queue', label: dict.nowPlaying.tabQueue },
                    { id: 'lyrics', label: dict.nowPlaying.tabLyrics },
                    { id: 'notes', label: dict.nowPlaying.tabNotes },
                    { id: 'audio', label: dict.nowPlaying.tabAudio },
                  ] as const
                ).map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className={`py-1.5 px-1 rounded-md text-[11px] font-semibold border-0 cursor-pointer transition-colors ${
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
                  <div class="tp-cutout divide-y divide-dashed divide-[var(--tp-border)] overflow-hidden">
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
                            />
                            <div class="min-w-0 flex-1">
                              <p
                                class={`text-xs font-medium truncate ${
                                  isCurrent ? 'text-[var(--tp-accent)] font-semibold' : ''
                                }`}
                              >
                                {qTr.title}
                              </p>
                              <p class="text-[11px] text-[var(--tp-ink-muted)] tp-tabular">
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

              {/* Tab 2: Synced Lyrics / Transcript (.lrc) */}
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
                          <span class="tp-tabular text-[11px] text-[var(--tp-ink-muted)] shrink-0">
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
                        <div key={bm.id} class="tp-cutout p-3">
                          <div class="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => seekTo(bm.timestampSec)}
                              class="px-2 py-0.5 rounded bg-[var(--tp-accent-soft)] text-[var(--tp-accent)] text-[11px] font-semibold tp-tabular border-0 cursor-pointer"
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

              {/* Tab 4: Audio & EQ */}
              <TabsContent value="audio" className="space-y-5">
                {/* 5-Band EQ */}
                <div class="space-y-3">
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
                          <span class="tp-tabular text-[11px] text-[var(--tp-ink-muted)]">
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
                          <span class="tp-tabular text-[11px] text-right">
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
                        class="tp-btn py-1.5 text-xs tp-tabular"
                      >
                        {sec === 0 ? dict.audioFx.rewindOff : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Skip Intervals */}
                <div class="pt-3 border-t border-[var(--tp-border)] grid grid-cols-2 gap-3">
                  <div>
                    <p class="text-[11px] text-[var(--tp-ink-muted)] mb-1.5">
                      {dict.audioFx.skipBack}
                    </p>
                    <div class="grid grid-cols-3 gap-1">
                      {[10, 15, 30].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          data-active={prefs.skipBackSec === sec ? 'true' : 'false'}
                          onClick={() => void setSkipIntervalsAction(sec, prefs.skipForwardSec)}
                          class="tp-btn py-1 text-[11px] tp-tabular"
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
                    <div class="grid grid-cols-3 gap-1">
                      {[15, 30, 45].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          data-active={prefs.skipForwardSec === sec ? 'true' : 'false'}
                          onClick={() => void setSkipIntervalsAction(prefs.skipBackSec, sec)}
                          class="tp-btn py-1 text-[11px] tp-tabular"
                        >
                          +{sec}s
                        </button>
                      ))}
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
