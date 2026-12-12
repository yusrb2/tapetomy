import type { SubtitleCue } from '../types/domain';

function parseTimestampToSec(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return h * 3600 + m * 60 + s;
    }
  } else if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (Number.isFinite(m) && Number.isFinite(s)) {
      return m * 60 + s;
    }
  }
  return -1;
}

function stripTags(text: string): string {
  return text
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim();
}

function parseSrtOrVtt(normalized: string): SubtitleCue[] {
  const blocks = normalized
    .replace(/^WEBVTT[^\n]*\n+/i, '')
    .split(/\n{2,}/);

  const cues: SubtitleCue[] = [];
  let idx = 0;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE') || lines[0].startsWith('REGION')) {
      continue;
    }

    const timingLineIdx = lines.findIndex((line) => line.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingParts = lines[timingLineIdx].split('-->');
    if (timingParts.length < 2) continue;

    const startSec = parseTimestampToSec(timingParts[0]);
    const endRaw = timingParts[1].trim().split(/\s+/)[0];
    const endSec = parseTimestampToSec(endRaw);
    if (startSec < 0 || endSec <= startSec) continue;

    const text = stripTags(lines.slice(timingLineIdx + 1).join('\n'));
    if (!text) continue;

    cues.push({
      id: `sub-${++idx}`,
      startSec,
      endSec,
      text,
    });
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

function parseAss(normalized: string): SubtitleCue[] {
  const lines = normalized.split('\n');
  let inEvents = false;
  let formatFields: string[] = ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR', 'MarginV', 'Effect', 'Text'];
  const cues: SubtitleCue[] = [];
  let idx = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      inEvents = line.toLowerCase() === '[events]';
      continue;
    }
    if (!inEvents) continue;

    if (line.toLowerCase().startsWith('format:')) {
      formatFields = line
        .slice('format:'.length)
        .split(',')
        .map((f) => f.trim());
      continue;
    }

    if (line.toLowerCase().startsWith('dialogue:')) {
      const payload = line.slice('dialogue:'.length).trim();
      const values = payload.split(',');
      const startIdx = formatFields.findIndex((f) => f.toLowerCase() === 'start');
      const endIdx = formatFields.findIndex((f) => f.toLowerCase() === 'end');
      const textIdx = formatFields.findIndex((f) => f.toLowerCase() === 'text');
      if (startIdx < 0 || endIdx < 0 || textIdx < 0 || values.length <= textIdx) continue;

      const startSec = parseTimestampToSec(values[startIdx]);
      const endSec = parseTimestampToSec(values[endIdx]);
      const rawText = values.slice(textIdx).join(',');
      const text = stripTags(rawText);
      if (startSec < 0 || endSec <= startSec || !text) continue;

      cues.push({
        id: `ass-${++idx}`,
        startSec,
        endSec,
        text,
      });
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function parseSubtitles(rawContent: string): SubtitleCue[] {
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  if (/^\[script info\]/im.test(normalized) || /^\[events\]/im.test(normalized)) {
    return parseAss(normalized);
  }
  return parseSrtOrVtt(normalized);
}

export function findActiveSubtitles(
  cues: SubtitleCue[],
  playbackTimeSec: number,
  delayMs = 0,
): SubtitleCue[] {
  if (cues.length === 0) return [];
  const adjustedTime = playbackTimeSec - delayMs / 1000;
  return cues.filter((cue) => adjustedTime >= cue.startSec && adjustedTime <= cue.endSec);
}
