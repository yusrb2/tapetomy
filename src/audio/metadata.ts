import { parseBlob, selectCover } from 'music-metadata';

export interface ParsedAudioMetadata {
  title: string | null;
  artist: string | null;
  album: string | null;
  durationSec: number;
  codec: string;
  bitrate: number;
  sampleRate: number;
  artworkDataUrl: string | null;
  lyricsLrc: string | null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function readAudioMetadata(blob: Blob): Promise<ParsedAudioMetadata> {
  const empty: ParsedAudioMetadata = {
    title: null,
    artist: null,
    album: null,
    durationSec: 0,
    codec: '',
    bitrate: 0,
    sampleRate: 0,
    artworkDataUrl: null,
    lyricsLrc: null,
  };

  try {
    const meta = await parseBlob(blob, { duration: true });
    const cover = selectCover(meta.common.picture);
    let artworkDataUrl: string | null = null;

    if (cover && cover.data && cover.data.length > 0 && cover.data.length <= 512 * 1024) {
      const mime = cover.format || 'image/jpeg';
      artworkDataUrl = `data:${mime};base64,${bytesToBase64(cover.data)}`;
    }

    let lyricsLrc: string | null = null;
    if (Array.isArray(meta.common.lyrics) && meta.common.lyrics.length > 0) {
      const first = meta.common.lyrics[0];
      if (first.syncText && first.syncText.length > 0) {
        const lrcLines = first.syncText
          .filter((item) => item.text?.trim())
          .map((item) => {
            const ms = Math.max(0, item.timestamp ?? 0);
            const totalSec = ms / 1000;
            const mins = Math.floor(totalSec / 60);
            const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
            return `[${String(mins).padStart(2, '0')}:${secs}] ${item.text.trim()}`;
          });
        lyricsLrc = lrcLines.length > 0 ? lrcLines.join('\n') : null;
      } else if (first.text?.trim()) {
        lyricsLrc = first.text.trim();
      }
    }

    return {
      title: meta.common.title?.trim() || null,
      artist: meta.common.artist?.trim() || meta.common.albumArtist?.trim() || null,
      album: meta.common.album?.trim() || null,
      durationSec:
        typeof meta.format.duration === 'number' && Number.isFinite(meta.format.duration)
          ? meta.format.duration
          : 0,
      codec: meta.format.codec?.trim() || meta.format.container?.trim() || '',
      bitrate:
        typeof meta.format.bitrate === 'number' && Number.isFinite(meta.format.bitrate)
          ? Math.round(meta.format.bitrate)
          : 0,
      sampleRate:
        typeof meta.format.sampleRate === 'number' && Number.isFinite(meta.format.sampleRate)
          ? Math.round(meta.format.sampleRate)
          : 0,
      artworkDataUrl,
      lyricsLrc,
    };
  } catch {
    return empty;
  }
}

export function generateFallbackPeaks(seed: string, barCount = 120): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    hash ^= (i + 1) * 2654435761;
    hash = Math.imul(hash, 16777619);
    const n = ((hash >>> 0) % 1000) / 1000;
    const phrase = 0.45 + 0.35 * Math.sin(i * 0.18 + (hash & 7));
    const val = Math.max(0.1, Math.min(0.96, phrase * 0.65 + n * 0.35));
    peaks.push(Math.round(val * 1000) / 1000);
  }
  return peaks;
}

export async function extractWaveformPeaks(
  blob: Blob,
  seed: string,
  barCount = 120,
): Promise<{ peaks: number[]; decodedDurationSec: number }> {
  const fallback = generateFallbackPeaks(seed, barCount);

  if (typeof window === 'undefined' || blob.size > 45 * 1024 * 1024) {
    return { peaks: fallback, decodedDurationSec: 0 };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx || typeof blob.arrayBuffer !== 'function') {
    return { peaks: fallback, decodedDurationSec: 0 };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const rawBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(rawBuffer.slice(0));
    const channel = audioBuffer.getChannelData(0);
    const totalSamples = channel.length;
    if (totalSamples < barCount) {
      return { peaks: fallback, decodedDurationSec: audioBuffer.duration || 0 };
    }

    const blockSize = Math.floor(totalSamples / barCount);
    const step = Math.max(1, Math.floor(blockSize / 64));
    const rawPeaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = i === barCount - 1 ? totalSamples : start + blockSize;
      let peak = 0;
      for (let j = start; j < end; j += step) {
        const abs = Math.abs(channel[j]);
        if (abs > peak) peak = abs;
      }
      rawPeaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    const normalized = rawPeaks.map((p) => {
      const scaled = (p / maxPeak) * 0.9 + 0.08;
      return Math.round(Math.max(0.08, Math.min(0.98, scaled)) * 1000) / 1000;
    });

    return {
      peaks: normalized,
      decodedDurationSec: Number.isFinite(audioBuffer.duration) ? audioBuffer.duration : 0,
    };
  } catch {
    return { peaks: fallback, decodedDurationSec: 0 };
  } finally {
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }
}

export function extractAudioDuration(blob: Blob, timeoutMs = 4500): Promise<number> {
  return new Promise((resolve) => {
    if (
      typeof Audio === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      resolve(0);
      return;
    }

    const probe = new Audio();
    probe.preload = 'metadata';
    const tempUrl = URL.createObjectURL(blob);
    let settled = false;

    const cleanup = (value: number) => {
      if (settled) return;
      settled = true;
      probe.removeEventListener('loadedmetadata', onMeta);
      probe.removeEventListener('error', onErr);
      clearTimeout(timeoutId);
      try {
        probe.removeAttribute('src');
        probe.load();
      } catch {
        // Ignore cleanup errors in headless environments
      }
      URL.revokeObjectURL(tempUrl);
      resolve(Number.isFinite(value) && value > 0 ? value : 0);
    };

    const onMeta = () => cleanup(probe.duration);
    const onErr = () => cleanup(0);

    const timeoutId = setTimeout(() => cleanup(0), timeoutMs);
    probe.addEventListener('loadedmetadata', onMeta);
    probe.addEventListener('error', onErr);
    probe.src = tempUrl;
  });
}
