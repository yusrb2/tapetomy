import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractAudioDuration, generateFallbackPeaks } from '../src/audio/metadata';
import { PlayerEngine } from '../src/audio/playerEngine';
import type { AudioTrack } from '../src/types/domain';

function makeTrack(id: string, title: string): AudioTrack {
  return {
    id,
    title,
    artist: 'Artist',
    album: 'Album',
    genre: 'Podcast',
    year: 2026,
    folderPath: '',
    mediaKind: 'audio',
    sourceType: 'file',
    durationSec: 120,
    fileSize: 1024,
    mimeType: 'audio/mpeg',
    codec: 'MP3',
    bitrate: 192000,
    sampleRate: 44100,
    addedAt: 1000,
    lastPlayedAt: null,
    playbackPosition: 25,
    playbackRate: 1,
    favorite: false,
    completed: false,
    peaks: [0.4, 0.7],
    artworkDataUrl: null,
    lyricsLrc: null,
    blob: new Blob(['audio-data'], { type: 'audio/mpeg' }),
  };
}

class FakeAudioElement {
  src = '';
  preload = 'metadata';
  playbackRate = 1;
  volume = 1;
  preservesPitch = true;
  currentTime = 0;
  duration = 120;
  paused = true;
  ended = false;
  readyState = 1;
  private listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, fn: () => void, options?: { once?: boolean }) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    const wrapped = options?.once
      ? () => {
          this.removeEventListener(type, wrapped);
          fn();
        }
      : fn;
    this.listeners.get(type)!.add(wrapped);
  }

  removeEventListener(type: string, fn: () => void) {
    this.listeners.get(type)?.delete(fn);
  }

  emit(type: string) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) {
      fn();
    }
  }

  async play() {
    this.paused = false;
    this.ended = false;
    this.emit('play');
  }

  pause() {
    this.paused = true;
    this.emit('pause');
  }

  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }

  load() {}
}

describe('PlayerEngine lifecycle, A-B loop & Smart Auto-Rewind', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let urlCounter = 0;
  let revokedUrls: string[] = [];

  beforeEach(() => {
    urlCounter = 0;
    revokedUrls = [];
    URL.createObjectURL = vi.fn(() => `blob:tapetomy-${++urlCounter}`);
    URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrls.push(url);
    });
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('revokes ObjectURL on track switch, enforces A-B loop, and applies Smart Auto-Rewind after >10s pause', async () => {
    const fakeAudio = new FakeAudioElement();
    const onEnded = vi.fn();
    const onPersist = vi.fn();

    const engine = new PlayerEngine(
      {
        onEnded,
        onPersistPosition: onPersist,
      },
      fakeAudio as unknown as HTMLAudioElement,
    );

    engine.loadTrack(makeTrack('trk-1', 'Track One'));
    expect(engine.getCurrentObjectUrl()).toBe('blob:tapetomy-1');
    expect(revokedUrls).toEqual([]);

    // Smart Auto-Rewind when paused > 10s
    engine.setSmartRewindSec(3);
    await engine.play(1000);
    fakeAudio.currentTime = 40;
    fakeAudio.pause(); // sets pausedAtMs = Date.now()
    await engine.play(Date.now() + 12_000);
    expect(fakeAudio.currentTime).toBe(37);

    // Switching track revokes previous ObjectURL
    engine.loadTrack(makeTrack('trk-2', 'Track Two'));
    expect(revokedUrls).toEqual(['blob:tapetomy-1']);
    expect(engine.getCurrentObjectUrl()).toBe('blob:tapetomy-2');

    // A-B Loop wraps back to A when playback reaches B
    engine.setLoopRange(10, 20);
    fakeAudio.paused = false;
    fakeAudio.currentTime = 20.4;
    fakeAudio.emit('timeupdate');
    expect(fakeAudio.currentTime).toBe(10);

    // Speed clamping (0.25x - 4.0x) and stop() resets position to 0
    engine.setPlaybackRate(0.1);
    expect(fakeAudio.playbackRate).toBe(0.25);
    engine.setPlaybackRate(5);
    expect(fakeAudio.playbackRate).toBe(4);
    engine.stop();
    expect(fakeAudio.currentTime).toBe(0);
    expect(fakeAudio.paused).toBe(true);

    // Ended resets position to 0
    fakeAudio.currentTime = 120;
    fakeAudio.ended = true;
    fakeAudio.emit('ended');
    expect(onEnded).toHaveBeenCalledWith('trk-2');
    expect(fakeAudio.currentTime).toBe(0);
    expect(onPersist).toHaveBeenCalledWith('trk-2', 0);

    engine.destroy();
    expect(revokedUrls).toEqual(['blob:tapetomy-1', 'blob:tapetomy-2']);
    expect(engine.getCurrentObjectUrl()).toBeNull();
  });

  it('generates deterministic fallback peaks and revokes ObjectURL on extractAudioDuration timeout', async () => {
    const peaksA = generateFallbackPeaks('seed-alpha', 120);
    const peaksB = generateFallbackPeaks('seed-alpha', 120);
    expect(peaksA).toHaveLength(120);
    expect(peaksA).toEqual(peaksB);

    const duration = await extractAudioDuration(new Blob(['bad'], { type: 'audio/mpeg' }), 40);
    expect(duration).toBe(0);
    expect(revokedUrls).toEqual(['blob:tapetomy-1']);
  });
});
