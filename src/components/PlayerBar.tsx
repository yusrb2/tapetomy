import {
  Bookmark,
  Cast,
  Heart,
  Info,
  PanelRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-preact';
import { useEffect } from 'preact/hooks';
import { interpolate, t } from '../i18n';
import {
  activeBookmarksSignal,
  activeTrackSignal,
  captureSnapshotAction,
  codecInspectorOpenSignal,
  currentTimeSecSignal,
  cycleAbLoop,
  cycleRepeatModeAction,
  durationSecSignal,
  extendSleepTimerMinutes,
  nowPlayingOpenSignal,
  pinBookmarkNow,
  playNextTrack,
  playPreviousTrack,
  playbackRateSignal,
  playbackStatusSignal,
  preferencesSignal,
  promptCastAction,
  removeConfirmTrackIdSignal,
  seekRelative,
  seekTo,
  setSleepTimer,
  setSpeed,
  setVolumeAction,
  settingsOpenSignal,
  sleepTimerModeSignal,
  sleepTimerRemainingSecSignal,
  stopPlayback,
  streamDialogOpenSignal,
  tagEditorTrackIdSignal,
  toggleFavoriteAction,
  toggleMuteAction,
  togglePictureInPictureAction,
  togglePlayPause,
  toggleShuffleAction,
} from '../state/store';
import type { SleepTimerMode } from '../types/domain';
import { formatDuration, formatSpeed } from '../utils/formatters';
import { CoverArt } from './CoverArt';
import { SeekTimelineBar } from './SeekTimelineBar';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from './ui/Popover';
import { Slider } from './ui/Slider';

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.25, 1.5, 2, 3, 4] as const;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function PlayerBar() {
  const dict = t.value;
  const track = activeTrackSignal.value;
  const status = playbackStatusSignal.value;
  const elapsed = currentTimeSecSignal.value;
  const duration = durationSecSignal.value || track?.durationSec || 0;
  const bookmarks = activeBookmarksSignal.value;
  const rate = playbackRateSignal.value;
  const prefs = preferencesSignal.value;
  const sleepMode = sleepTimerModeSignal.value;
  const sleepRemaining = sleepTimerRemainingSecSignal.value;
  const isNowPlayingOpen = nowPlayingOpenSignal.value;
  const isPlaying = status === 'playing';

  // Global customizable keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (
        settingsOpenSignal.value ||
        removeConfirmTrackIdSignal.value !== null ||
        tagEditorTrackIdSignal.value !== null ||
        streamDialogOpenSignal.value ||
        codecInspectorOpenSignal.value
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!activeTrackSignal.value) return;

      const hk = preferencesSignal.value.hotkeys;
      const code = event.code;

      if (code === hk.playPause) {
        event.preventDefault();
        void togglePlayPause();
      } else if (code === hk.stop) {
        event.preventDefault();
        stopPlayback();
      } else if (code === hk.skipBack) {
        event.preventDefault();
        seekRelative(-preferencesSignal.value.skipBackSec);
      } else if (code === hk.skipForward) {
        event.preventDefault();
        seekRelative(preferencesSignal.value.skipForwardSec);
      } else if (code === hk.speedDown) {
        event.preventDefault();
        setSpeed(playbackRateSignal.value - 0.25);
      } else if (code === hk.speedUp) {
        event.preventDefault();
        setSpeed(playbackRateSignal.value + 0.25);
      } else if (code === hk.mute) {
        event.preventDefault();
        void toggleMuteAction();
      } else if (code === hk.fullscreen) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('tapetomy:toggle-fullscreen'));
      } else if (code === hk.pip) {
        event.preventDefault();
        void togglePictureInPictureAction();
      } else if (code === hk.snapshot) {
        event.preventDefault();
        void captureSnapshotAction();
      } else if (code === hk.bookmark) {
        event.preventDefault();
        void pinBookmarkNow();
      } else if (code === hk.repeat) {
        event.preventDefault();
        void cycleRepeatModeAction();
      } else if (code === hk.shuffle) {
        event.preventDefault();
        void toggleShuffleAction();
      } else if (code === 'KeyL') {
        event.preventDefault();
        cycleAbLoop();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const sleepOptions: Array<{ mode: SleepTimerMode; label: string }> = [
    { mode: 'off', label: dict.player.sleepOff },
    { mode: '10', label: interpolate(dict.player.sleepMinutes, { min: 10 }) },
    { mode: '15', label: interpolate(dict.player.sleepMinutes, { min: 15 }) },
    { mode: '30', label: interpolate(dict.player.sleepMinutes, { min: 30 }) },
    { mode: '45', label: interpolate(dict.player.sleepMinutes, { min: 45 }) },
    { mode: '60', label: interpolate(dict.player.sleepMinutes, { min: 60 }) },
    { mode: 'end-of-track', label: dict.player.sleepEndOfTrack },
  ];

  const repeatLabel =
    prefs.repeatMode === 'one'
      ? dict.player.repeatOne
      : prefs.repeatMode === 'all'
        ? dict.player.repeatAll
        : dict.player.repeatOff;

  return (
    <footer class="hidden md:grid md:grid-cols-12 items-center gap-3 h-20 px-4 lg:px-5 border-t border-[var(--tp-border)] bg-[var(--tp-surface)] shrink-0 z-20">
      {/* Left: Media Info */}
      <div class="col-span-3 flex items-center gap-2.5 min-w-0">
        {track ? (
          <>
            <button
              type="button"
              onClick={() => {
                nowPlayingOpenSignal.value = !nowPlayingOpenSignal.value;
              }}
              class="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer text-inherit"
            >
              <CoverArt
                title={track.title}
                artworkDataUrl={track.artworkDataUrl}
                size="sm"
                mediaKind={track.mediaKind}
              />
              <div class="min-w-0 flex-1">
                <p class="tp-display text-xs font-bold truncate">{track.title}</p>
                <p class="text-[11px] text-[var(--tp-ink-muted)] truncate">
                  {track.artist || dict.library.unknownArtist}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => void toggleFavoriteAction(track.id)}
              aria-label={dict.library.favorite}
              class={`tp-icon-btn w-8 h-8 shrink-0 ${
                track.favorite ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
              }`}
            >
              <Heart
                size={15}
                strokeWidth={2}
                fill={track.favorite ? 'currentColor' : 'none'}
              />
            </button>
          </>
        ) : (
          <p class="text-xs text-[var(--tp-ink-muted)]">{dict.player.noTrack}</p>
        )}
      </div>

      {/* Center: Transport + Hover-Preview Timeline */}
      <div class="col-span-5 lg:col-span-6 flex flex-col items-center gap-1 max-w-xl w-full mx-auto">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!track}
            onClick={() => void toggleShuffleAction()}
            aria-label={dict.player.shuffle}
            title={dict.player.shuffle}
            class={`tp-icon-btn w-7 h-7 ${
              prefs.shuffle ? 'text-[var(--tp-accent)]' : 'text-[var(--tp-ink-muted)]'
            }`}
          >
            <Shuffle size={14} strokeWidth={2} />
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={playPreviousTrack}
            aria-label={dict.player.prev}
            class="tp-icon-btn w-8 h-8"
          >
            <SkipBack size={15} strokeWidth={2} />
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={() => seekRelative(-prefs.skipBackSec)}
            aria-label={interpolate(dict.player.skipBack, { sec: prefs.skipBackSec })}
            class="tp-icon-btn px-1.5 h-8 gap-0.5 text-[var(--tp-ink-muted)]"
          >
            <RotateCcw size={13} strokeWidth={2} />
            <span class="tp-mono text-[10px] font-semibold">{prefs.skipBackSec}</span>
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? dict.player.pause : dict.player.play}
            class="tp-btn-primary w-9 h-9 rounded-full"
          >
            {isPlaying ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" class="ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={stopPlayback}
            aria-label={dict.player.stop}
            title={dict.player.stop}
            class="tp-icon-btn w-8 h-8 text-[var(--tp-ink-muted)]"
          >
            <Square size={12} fill="currentColor" />
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={() => seekRelative(prefs.skipForwardSec)}
            aria-label={interpolate(dict.player.skipForward, { sec: prefs.skipForwardSec })}
            class="tp-icon-btn px-1.5 h-8 gap-0.5 text-[var(--tp-ink-muted)]"
          >
            <span class="tp-mono text-[10px] font-semibold">{prefs.skipForwardSec}</span>
            <RotateCw size={13} strokeWidth={2} />
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={playNextTrack}
            aria-label={dict.player.next}
            class="tp-icon-btn w-8 h-8"
          >
            <SkipForward size={15} strokeWidth={2} />
          </button>

          <button
            type="button"
            disabled={!track}
            onClick={() => void cycleRepeatModeAction()}
            aria-label={repeatLabel}
            title={repeatLabel}
            class={`tp-icon-btn w-7 h-7 ${
              prefs.repeatMode !== 'off'
                ? 'text-[var(--tp-accent)]'
                : 'text-[var(--tp-ink-muted)]'
            }`}
          >
            {prefs.repeatMode === 'one' ? (
              <Repeat1 size={14} strokeWidth={2} />
            ) : (
              <Repeat size={14} strokeWidth={2} />
            )}
          </button>
        </div>

        <div class="w-full flex items-center gap-2.5">
          <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)] w-12 text-right">
            {formatDuration(elapsed)}
          </span>
          <SeekTimelineBar
            track={track}
            currentTimeSec={elapsed}
            durationSec={duration}
            bookmarks={bookmarks}
            chapters={track?.chapters ?? []}
            onSeek={seekTo}
            compact
          />
          <span class="tp-mono text-[11px] text-[var(--tp-ink-muted)] w-12">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Right: Speed (0.25x-4x), Bookmark, Sleep, Cast, Inspector, Volume (0-200%), Now Playing */}
      <div class="col-span-4 lg:col-span-3 flex items-center justify-end gap-1">
        {/* Speed Popover */}
        <PopoverRoot>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={!track}
              data-active={Math.abs(rate - 1) > 0.01 ? 'true' : 'false'}
              class="tp-btn px-2 py-1 text-[11px] tp-mono"
              title={dict.player.speed}
            >
              {formatSpeed(rate)}
            </button>
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent
              side="top"
              align="end"
              sideOffset={8}
              className="z-50 w-52 tp-card p-2.5 shadow-lg space-y-2"
            >
              <div class="flex items-center justify-between text-xs px-1">
                <span class="font-medium">{dict.player.speed}</span>
                <span class="tp-mono font-semibold text-[var(--tp-accent)]">
                  {formatSpeed(rate)}
                </span>
              </div>
              <Slider
                value={rate}
                min={0.25}
                max={4}
                step={0.05}
                ariaLabel={dict.player.speed}
                onValueChange={setSpeed}
              />
              <div class="grid grid-cols-4 gap-1">
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    data-active={Math.abs(rate - opt) < 0.01 ? 'true' : 'false'}
                    onClick={() => setSpeed(opt)}
                    class="tp-btn py-1 text-[10px] tp-mono"
                  >
                    {opt}x
                  </button>
                ))}
              </div>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>

        <button
          type="button"
          disabled={!track}
          onClick={() => void pinBookmarkNow()}
          aria-label={dict.player.bookmark}
          title={dict.player.bookmark}
          class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)] hover:text-[var(--tp-accent)]"
        >
          <Bookmark size={14} strokeWidth={2} />
        </button>

        {/* Sleep Timer Popover */}
        <PopoverRoot>
          <PopoverTrigger asChild>
            <button
              type="button"
              class={`tp-icon-btn px-1 h-7 gap-1 text-[10px] tp-mono ${
                sleepMode !== 'off'
                  ? 'text-[var(--tp-accent)] font-semibold'
                  : 'text-[var(--tp-ink-muted)]'
              }`}
              title={dict.player.sleepTimer}
            >
              <Timer size={14} strokeWidth={2} />
              {sleepMode !== 'off' && sleepMode !== 'end-of-track' && (
                <span>{formatDuration(sleepRemaining)}</span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent
              side="top"
              align="end"
              sideOffset={8}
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
          disabled={!track}
          onClick={() => void promptCastAction()}
          aria-label={dict.stream.cast}
          title={dict.stream.cast}
          class="hidden xl:inline-flex tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
        >
          <Cast size={14} strokeWidth={2} />
        </button>

        <button
          type="button"
          disabled={!track}
          onClick={() => {
            codecInspectorOpenSignal.value = true;
          }}
          aria-label={dict.inspector.title}
          title={dict.inspector.title}
          class="hidden lg:inline-flex tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)]"
        >
          <Info size={14} strokeWidth={2} />
        </button>

        {/* Volume 0% - 200% Boost */}
        <div class="hidden lg:flex items-center gap-1.5 w-28">
          <button
            type="button"
            onClick={() => void toggleMuteAction()}
            aria-label={dict.player.mute}
            title={`${Math.round(prefs.volume * 100)}%`}
            class="tp-icon-btn w-7 h-7 text-[var(--tp-ink-muted)] shrink-0"
          >
            {prefs.volume <= 0.01 ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <Slider
            value={prefs.volume}
            min={0}
            max={2}
            step={0.05}
            ariaLabel={dict.player.volume}
            onValueChange={(v) => void setVolumeAction(v)}
          />
          <span
            class={`tp-mono text-[10px] w-8 text-right shrink-0 ${
              prefs.volume > 1.02 ? 'text-[var(--tp-accent)] font-semibold' : 'text-[var(--tp-ink-muted)]'
            }`}
          >
            {Math.round(prefs.volume * 100)}%
          </span>
        </div>

        {/* Toggle Now Playing Drawer */}
        <button
          type="button"
          onClick={() => {
            nowPlayingOpenSignal.value = !isNowPlayingOpen;
          }}
          aria-label={dict.player.nowPlaying}
          title={dict.player.nowPlaying}
          class={`tp-icon-btn w-8 h-8 ${
            isNowPlayingOpen ? 'text-[var(--tp-accent)] bg-[var(--tp-accent-soft)]' : 'text-[var(--tp-ink-muted)]'
          }`}
        >
          <PanelRight size={16} strokeWidth={2} />
        </button>
      </div>
    </footer>
  );
}
