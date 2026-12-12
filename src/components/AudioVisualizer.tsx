import { useEffect, useRef } from 'preact/hooks';
import {
  activeTrackSignal,
  getPlayerEngine,
  playbackStatusSignal,
  preferencesSignal,
  resolveTheme,
} from '../state/store';

// Optimization #6: uses low fftSize=128 (64 bins) and stops rAF immediately when paused, hidden, or playing video.
export function AudioVisualizer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const track = activeTrackSignal.value;
  const status = playbackStatusSignal.value;
  const theme = resolveTheme(preferencesSignal.value.theme);

  const isAudioPlaying =
    Boolean(track) && track?.mediaKind === 'audio' && status === 'playing';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accentColor = theme === 'dark' ? '#E86A4A' : '#D14D28';
    const secondaryColor = theme === 'dark' ? '#57A99F' : '#2E6F68';
    const idleColor = theme === 'dark' ? '#49433B' : '#C7BDB0';

    const drawIdle = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = idleColor;
      const bars = 32;
      const gap = 3;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      for (let i = 0; i < bars; i++) {
        const barH = 4;
        ctx.fillRect(i * (barW + gap), h - barH - 4, barW, barH);
      }
    };

    if (!isAudioPlaying) {
      drawIdle();
      return;
    }

    const engine = getPlayerEngine();
    const binCount = engine.getAnalyserBinCount();
    const freq = new Uint8Array(new ArrayBuffer(binCount));
    const wave = new Uint8Array(new ArrayBuffer(binCount * 2));
    let rafId = 0;
    let active = true;

    const renderFrame = () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const ok = engine.sampleVisualizerData(freq, wave);
      if (!ok) {
        drawIdle();
        rafId = 0;
        return;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 32 crisp Mid-Century Hi-Fi meter bars
      const bars = 32;
      const gap = 3;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      const step = Math.max(1, Math.floor(freq.length / bars));

      for (let i = 0; i < bars; i++) {
        const val = freq[Math.min(freq.length - 1, i * step)] / 255;
        const barH = Math.max(3, Math.round(val * (h - 14)));
        const x = i * (barW + gap);
        const y = h - barH - 2;
        ctx.fillStyle = val > 0.72 ? accentColor : secondaryColor;
        ctx.fillRect(x, y, barW, barH);
      }

      // Subtle top oscilloscope trace
      ctx.beginPath();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.25;
      const slice = w / wave.length;
      for (let i = 0; i < wave.length; i++) {
        const y = ((wave[i] - 128) / 128) * (h * 0.18) + h * 0.22;
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();

      rafId = requestAnimationFrame(renderFrame);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active && rafId === 0) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    rafId = requestAnimationFrame(renderFrame);

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [isAudioPlaying, theme]);

  if (!track || track.mediaKind === 'video') return null;

  return (
    <div class="rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/70 p-2">
      <canvas
        ref={canvasRef}
        width={320}
        height={64}
        class="w-full h-14 block rounded"
        aria-label="Audio spectrum visualizer"
      />
    </div>
  );
}
