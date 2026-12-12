import type { MediaChapter } from '../types/domain';
import {
  parseMediaMetadataInContext,
  type WorkerParseRequest,
  type WorkerParseResponse,
  type WorkerParsedMetadata,
} from './metadata.worker';

export type ParsedAudioMetadata = WorkerParsedMetadata;

let workerInstance: Worker | null = null;
let workerUnavailable = false;
let workerJobSeq = 0;
const pendingJobs = new Map<
  number,
  { resolve: (res: WorkerParsedMetadata) => void; timer: ReturnType<typeof setTimeout> }
>();

function getMetadataWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./metadata.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (event: MessageEvent<WorkerParseResponse>) => {
        const job = pendingJobs.get(event.data.id);
        if (job) {
          clearTimeout(job.timer);
          pendingJobs.delete(event.data.id);
          job.resolve(event.data.result);
        }
      };
      workerInstance.onerror = () => {
        workerUnavailable = true;
        for (const [id, job] of pendingJobs.entries()) {
          clearTimeout(job.timer);
          pendingJobs.delete(id);
          job.resolve({
            title: null,
            artist: null,
            album: null,
            genre: '',
            year: null,
            durationSec: 0,
            codec: '',
            bitrate: 0,
            sampleRate: 0,
            artworkDataUrl: null,
            lyricsLrc: null,
            chapters: [],
          });
        }
      };
    } catch {
      workerUnavailable = true;
      return null;
    }
  }
  return workerInstance;
}

export async function readAudioMetadata(blob: Blob): Promise<ParsedAudioMetadata> {
  const worker = getMetadataWorker();
  if (!worker) {
    return parseMediaMetadataInContext(blob);
  }

  return new Promise((resolve) => {
    const id = ++workerJobSeq;
    const timer = setTimeout(() => {
      pendingJobs.delete(id);
      void parseMediaMetadataInContext(blob).then(resolve);
    }, 8000);

    pendingJobs.set(id, { resolve, timer });
    const req: WorkerParseRequest = { id, blob };
    worker.postMessage(req);
  });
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
  skipDecode = false,
): Promise<{ peaks: number[]; decodedDurationSec: number }> {
  const fallback = generateFallbackPeaks(seed, barCount);

  if (skipDecode || typeof window === 'undefined' || blob.size > 32 * 1024 * 1024) {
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

export interface VideoProbeResult {
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
  posterDataUrl: string | null;
  chapters: MediaChapter[];
}

export function extractVideoProbe(blob: Blob, timeoutMs = 4500): Promise<VideoProbeResult> {
  return new Promise((resolve) => {
    const empty: VideoProbeResult = {
      durationSec: 0,
      videoWidth: 0,
      videoHeight: 0,
      posterDataUrl: null,
      chapters: [],
    };
    if (
      typeof document === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      resolve(empty);
      return;
    }

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.playsInline = true;
    const tempUrl = URL.createObjectURL(blob);
    let settled = false;

    const cleanup = (res: VideoProbeResult) => {
      if (settled) return;
      settled = true;
      probe.removeEventListener('loadedmetadata', onMeta);
      probe.removeEventListener('seeked', onSeeked);
      probe.removeEventListener('error', onErr);
      clearTimeout(timeoutId);
      try {
        probe.removeAttribute('src');
        probe.load();
      } catch {
        // Ignore cleanup errors
      }
      URL.revokeObjectURL(tempUrl);
      resolve(res);
    };

    const capturePoster = (): string | null => {
      try {
        if (probe.videoWidth <= 0 || probe.videoHeight <= 0) return null;
        const maxDim = 400;
        const scale = Math.min(1, maxDim / Math.max(probe.videoWidth, probe.videoHeight));
        const w = Math.max(1, Math.round(probe.videoWidth * scale));
        const h = Math.max(1, Math.round(probe.videoHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(probe, 0, 0, w, h);
        return canvas.toDataURL('image/jpeg', 0.78);
      } catch {
        return null;
      }
    };

    const onSeeked = () => {
      cleanup({
        durationSec: Number.isFinite(probe.duration) ? probe.duration : 0,
        videoWidth: probe.videoWidth || 0,
        videoHeight: probe.videoHeight || 0,
        posterDataUrl: capturePoster(),
        chapters: [],
      });
    };

    const onMeta = () => {
      const dur = Number.isFinite(probe.duration) ? probe.duration : 0;
      const w = probe.videoWidth || 0;
      const h = probe.videoHeight || 0;
      if (dur > 1 && w > 0) {
        try {
          probe.currentTime = Math.min(dur * 0.12, 8);
          return;
        } catch {
          // Fall through
        }
      }
      cleanup({
        durationSec: dur,
        videoWidth: w,
        videoHeight: h,
        posterDataUrl: null,
        chapters: [],
      });
    };

    const onErr = () => cleanup(empty);

    const timeoutId = setTimeout(() => {
      cleanup({
        durationSec: Number.isFinite(probe.duration) ? probe.duration : 0,
        videoWidth: probe.videoWidth || 0,
        videoHeight: probe.videoHeight || 0,
        posterDataUrl: null,
        chapters: [],
      });
    }, timeoutMs);

    probe.addEventListener('loadedmetadata', onMeta);
    probe.addEventListener('seeked', onSeeked);
    probe.addEventListener('error', onErr);
    probe.src = tempUrl;
  });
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
