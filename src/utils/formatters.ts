import type { BookmarkItem } from '../types/domain';

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.floor(seconds);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDuration(seconds: number): string {
  const total = clampSeconds(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatRemaining(elapsedSec: number, durationSec: number): string {
  const remaining = Math.max(0, clampSeconds(durationSec) - clampSeconds(elapsedSec));
  return `-${formatDuration(remaining)}`;
}

export function formatBookmarkStamp(timestampSec: number, trackDurationSec = 0): string {
  const total = clampSeconds(timestampSec);
  const useHours = clampSeconds(trackDurationSec) >= 3600 || total >= 3600;
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (useHours) {
    return `[${pad2(hours)}:${pad2(mins)}:${pad2(secs)}]`;
  }
  return `[${pad2(mins)}:${pad2(secs)}]`;
}

export function formatFileSizeMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb > 0 && mb < 0.1) return '0.1 MB';
  return `${mb.toFixed(1)} MB`;
}

export function formatBitrateKbps(bitrateBps: number): string {
  if (!Number.isFinite(bitrateBps) || bitrateBps <= 0) return '';
  return `${Math.round(bitrateBps / 1000)} kbps`;
}

export function formatSpeed(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '1.0x';
  const rounded = Math.round(rate * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded.toFixed(1)}x` : `${rounded}x`;
}

export function slugifyTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'tapetomy-audio';
}

export function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

function escapeYamlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export interface MarkdownNotesParams {
  trackTitle: string;
  bookmarks: BookmarkItem[];
  trackDurationSec?: number;
  date?: string;
}

export function formatMarkdownNotes(params: MarkdownNotesParams): string {
  const dateStr = params.date || getLocalIsoDate();
  const safeTitle = escapeYamlDoubleQuoted(params.trackTitle.trim() || 'Untitled Audio');
  const sorted = [...params.bookmarks].sort((a, b) => {
    if (a.timestampSec !== b.timestampSec) return a.timestampSec - b.timestampSec;
    return a.createdAt - b.createdAt;
  });

  const maxStamp = sorted.reduce((acc, item) => Math.max(acc, item.timestampSec), 0);
  const effectiveDuration = Math.max(params.trackDurationSec ?? 0, maxStamp);

  const noteLines =
    sorted.length > 0
      ? sorted.map((bm) => {
          const stamp = formatBookmarkStamp(bm.timestampSec, effectiveDuration);
          const noteText = bm.note.trim() || 'Bookmark';
          return `- **${stamp}** ${noteText}`;
        })
      : ['- **[00:00]** Bookmark'];

  return [
    '---',
    `title: "${safeTitle}"`,
    'source: "Tapetomy"',
    `date: "${dateStr}"`,
    'tags: [audio-notes]',
    '---',
    '',
    '## Cue',
    '- Key concept / question',
    '- Important quote',
    '',
    '## Notes',
    ...noteLines,
    '',
    '## Summary',
    '> Write your closing takeaway here.',
    '',
  ].join('\n');
}

export interface NotesTxtParams {
  trackTitle: string;
  artist?: string;
  durationSec: number;
  bookmarks: BookmarkItem[];
  date?: string;
}

export function formatNotesTxt(params: NotesTxtParams): string {
  const dateStr = params.date || getLocalIsoDate();
  const sorted = [...params.bookmarks].sort((a, b) => {
    if (a.timestampSec !== b.timestampSec) return a.timestampSec - b.timestampSec;
    return a.createdAt - b.createdAt;
  });

  const lines: string[] = [
    `Tapetomy Notes — ${dateStr}`,
    `Track    : ${params.trackTitle.trim() || 'Untitled Audio'}`,
  ];

  if (params.artist?.trim()) {
    lines.push(`Artist   : ${params.artist.trim()}`);
  }
  lines.push(`Duration : ${formatDuration(params.durationSec)}`);
  lines.push(`Bookmarks: ${sorted.length}`);
  lines.push('----------------------------------------');

  if (sorted.length === 0) {
    lines.push('No timestamps saved.');
  } else {
    for (const bm of sorted) {
      const stamp = formatBookmarkStamp(bm.timestampSec, params.durationSec);
      const noteText = bm.note.trim() || 'Bookmark';
      lines.push(`${stamp}  ${noteText}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
