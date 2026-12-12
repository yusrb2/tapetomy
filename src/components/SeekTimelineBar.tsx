import { useEffect, useRef, useState } from 'preact/hooks';
import { resolvePlayableBlob } from '../audio/runtimeMedia';
import type { AudioTrack, BookmarkItem, MediaChapter } from '../types/domain';
import { formatDuration } from '../utils/formatters';

// Optimization #5: low-res ~160px wide frame cache + 180ms throttle so hovering never stutters playback.
export function SeekTimelineBar({
  track,
  currentTimeSec,
  durationSec,
  bookmarks = [],
  chapters = [],
  onSeek,
  compact = false,
  darkSurface = false,
}: {
  track: AudioTrack | null;
  currentTimeSec: number;
  durationSec: number;
  bookmarks?: BookmarkItem[];
  chapters?: MediaChapter[];
  onSeek: (sec: number) => void;
  compact?: boolean;
  darkSurface?: boolean;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLVideoElement | null>(null);
  const probeUrlRef = useRef<string | null>(null);
  const cacheRef = useRef<Map<number, string>>(new Map());
  const lastSampleAtRef = useRef<number>(0);

  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const [hoverSec, setHoverSec] = useState<number>(0);
  const [thumbDataUrl, setThumbDataUrl] = useState<string | null>(null);

  const effectiveDuration = durationSec > 0 ? durationSec : track?.durationSec || 0;
  const pct =
    effectiveDuration > 0
      ? Math.max(0, Math.min(100, (currentTimeSec / effectiveDuration) * 100))
      : 0;

  // Prepare lightweight offscreen thumbnail probe only for local video tracks
  useEffect(() => {
    cacheRef.current.clear();
    setThumbDataUrl(null);

    if (!track || track.mediaKind !== 'video' || track.sourceType === 'stream') {
      return;
    }

    let cancelled = false;
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    probeRef.current = vid;

    void resolvePlayableBlob(track).then((blob) => {
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      probeUrlRef.current = url;
      vid.src = url;
    });

    return () => {
      cancelled = true;
      probeRef.current = null;
      try {
        vid.removeAttribute('src');
        vid.load();
      } catch {
        // Ignore
      }
      if (probeUrlRef.current) {
        URL.revokeObjectURL(probeUrlRef.current);
        probeUrlRef.current = null;
      }
    };
  }, [track?.id]);

  const requestThumbnailAt = (targetSec: number) => {
    if (!track || track.mediaKind !== 'video' || effectiveDuration <= 0) return;
    const bucket = Math.max(0, Math.round(targetSec / 4) * 4);
    const cached = cacheRef.current.get(bucket);
    if (cached) {
      setThumbDataUrl(cached);
      return;
    }

    const now = performance.now();
    if (now - lastSampleAtRef.current < 180) return;
    lastSampleAtRef.current = now;

    const vid = probeRef.current;
    if (!vid || vid.readyState < 1 || vid.seeking || vid.videoWidth <= 0) return;

    const onSeeked = () => {
      try {
        const w = 160;
        const h = Math.max(54, Math.round((vid.videoHeight / Math.max(1, vid.videoWidth)) * w));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(vid, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          if (cacheRef.current.size > 40) {
            const firstKey = cacheRef.current.keys().next().value;
            if (firstKey !== undefined) cacheRef.current.delete(firstKey);
          }
          cacheRef.current.set(bucket, dataUrl);
          setThumbDataUrl(dataUrl);
        }
      } catch {
        // Ignore frame capture errors
      }
    };

    vid.addEventListener('seeked', onSeeked, { once: true });
    try {
      vid.currentTime = bucket;
    } catch {
      // Ignore seek error
    }
  };

  const resolveTimeFromPointer = (clientX: number) => {
    const el = barRef.current;
    if (!el || effectiveDuration <= 0) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return {
      pct: ratio * 100,
      sec: ratio * effectiveDuration,
    };
  };

  const activeChapterTitle =
    hoverPct !== null && chapters.length > 0
      ? [...chapters].reverse().find((c) => hoverSec >= c.startSec)?.title ?? null
      : null;

  return (
    <div
      ref={barRef}
      role="slider"
      tabIndex={0}
      aria-label="Seek timeline"
      aria-valuemin={0}
      aria-valuemax={Math.round(effectiveDuration)}
      aria-valuenow={Math.round(currentTimeSec)}
      onPointerMove={(e) => {
        const res = resolveTimeFromPointer(e.clientX);
        if (!res) return;
        setHoverPct(res.pct);
        setHoverSec(res.sec);
        requestThumbnailAt(res.sec);
      }}
      onPointerLeave={() => {
        setHoverPct(null);
      }}
      onClick={(e) => {
        const res = resolveTimeFromPointer(e.clientX);
        if (res) onSeek(res.sec);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') onSeek(currentTimeSec + 5);
        else if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTimeSec - 5));
      }}
      class={`relative w-full select-none cursor-pointer flex items-center ${
        compact ? 'h-5' : 'h-6'
      }`}
    >
      {/* Hover Thumbnail + Timestamp Tooltip */}
      {hoverPct !== null && effectiveDuration > 0 && (
        <div
          class="absolute bottom-full mb-2 -translate-x-1/2 z-30 pointer-events-none rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] p-1.5 shadow-lg flex flex-col items-center gap-1"
          style={{ left: `${Math.max(12, Math.min(88, hoverPct))}%` }}
        >
          {thumbDataUrl && track?.mediaKind === 'video' && (
            <img
              src={thumbDataUrl}
              alt=""
              class="w-36 h-auto rounded border border-[var(--tp-border)] block"
            />
          )}
          <span class="tp-mono text-[10px] font-semibold text-[var(--tp-ink)] whitespace-nowrap px-1">
            {formatDuration(hoverSec)}
            {activeChapterTitle ? ` · ${activeChapterTitle}` : ''}
          </span>
        </div>
      )}

      {/* Track Rail */}
      <div
        class={`relative w-full rounded-full overflow-hidden ${
          compact ? 'h-1.5' : 'h-2'
        } ${darkSurface ? 'bg-white/25' : 'bg-[var(--tp-border)]'}`}
      >
        <div
          class="h-full bg-[var(--tp-accent)] transition-[width] duration-75"
          style={{ width: `${pct}%` }}
        />

        {/* Chapter markers */}
        {effectiveDuration > 0 &&
          chapters.map((ch, i) => {
            const left = Math.max(0, Math.min(100, (ch.startSec / effectiveDuration) * 100));
            return (
              <span
                key={`ch-${i}`}
                class="absolute top-0 bottom-0 w-0.5 bg-white/75 pointer-events-none"
                style={{ left: `${left}%` }}
              />
            );
          })}

        {/* Bookmark ticks */}
        {effectiveDuration > 0 &&
          bookmarks.map((bm) => {
            const left = Math.max(0, Math.min(100, (bm.timestampSec / effectiveDuration) * 100));
            return (
              <span
                key={`bm-${bm.id}`}
                class="absolute top-0 bottom-0 w-1 bg-[var(--tp-teal)] pointer-events-none"
                style={{ left: `${left}%` }}
              />
            );
          })}
      </div>

      {/* Scrub Thumb */}
      <span
        class="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--tp-accent)] border-2 border-[var(--tp-surface)] shadow-sm pointer-events-none"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}
