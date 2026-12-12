import { describe, expect, it } from 'vitest';
import { findActiveSubtitles, parseSubtitles } from '../src/audio/subtitleParser';
import type { AudioTrack } from '../src/types/domain';
import {
  exportPlaylistM3u,
  exportPlaylistPls,
  parsePlaylistFile,
} from '../src/utils/playlistFormats';

describe('Subtitle & Playlist parsers', () => {
  it('parses .srt, .vtt, and .ass subtitles and applies sync delay', () => {
    const srt = `1
00:00:01,000 --> 00:00:03,500
<i>Hello</i> world

2
00:00:05,000 --> 00:00:08,000
Second line`;
    const srtCues = parseSubtitles(srt);
    expect(srtCues).toHaveLength(2);
    expect(srtCues[0].text).toBe('Hello world');
    expect(findActiveSubtitles(srtCues, 2.0, 0).map((c) => c.text)).toEqual(['Hello world']);
    // +1500ms delay pushes subtitle later so at t=2.0 it is not active yet (2.0 - 1.5 = 0.5 < 1.0)
    expect(findActiveSubtitles(srtCues, 2.0, 1500)).toHaveLength(0);

    const vtt = `WEBVTT

00:10.000 --> 00:12.500
Line VTT`;
    const vttCues = parseSubtitles(vtt);
    expect(vttCues).toHaveLength(1);
    expect(vttCues[0].startSec).toBe(10);

    const ass = `[Script Info]
Title: Test

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:02.00,0:00:04.50,Default,,0,0,0,,{\\b1}Bold{\\b0}\\NNext line`;
    const assCues = parseSubtitles(ass);
    expect(assCues).toHaveLength(1);
    expect(assCues[0].text).toBe('Bold\nNext line');
  });

  it('parses and exports .m3u and .pls playlists', () => {
    const m3u = `#EXTM3U
#EXTINF:180,Miles Davis - So What
https://example.com/so-what.mp3
#EXTINF:240,Live Stream
https://example.com/live.m3u8`;
    const parsedM3u = parsePlaylistFile(m3u, 'jazz.m3u');
    expect(parsedM3u.format).toBe('m3u');
    expect(parsedM3u.entries).toHaveLength(2);
    expect(parsedM3u.entries[0].title).toBe('Miles Davis - So What');

    const pls = `[playlist]
File1=https://example.com/radio.mp3
Title1=Midnight Radio
Length1=-1
NumberOfEntries=1`;
    const parsedPls = parsePlaylistFile(pls, 'radio.pls');
    expect(parsedPls.format).toBe('pls');
    expect(parsedPls.entries).toHaveLength(1);
    expect(parsedPls.entries[0].title).toBe('Midnight Radio');

    const sampleTrack: AudioTrack = {
      id: 'trk-1',
      title: 'Kind of Blue',
      artist: 'Miles Davis',
      album: 'Blue',
      genre: 'Jazz',
      year: 1959,
      folderPath: '',
      mediaKind: 'audio',
      sourceType: 'stream',
      streamUrl: 'https://example.com/blue.mp3',
      durationSec: 300,
      fileSize: 0,
      mimeType: 'audio/mpeg',
      codec: 'MP3',
      bitrate: 320000,
      sampleRate: 44100,
      addedAt: 1,
      lastPlayedAt: null,
      playbackPosition: 0,
      playbackRate: 1,
      favorite: false,
      completed: false,
      peaks: [],
      artworkDataUrl: null,
      lyricsLrc: null,
    };

    const exportedM3u = exportPlaylistM3u('Jazz', [sampleTrack]);
    expect(exportedM3u).toContain('#EXTM3U');
    expect(exportedM3u).toContain('#EXTINF:300,Miles Davis - Kind of Blue');
    expect(exportedM3u).toContain('https://example.com/blue.mp3');

    const exportedPls = exportPlaylistPls([sampleTrack]);
    expect(exportedPls).toContain('[playlist]');
    expect(exportedPls).toContain('File1=https://example.com/blue.mp3');
  });
});
