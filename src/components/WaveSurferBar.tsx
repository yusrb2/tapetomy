import { useEffect, useRef } from 'preact/hooks';
import WaveSurfer from 'wavesurfer.js';
import { getPlayerEngine, preferencesSignal, resolveTheme, seekTo } from '../state/store';
import type { AudioTrack, BookmarkItem } from '../types/domain';
import { formatBookmarkStamp } from '../utils/formatters';

export function WaveSurferBar({
  track,
  durationSec,
  bookmarks,
  loopA,
  loopB,
}: {
  track: AudioTrack | null;
  durationSec: number;
  bookmarks: BookmarkItem[];
  loopA: number | null;
  loopB: number | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const resolvedTheme = resolveTheme(preferencesSignal.value.theme);

  const waveColor = resolvedTheme === 'dark' ? '#48423A' : '#C7BBA6';
  const progressColor = resolvedTheme === 'dark' ? '#E86A4A' : '#C94A2A';
  const cursorColor = resolvedTheme === 'dark' ? '#F3EDE2' : '#1B1917';

  // Initialize WaveSurfer bound directly to PlayerEngine's single HTMLAudioElement
  useEffect(() => {
    if (!hostRef.current) return;

    const ws = WaveSurfer.create({
      container: hostRef.current,
      media: getPlayerEngine().getAudioElement(),
      height: 56,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      normalize: true,
      dragToSeek: true,
      waveColor,
      progressColor,
      cursorColor,
      cursorWidth: 2,
      hideScrollbar: true,
    });

    ws.on('interaction', (newTime: number) => {
      if (Number.isFinite(newTime)) {
        seekTo(newTime);
      }
    });

    wsRef.current = ws;

    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, []);

  // Update theme colors when theme changes
  useEffect(() => {
    wsRef.current?.setOptions({
      waveColor,
      progressColor,
      cursorColor,
    });
  }, [waveColor, progressColor, cursorColor]);

  // Update peaks and duration when active track changes
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !track) return;
    const dur = durationSec > 0 ? durationSec : track.durationSec || 1;
    const peaks = track.peaks.length > 0 ? track.peaks : [0.2, 0.5, 0.3];
    ws.setOptions({
      peaks: [peaks],
      duration: dur,
    });
  }, [track?.id, durationSec]);

  const effectiveDuration = durationSec > 0 ? durationSec : track?.durationSec || 0;
  const loopStartRatio =
    loopA !== null && effectiveDuration > 0
      ? Math.max(0, Math.min(1, loopA / effectiveDuration))
      : null;
  const loopEndRatio =
    loopB !== null && effectiveDuration > 0
      ? Math.max(0, Math.min(1, loopB / effectiveDuration))
      : null;

  return (
    <div class="relative w-full pt-3">
      {/* Clickable Bookmark Pins */}
      {track && effectiveDuration > 0 && bookmarks.length > 0 && (
        <div class="absolute top-0 left-0 right-0 h-3 pointer-events-none">
          {bookmarks.map((bm) => {
            const pct = Math.max(0, Math.min(100, (bm.timestampSec / effectiveDuration) * 100));
            const stamp = formatBookmarkStamp(bm.timestampSec, effectiveDuration);
            const label = bm.note.trim() ? `${stamp} ${bm.note.trim()}` : stamp;
            return (
              <button
                key={bm.id}
                type="button"
                onClick={() => seekTo(bm.timestampSec)}
                title={label}
                aria-label={label}
                class="pointer-events-auto absolute top-0.5 -translate-x-1/2 w-2 h-2 rounded-full bg-[var(--tp-accent)] border border-[var(--tp-surface)] hover:scale-125 transition-transform cursor-pointer p-0"
                style={{ left: `${pct}%` }}
              />
            );
          })}
        </div>
      )}

      <div class="relative rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface)] px-2.5 py-2 shadow-xs overflow-hidden">
        {/* Subtle archival corner registration ticks */}
        <span class="absolute top-1 left-1 w-1.5 h-1.5 border-t border-l border-[var(--tp-border-strong)] opacity-45 pointer-events-none" />
        <span class="absolute top-1 right-1 w-1.5 h-1.5 border-t border-r border-[var(--tp-border-strong)] opacity-45 pointer-events-none" />
        <span class="absolute bottom-1 left-1 w-1.5 h-1.5 border-b border-l border-[var(--tp-border-strong)] opacity-45 pointer-events-none" />
        <span class="absolute bottom-1 right-1 w-1.5 h-1.5 border-b border-r border-[var(--tp-border-strong)] opacity-45 pointer-events-none" />
        {/* A-B Loop Highlight */}
        {loopStartRatio !== null && loopEndRatio !== null && loopEndRatio > loopStartRatio && (
          <div
            class="absolute top-0 bottom-0 pointer-events-none z-10 border-x border-[var(--tp-accent)]"
            style={{
              left: `${loopStartRatio * 100}%`,
              width: `${(loopEndRatio - loopStartRatio) * 100}%`,
              backgroundColor: 'var(--tp-accent-soft)',
            }}
          />
        )}

        <div ref={hostRef} class="w-full" />
      </div>
    </div>
  );
}
