import { parseBlob, selectCover } from 'music-metadata';
import type { MediaChapter } from '../types/domain';

export interface WorkerParseRequest {
  id: number;
  blob: Blob;
}

export interface WorkerParsedMetadata {
  title: string | null;
  artist: string | null;
  album: string | null;
  genre: string;
  year: number | null;
  durationSec: number;
  codec: string;
  videoCodec?: string;
  audioCodec?: string;
  bitrate: number;
  sampleRate: number;
  artworkDataUrl: string | null;
  lyricsLrc: string | null;
  chapters: MediaChapter[];
}

export interface WorkerParseResponse {
  id: number;
  result: WorkerParsedMetadata;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const mime = blob.type || 'image/jpeg';
  return `data:${mime};base64,${bytesToBase64(new Uint8Array(buf))}`;
}

async function compressCoverImage(
  rawData: Uint8Array,
  format: string,
): Promise<string | null> {
  const safeCopy = new Uint8Array(new ArrayBuffer(rawData.byteLength));
  safeCopy.set(rawData);
  const srcBlob = new Blob([safeCopy], { type: format || 'image/jpeg' });

  if (
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  ) {
    try {
      const bitmap = await createImageBitmap(srcBlob);
      const maxDim = 400;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height, 1));
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        bitmap.close();
        try {
          const webpBlob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
          return await blobToDataUrl(webpBlob);
        } catch {
          const jpegBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.84 });
          return await blobToDataUrl(jpegBlob);
        }
      }
      bitmap.close();
    } catch {
      // Fallback below if decode fails
    }
  }

  if (rawData.length <= 512 * 1024) {
    return `data:${format || 'image/jpeg'};base64,${bytesToBase64(rawData)}`;
  }
  return null;
}

export async function parseMediaMetadataInContext(blob: Blob): Promise<WorkerParsedMetadata> {
  const empty: WorkerParsedMetadata = {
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
  };

  try {
    const meta = await parseBlob(blob, { duration: true, skipPostHeaders: true });
    const cover = selectCover(meta.common.picture);
    let artworkDataUrl: string | null = null;
    if (cover && cover.data && cover.data.length > 0) {
      artworkDataUrl = await compressCoverImage(cover.data, cover.format || 'image/jpeg');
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

    const chapters: MediaChapter[] = [];
    const formatAny = meta.format as unknown as {
      tracks?: Array<{ type?: string; codec?: string }>;
      chapters?: Array<{ title?: string; timeScale?: number; startTime?: number; sampleOffset?: number }>;
    };

    let videoCodec: string | undefined;
    let audioCodec: string | undefined;
    if (Array.isArray(formatAny.tracks)) {
      for (const tr of formatAny.tracks) {
        if (tr.type === 'video' && !videoCodec && tr.codec) videoCodec = tr.codec;
        if (tr.type === 'audio' && !audioCodec && tr.codec) audioCodec = tr.codec;
      }
    }

    if (Array.isArray(formatAny.chapters)) {
      for (let i = 0; i < formatAny.chapters.length; i++) {
        const ch = formatAny.chapters[i];
        if (typeof ch.startTime === 'number' && Number.isFinite(ch.startTime)) {
          const scale = ch.timeScale && ch.timeScale > 0 ? ch.timeScale : 1000;
          chapters.push({
            title: ch.title?.trim() || `Chapter ${i + 1}`,
            startSec: Math.max(0, ch.startTime / scale),
          });
        }
      }
    }

    return {
      title: meta.common.title?.trim() || null,
      artist: meta.common.artist?.trim() || meta.common.albumArtist?.trim() || null,
      album: meta.common.album?.trim() || null,
      genre: Array.isArray(meta.common.genres) && meta.common.genres[0] ? meta.common.genres[0].trim() : '',
      year:
        typeof meta.common.year === 'number' && Number.isFinite(meta.common.year)
          ? meta.common.year
          : null,
      durationSec:
        typeof meta.format.duration === 'number' && Number.isFinite(meta.format.duration)
          ? meta.format.duration
          : 0,
      codec: meta.format.codec?.trim() || meta.format.container?.trim() || '',
      videoCodec,
      audioCodec: audioCodec || (videoCodec ? undefined : meta.format.codec?.trim()),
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
      chapters,
    };
  } catch {
    return empty;
  }
}

if (typeof document === 'undefined' && typeof self !== 'undefined') {
  self.onmessage = async (event: MessageEvent<WorkerParseRequest>) => {
    const { id, blob } = event.data;
    const result = await parseMediaMetadataInContext(blob);
    const response: WorkerParseResponse = { id, result };
    self.postMessage(response);
  };
}
