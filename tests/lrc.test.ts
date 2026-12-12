import { describe, expect, it } from 'vitest';
import { findActiveLrcIndex, parseLrc } from '../src/audio/lrcParser';

describe('synced .lrc lyrics / transcript parser', () => {
  it('parses standard and multi-timestamp lines and sorts chronologically', () => {
    const sample = `
[ar:Speaker]
[00:12.50] Second line
[00:04.00][00:25.00] Repeated chorus
[00:08] First verse
    `;

    const lines = parseLrc(sample);
    expect(lines).toEqual([
      { timeSec: 4, text: 'Repeated chorus' },
      { timeSec: 8, text: 'First verse' },
      { timeSec: 12.5, text: 'Second line' },
      { timeSec: 25, text: 'Repeated chorus' },
    ]);
  });

  it('finds active lyric index cleanly via binary search', () => {
    const lines = parseLrc(`
[00:05.00] Line A
[00:15.00] Line B
[00:30.00] Line C
    `);

    expect(findActiveLrcIndex(lines, 1)).toBe(-1);
    expect(findActiveLrcIndex(lines, 5)).toBe(0);
    expect(findActiveLrcIndex(lines, 14.2)).toBe(0);
    expect(findActiveLrcIndex(lines, 15.1)).toBe(1);
    expect(findActiveLrcIndex(lines, 42)).toBe(2);
  });
});
