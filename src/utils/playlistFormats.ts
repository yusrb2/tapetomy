import type { AudioTrack } from '../types/domain';

export interface ParsedPlaylistEntry {
  title: string;
  location: string;
  durationSec: number;
}

export interface ParsedPlaylistResult {
  format: 'm3u' | 'pls';
  entries: ParsedPlaylistEntry[];
}

function titleFromLocation(location: string): string {
  const lastSegment = location.split(/[\\/]/).pop() || location;
  return lastSegment.replace(/\.[^/.]+$/, '').trim() || 'Untitled Entry';
}

export function parseM3uPlaylist(rawText: string): ParsedPlaylistEntry[] {
  const lines = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const entries: ParsedPlaylistEntry[] = [];
  let pendingTitle = '';
  let pendingDuration = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.toUpperCase() === '#EXTM3U') continue;

    if (line.toUpperCase().startsWith('#EXTINF:')) {
      const rest = line.slice('#EXTINF:'.length);
      const commaIdx = rest.indexOf(',');
      if (commaIdx >= 0) {
        const durVal = Number(rest.slice(0, commaIdx).trim().split(/\s+/)[0]);
        pendingDuration = Number.isFinite(durVal) && durVal > 0 ? durVal : 0;
        pendingTitle = rest.slice(commaIdx + 1).trim();
      }
      continue;
    }

    if (line.startsWith('#')) continue;

    entries.push({
      title: pendingTitle || titleFromLocation(line),
      location: line,
      durationSec: pendingDuration,
    });
    pendingTitle = '';
    pendingDuration = 0;
  }

  return entries;
}

export function parsePlsPlaylist(rawText: string): ParsedPlaylistEntry[] {
  const lines = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const files = new Map<string, string>();
  const titles = new Map<string, string>();
  const lengths = new Map<string, number>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('[') || line.startsWith(';') || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();

    const fileMatch = /^File(\d+)$/i.exec(key);
    if (fileMatch) {
      files.set(fileMatch[1], val);
      continue;
    }
    const titleMatch = /^Title(\d+)$/i.exec(key);
    if (titleMatch) {
      titles.set(titleMatch[1], val);
      continue;
    }
    const lenMatch = /^Length(\d+)$/i.exec(key);
    if (lenMatch) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) lengths.set(lenMatch[1], n);
    }
  }

  const keys = [...files.keys()].sort((a, b) => Number(a) - Number(b));
  return keys.map((idx) => {
    const location = files.get(idx)!;
    return {
      title: titles.get(idx) || titleFromLocation(location),
      location,
      durationSec: lengths.get(idx) ?? 0,
    };
  });
}

export function parsePlaylistFile(rawText: string, fileName = ''): ParsedPlaylistResult {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pls') || /^\[playlist\]/im.test(rawText)) {
    return { format: 'pls', entries: parsePlsPlaylist(rawText) };
  }
  return { format: 'm3u', entries: parseM3uPlaylist(rawText) };
}

export function exportPlaylistM3u(name: string, tracks: AudioTrack[]): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${name}`];
  for (const tr of tracks) {
    const dur = tr.durationSec > 0 ? Math.round(tr.durationSec) : -1;
    const label = tr.artist ? `${tr.artist} - ${tr.title}` : tr.title;
    lines.push(`#EXTINF:${dur},${label}`);
    lines.push(tr.streamUrl || `${tr.folderPath ? `${tr.folderPath}/` : ''}${tr.title}`);
  }
  lines.push('');
  return lines.join('\n');
}

export function exportPlaylistPls(tracks: AudioTrack[]): string {
  const lines = ['[playlist]'];
  tracks.forEach((tr, i) => {
    const n = i + 1;
    lines.push(`File${n}=${tr.streamUrl || tr.title}`);
    lines.push(`Title${n}=${tr.artist ? `${tr.artist} - ${tr.title}` : tr.title}`);
    lines.push(`Length${n}=${tr.durationSec > 0 ? Math.round(tr.durationSec) : -1}`);
  });
  lines.push(`NumberOfEntries=${tracks.length}`);
  lines.push('Version=2');
  lines.push('');
  return lines.join('\n');
}
