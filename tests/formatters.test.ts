import { describe, expect, it } from 'vitest';
import type { BookmarkItem } from '../src/types/domain';
import {
  formatBitrateKbps,
  formatBookmarkStamp,
  formatDuration,
  formatFileSizeMB,
  formatMarkdownNotes,
  formatNotesTxt,
  formatRemaining,
  formatSpeed,
  slugifyTitle,
} from '../src/utils/formatters';

describe('formatters & Markdown notes exporter', () => {
  it('formats durations, remaining time, bitrates, and speeds', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3661)).toBe('01:01:01');

    expect(formatRemaining(862, 4592)).toBe('-01:02:10');
    expect(formatRemaining(500, 300)).toBe('-00:00');

    expect(formatBitrateKbps(320000)).toBe('320 kbps');
    expect(formatBitrateKbps(0)).toBe('');

    expect(formatSpeed(1)).toBe('1.0x');
    expect(formatSpeed(1.25)).toBe('1.25x');
    expect(formatSpeed(2)).toBe('2.0x');
  });

  it('switches bookmark timestamp format between [MM:SS] and [HH:MM:SS] at 1 hour', () => {
    expect(formatBookmarkStamp(862, 1800)).toBe('[14:22]');
    expect(formatBookmarkStamp(862, 3600)).toBe('[00:14:22]');
    expect(formatBookmarkStamp(3909, 4000)).toBe('[01:05:09]');
  });

  it('formats file sizes in MB', () => {
    expect(formatFileSizeMB(0)).toBe('0.0 MB');
    expect(formatFileSizeMB(12000)).toBe('0.1 MB');
    expect(formatFileSizeMB(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('formats structured Markdown notes under 1 hour', () => {
    const bookmarks: BookmarkItem[] = [
      {
        id: '2',
        trackId: 'trk-1',
        trackTitle: 'Local-First Software',
        timestampSec: 862,
        note: 'CRDT sync tradeoffs',
        createdAt: 200,
      },
      {
        id: '1',
        trackId: 'trk-1',
        trackTitle: 'Local-First Software',
        timestampSec: 45,
        note: '   ',
        createdAt: 100,
      },
    ];

    const md = formatMarkdownNotes({
      trackTitle: 'Local-First Software',
      bookmarks,
      trackDurationSec: 2400,
      date: '2026-12-12',
    });

    expect(md).toContain('title: "Local-First Software"');
    expect(md).toContain('source: "Tapetomy"');
    expect(md).toContain('date: "2026-12-12"');
    expect(md).toContain('tags: [audio-notes]');
    expect(md).toContain('## Cue');
    expect(md).toContain('## Notes');
    expect(md).toContain('- **[00:45]** Bookmark');
    expect(md).toContain('- **[14:22]** CRDT sync tradeoffs');
    expect(md).toContain('## Summary');
  });

  it('uses [HH:MM:SS] stamps in Markdown when track duration >= 1 hour', () => {
    const bookmarks: BookmarkItem[] = [
      {
        id: '1',
        trackId: 'trk-2',
        trackTitle: 'Deep Lecture',
        timestampSec: 3909,
        note: 'Memory safety invariant',
        createdAt: 100,
      },
    ];

    const md = formatMarkdownNotes({
      trackTitle: 'Deep Lecture',
      bookmarks,
      trackDurationSec: 5400,
      date: '2026-12-12',
    });

    expect(md).toContain('- **[01:05:09]** Memory safety invariant');
  });

  it('formats plain text notes and slugifies filenames', () => {
    const txt = formatNotesTxt({
      trackTitle: 'Episode 07: Clean UI.mp3',
      artist: 'Design Notes',
      durationSec: 900,
      bookmarks: [
        {
          id: '1',
          trackId: 'trk-3',
          trackTitle: 'Episode 07: Clean UI.mp3',
          timestampSec: 125,
          note: 'Monospace tabular numbers',
          createdAt: 100,
        },
      ],
      date: '2026-12-12',
    });

    expect(txt).toContain('Tapetomy Notes — 2026-12-12');
    expect(txt).toContain('Artist   : Design Notes');
    expect(txt).toContain('[02:05]  Monospace tabular numbers');
    expect(slugifyTitle('Episode 07: Clean UI.mp3')).toBe('episode-07-clean-ui');
  });
});
