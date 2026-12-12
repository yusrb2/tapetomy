import {
  Camera,
  Cast,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findActiveSubtitles, parseSubtitles } from '../audio/subtitleParser';
import { t } from '../i18n';
import {
  activeBookmarksSignal,
  activeTrackSignal,
  captureSnapshotAction,
  currentTimeSecSignal,
  durationSecSignal,
  getPlayerEngine,
  playbackStatusSignal,
  preferencesSignal,
  promptCastAction,
  seekRelative,
  seekTo,
  setSubtitleStyleAction,
  setVideoAdjustmentsAction,
  stopPlayback,
  toggleMuteAction,
  togglePictureInPictureAction,
  togglePlayPause,
} from '../state/store';
import type { AspectRatioMode } from '../types/domain';
import { formatDuration } from '../utils/formatters';
import { SeekTimelineBar } from './SeekTimelineBar';

const ASPECT_CYCLE: AspectRatioMode[] = ['fit', '16:9', '4:3', '21:9', 'fill', 'zoom'];

export function VideoStage() {
  const dict = t.value;
  const track = activeTrackSignal.value;
  const status = playbackStatusSignal.value;
  const elapsed = currentTimeSecSignal.value;
  const duration = durationSecSignal.value || track?.durationSec || 0;
  const bookmarks = activeBookmarksSignal.value;
  const prefs = preferencesSignal.value;
  const adj = prefs.videoAdjustments;
  const subStyle = prefs.subtitleStyle;
  const isPlaying = status === 'playing';

  const containerRef = useRef<HTMLDivElement>(null);
  const videoSlotRef = useRef<HTMLDivElement>(null);
  const deinterlaceCanvasRef = useRef<HTMLCanvasElement>(null);
  const osdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [osdVisible, setOsdVisible] = useState(true);

  const parsedSubCues = useMemo(() => {
    if (!track?.subtitleContent) return [];
    return parseSubtitles(track.subtitleContent);
  }, [track?.subtitleContent]);

  const activeSubCues = useMemo(() => {
    if (!subStyle.enabled || parsedSubCues.length === 0) return [];
    return findActiveSubtitles(parsedSubCues, elapsed, subStyle.delayMs);
  }, [subStyle.enabled, subStyle.delayMs, parsedSubCues, elapsed]);

  // Mount the single PlayerEngine <video> element into VideoStage when active media is video
  useEffect(() => {
    const slot = videoSlotRef.current;
    if (!slot || !track || track.mediaKind !== 'video') return;
    const videoEl = getPlayerEngine().getMediaElement();
    videoEl.className = 'w-full h-full block';
    slot.innerHTML = '';
    slot.appendChild(videoEl);

    return () => {
      if (videoEl.parentNode === slot) {
        slot.removeChild(videoEl);
      }
    };
  }, [track?.id, track?.mediaKind]);

  // Listen for Fullscreen API state changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
      setOsdVisible(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-hide OSD after 3s of idle while playing
  const bumpOsd = () => {
    setOsdVisible(true);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    if (isPlaying) {
      osdTimerRef.current = setTimeout(() => {
        setOsdVisible(false);
      }, 3000);
    }
  };

  useEffect(() => {
    bumpOsd();
    return () => {
      if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    };
  }, [isPlaying]);

  // Optional Deinterlace bob-smoothing canvas loop (disabled by default to keep 100% GPU fast-path)
  useEffect(() => {
    const canvas = deinterlaceCanvasRef.current;
    const videoEl = getPlayerEngine().getMediaElement();
    if (!canvas || !adj.deinterlace || !track || track.mediaKind !== 'video') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let active = true;

    const drawFrame = () => {
      if (!active) return;
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && !videoEl.paused) {
        if (canvas.width !== videoEl.videoWidth || canvas.height !== videoEl.videoHeight) {
          canvas.width = videoEl.videoWidth;
          canvas.height = videoEl.videoHeight;
        }
        ctx.globalAlpha = 1;
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        // Subtle 1px vertical bob blend to soften combing on interlaced sources
        ctx.globalAlpha = 0.35;
        ctx.drawImage(videoEl, 0, 1, canvas.width, canvas.height - 1);
      }
      if (!videoEl.paused && document.visibilityState === 'visible') {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [adj.deinterlace, isPlaying, track?.id]);

  // Listen for custom hotkey fullscreen dispatch
  useEffect(() => {
    const onToggleFs = () => {
      void toggleFullscreen();
    };
    window.addEventListener('tapetomy:toggle-fullscreen', onToggleFs);
    return () => window.removeEventListener('tapetomy:toggle-fullscreen', onToggleFs);
  }, []);

  if (!track || track.mediaKind !== 'video') return null;

  const toggleFullscreen = async () => {
    const host = containerRef.current;
    if (!host) return;
    try {
      if (document.fullscreenElement === host) {
        await document.exitFullscreen();
      } else if (typeof host.requestFullscreen === 'function') {
        await host.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on unsupported WebViews
    }
  };

  // Optimization #4: Pure GPU CSS filter + attach SVG gamma ONLY when gamma !== 1.0
  const hasCustomGamma = Math.abs(adj.gamma - 1) > 0.01;
  const gammaExponent = Math.max(0.25, Math.min(3, 1 / Math.max(0.3, adj.gamma)));
  const cssFilter = [
    hasCustomGamma ? 'url(#tp-video-gamma)' : '',
    `brightness(${adj.brightness})`,
    `contrast(${adj.contrast})`,
    `saturate(${adj.saturation})`,
    adj.hue !== 0 ? `hue-rotate(${adj.hue}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const transformParts = [
    adj.rotateDeg !== 0 ? `rotate(${adj.rotateDeg}deg)` : '',
    adj.flipH ? 'scaleX(-1)' : '',
    adj.flipV ? 'scaleY(-1)' : '',
    adj.aspectRatio === 'zoom' ? 'scale(1.25)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const aspectClass =
    adj.aspectRatio === '16:9'
      ? 'aspect-video'
      : adj.aspectRatio === '4:3'
        ? 'aspect-[4/3]'
        : adj.aspectRatio === '21:9'
          ? 'aspect-[21/9]'
          : 'aspect-video';

  const objectFitClass = adj.aspectRatio === 'fill' || adj.aspectRatio === 'zoom' ? '[&_video]:object-cover' : '[&_video]:object-contain';

  const cycleAspect = () => {
    const idx = ASPECT_CYCLE.indexOf(adj.aspectRatio);
    const next = ASPECT_CYCLE[(idx + 1) % ASPECT_CYCLE.length];
    void setVideoAdjustmentsAction({ aspectRatio: next });
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={bumpOsd}
      onClick={bumpOsd}
      onDblClick={() => void toggleFullscreen()}
      class={`relative w-full bg-[#0D0C0B] rounded-xl border border-[var(--tp-border)] overflow-hidden select-none ${
        isFullscreen ? 'h-screen w-screen rounded-none border-0 flex items-center justify-center' : aspectClass
      }`}
    >
      {/* Inline SVG Gamma Filter — attached ONLY when gamma differs from 1.0 */}
      {hasCustomGamma && (
        <svg class="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
          <defs>
            <filter id="tp-video-gamma">
              <feComponentTransfer>
                <feFuncR type="gamma" amplitude="1" exponent={gammaExponent} offset="0" />
                <feFuncG type="gamma" amplitude="1" exponent={gammaExponent} offset="0" />
                <feFuncB type="gamma" amplitude="1" exponent={gammaExponent} offset="0" />
              </feComponentTransfer>
            </filter>
          </defs>
        </svg>
      )}

      {/* GPU Video Layer */}
      <div
        ref={videoSlotRef}
        class={`w-full h-full ${objectFitClass} transition-transform duration-150`}
        style={{
          filter: cssFilter,
          transform: transformParts || undefined,
        }}
      />

      {/* Optional Software Deinterlace Canvas Overlay */}
      {adj.deinterlace && (
        <canvas
          ref={deinterlaceCanvasRef}
          class="absolute inset-0 w-full h-full object-contain pointer-events-none"
          style={{
            filter: cssFilter,
            transform: transformParts || undefined,
          }}
        />
      )}

      {/* External Subtitle Overlay (.srt / .ass / .vtt) */}
      {activeSubCues.length > 0 && (
        <div
          class="absolute left-4 right-4 flex flex-col items-center gap-1 pointer-events-none z-10 text-center"
          style={{ bottom: `${subStyle.bottomOffsetPct}%` }}
        >
          {activeSubCues.map((cue) => (
            <span
              key={cue.id}
              class="px-2.5 py-1 rounded-md leading-snug whitespace-pre-line max-w-[92%]"
              style={{
                fontSize: `${subStyle.fontSizePx}px`,
                color: subStyle.color,
                backgroundColor: `rgba(21, 20, 18, ${subStyle.bgOpacity})`,
              }}
            >
              {cue.text}
            </span>
          ))}
        </div>
      )}

      {/* Auto-Hiding On-Screen Display (OSD) */}
      <div
        class={`absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-[#F6F2EA] transition-opacity duration-200 z-20 ${
          osdVisible || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <SeekTimelineBar
          track={track}
          currentTimeSec={elapsed}
          durationSec={duration}
          bookmarks={bookmarks}
          chapters={track.chapters ?? []}
          onSeek={seekTo}
          compact
          darkSurface
        />

        <div class="mt-1.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? dict.player.pause : dict.player.play}
              class="w-8 h-8 rounded-full bg-[var(--tp-accent)] text-[#FCFBF8] border-0 flex items-center justify-center cursor-pointer"
            >
              {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" class="ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={stopPlayback}
              aria-label={dict.player.stop}
              title={dict.player.stop}
              class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 flex items-center justify-center cursor-pointer"
            >
              <Square size={11} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={() => seekRelative(-prefs.skipBackSec)}
              aria-label="Rewind"
              class="h-7 px-1.5 rounded bg-transparent hover:bg-white/15 text-[#F6F2EA] border-0 flex items-center gap-0.5 cursor-pointer tp-mono text-[10px]"
            >
              <RotateCcw size={12} />
              <span>{prefs.skipBackSec}</span>
            </button>

            <button
              type="button"
              onClick={() => seekRelative(prefs.skipForwardSec)}
              aria-label="Forward"
              class="h-7 px-1.5 rounded bg-transparent hover:bg-white/15 text-[#F6F2EA] border-0 flex items-center gap-0.5 cursor-pointer tp-mono text-[10px]"
            >
              <span>{prefs.skipForwardSec}</span>
              <RotateCw size={12} />
            </button>

            <span class="tp-mono text-[11px] ml-1 text-white/85">
              {formatDuration(elapsed)} / {formatDuration(duration)}
            </span>
          </div>

          <div class="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void toggleMuteAction()}
              aria-label={dict.player.mute}
              class="w-7 h-7 rounded bg-transparent hover:bg-white/15 text-[#F6F2EA] border-0 flex items-center justify-center cursor-pointer"
            >
              {prefs.volume <= 0.01 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>

            {track.subtitleContent && (
              <button
                type="button"
                onClick={() => void setSubtitleStyleAction({ enabled: !subStyle.enabled })}
                title={dict.videoFx.subtitlesTitle}
                class={`w-7 h-7 rounded border-0 flex items-center justify-center cursor-pointer ${
                  subStyle.enabled ? 'bg-[var(--tp-accent)] text-[#FCFBF8]' : 'bg-white/10 text-white/75'
                }`}
              >
                <Subtitles size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={cycleAspect}
              title={dict.videoFx.aspectRatio}
              class="px-1.5 h-7 rounded bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 tp-mono text-[10px] uppercase cursor-pointer"
            >
              {adj.aspectRatio}
            </button>

            <button
              type="button"
              onClick={() => void captureSnapshotAction()}
              title={dict.videoFx.snapshot}
              class="w-7 h-7 rounded bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 flex items-center justify-center cursor-pointer"
            >
              <Camera size={13} />
            </button>

            <button
              type="button"
              onClick={() => void togglePictureInPictureAction()}
              title={dict.videoFx.pip}
              class="w-7 h-7 rounded bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 flex items-center justify-center cursor-pointer"
            >
              <PictureInPicture2 size={13} />
            </button>

            <button
              type="button"
              onClick={() => void promptCastAction()}
              title={dict.stream.cast}
              class="hidden sm:flex w-7 h-7 rounded bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 items-center justify-center cursor-pointer"
            >
              <Cast size={13} />
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title={dict.videoFx.fullscreen}
              class="w-7 h-7 rounded bg-white/10 hover:bg-white/20 text-[#F6F2EA] border-0 flex items-center justify-center cursor-pointer"
            >
              {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
