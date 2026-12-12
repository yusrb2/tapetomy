import {
  EQ_BAND_FREQUENCIES,
  type AudioTrack,
  type EqGains,
  type TrimSilenceMode,
} from '../types/domain';

export interface PlayerEngineCallbacks {
  onTimeUpdate?: (timeSec: number) => void;
  onDurationChange?: (durationSec: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
  onEnded?: (trackId: string) => void;
  onPreviousTrack?: () => void;
  onNextTrack?: () => void;
  onPersistPosition?: (trackId: string, positionSec: number) => void;
  onError?: (message: string) => void;
}

export class PlayerEngine {
  private audio: HTMLAudioElement;
  private callbacks: PlayerEngineCallbacks;
  private currentObjectUrl: string | null = null;
  private currentTrackId: string | null = null;
  private currentTrackTitle = '';
  private lastPersistAtMs = 0;
  private wakeLock: WakeLockSentinel | null = null;
  private destroyed = false;

  // A-B Loop
  private loopA: number | null = null;
  private loopB: number | null = null;

  // Smart Auto-Rewind tracking
  private pausedAtMs: number | null = null;
  private smartRewindSec = 2;

  // Web Audio DSP graph
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private timeDomainSamples: Uint8Array<ArrayBuffer> | null = null;

  private eqGains: EqGains = [0, 0, 0, 0, 0];
  private voiceBoostEnabled = false;
  private masterVolume = 1;
  private fadeMultiplier = 1;
  private basePlaybackRate = 1;
  private skipBackSec = 15;
  private skipForwardSec = 30;

  // Trim Silence state
  private trimSilenceMode: TrimSilenceMode = 'off';
  private trimIntervalId: ReturnType<typeof setInterval> | null = null;
  private silenceStartMs: number | null = null;
  private isTrimBoosting = false;

  private readonly handleTimeUpdate = () => {
    const t = this.getCurrentTime();

    if (
      this.loopA !== null &&
      this.loopB !== null &&
      this.loopB > this.loopA + 0.25 &&
      t >= this.loopB
    ) {
      this.seek(this.loopA);
      return;
    }

    this.callbacks.onTimeUpdate?.(t);
    this.updateMediaSessionPosition();

    const now = Date.now();
    if (this.currentTrackId && !this.audio.paused && now - this.lastPersistAtMs >= 2000) {
      this.lastPersistAtMs = now;
      this.callbacks.onPersistPosition?.(this.currentTrackId, t);
    }
  };

  private readonly handleLoadedMetadata = () => {
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      this.callbacks.onDurationChange?.(this.audio.duration);
      this.updateMediaSessionPosition();
    }
  };

  private readonly handlePlay = () => {
    this.callbacks.onPlayStateChange?.(true);
    this.setMediaSessionPlaybackState('playing');
    void this.acquireWakeLock();
    this.startTrimSilenceMonitor();
  };

  private readonly handlePause = () => {
    this.stopTrimSilenceMonitor();
    this.pausedAtMs = Date.now();
    this.callbacks.onPlayStateChange?.(false);
    this.setMediaSessionPlaybackState('paused');
    void this.releaseWakeLock();
    if (this.currentTrackId && !this.audio.ended) {
      this.persistNow();
    }
  };

  private readonly handleEnded = () => {
    this.stopTrimSilenceMonitor();
    this.pausedAtMs = null;
    this.callbacks.onPlayStateChange?.(false);
    this.setMediaSessionPlaybackState('none');
    void this.releaseWakeLock();
    const endedId = this.currentTrackId;
    try {
      this.audio.currentTime = 0;
    } catch {
      // Ignore
    }
    this.callbacks.onTimeUpdate?.(0);
    if (endedId) {
      this.callbacks.onPersistPosition?.(endedId, 0);
      this.callbacks.onEnded?.(endedId);
    }
  };

  private readonly handleError = () => {
    this.stopTrimSilenceMonitor();
    this.callbacks.onPlayStateChange?.(false);
    void this.releaseWakeLock();
    this.callbacks.onError?.('Unable to decode or play this audio file.');
  };

  private readonly handleVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.persistNow();
    } else if (document.visibilityState === 'visible' && !this.audio.paused) {
      void this.acquireWakeLock();
    }
  };

  private readonly handlePageHide = () => {
    this.persistNow();
  };

  constructor(callbacks: PlayerEngineCallbacks = {}, audioElement?: HTMLAudioElement) {
    this.callbacks = callbacks;
    this.audio = audioElement ?? new Audio();
    this.audio.preload = 'metadata';

    this.audio.addEventListener('timeupdate', this.handleTimeUpdate);
    this.audio.addEventListener('loadedmetadata', this.handleLoadedMetadata);
    this.audio.addEventListener('play', this.handlePlay);
    this.audio.addEventListener('pause', this.handlePause);
    this.audio.addEventListener('ended', this.handleEnded);
    this.audio.addEventListener('error', this.handleError);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
    }

    this.registerMediaSessionHandlers();
  }

  getAudioElement(): HTMLAudioElement {
    return this.audio;
  }

  getActiveTrackId(): string | null {
    return this.currentTrackId;
  }

  getCurrentObjectUrl(): string | null {
    return this.currentObjectUrl;
  }

  getCurrentTime(): number {
    const t = this.audio.currentTime;
    return Number.isFinite(t) && t >= 0 ? t : 0;
  }

  isPlaying(): boolean {
    return !this.audio.paused && !this.audio.ended;
  }

  loadTrack(track: AudioTrack): void {
    if (this.destroyed) return;

    this.persistNow();
    this.stopTrimSilenceMonitor();
    this.audio.pause();
    this.revokeCurrentUrl();
    this.loopA = null;
    this.loopB = null;
    this.pausedAtMs = null;

    this.currentTrackId = track.id;
    this.currentTrackTitle = track.title;
    this.basePlaybackRate = track.playbackRate;

    const objectUrl = URL.createObjectURL(track.blob);
    this.currentObjectUrl = objectUrl;
    this.audio.src = objectUrl;
    this.audio.playbackRate = track.playbackRate;
    this.enablePitchPreservation();

    const targetPos = Math.max(
      0,
      Math.min(track.playbackPosition, track.durationSec || track.playbackPosition),
    );

    const applyResume = () => {
      try {
        if (targetPos > 0) {
          this.audio.currentTime = targetPos;
        }
      } catch {
        // Ignore seek before metadata
      }
      this.callbacks.onTimeUpdate?.(targetPos);
      this.updateMediaSessionMetadata(track);
      this.updateMediaSessionPosition();
    };

    if (this.audio.readyState >= 1) {
      applyResume();
    } else {
      this.audio.addEventListener('loadedmetadata', applyResume, { once: true });
      this.callbacks.onTimeUpdate?.(targetPos);
      this.updateMediaSessionMetadata(track);
    }
  }

  unload(): void {
    this.persistNow();
    this.stopTrimSilenceMonitor();
    this.audio.pause();
    this.revokeCurrentUrl();
    this.currentTrackId = null;
    this.currentTrackTitle = '';
    this.loopA = null;
    this.loopB = null;
    this.pausedAtMs = null;
    try {
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {
      // Ignore in jsdom
    }
    this.setMediaSessionPlaybackState('none');
    void this.releaseWakeLock();
    this.callbacks.onPlayStateChange?.(false);
    this.callbacks.onTimeUpdate?.(0);
  }

  async play(nowMs = Date.now()): Promise<boolean> {
    if (!this.currentObjectUrl || this.destroyed) return false;

    // Smart Auto-Rewind when resuming after a pause > 10s
    if (
      this.pausedAtMs !== null &&
      this.smartRewindSec > 0 &&
      nowMs - this.pausedAtMs >= 10_000 &&
      this.getCurrentTime() > 0.5
    ) {
      this.seek(Math.max(0, this.getCurrentTime() - this.smartRewindSec));
    }
    this.pausedAtMs = null;

    this.ensureDspGraph();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignore
      }
    }
    try {
      await this.audio.play();
      return true;
    } catch {
      this.callbacks.onPlayStateChange?.(false);
      return false;
    }
  }

  pause(): void {
    this.audio.pause();
  }

  seek(seconds: number): number {
    if (!this.currentObjectUrl) return 0;
    const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : Infinity;
    const clamped = Math.max(0, Math.min(seconds, duration));
    try {
      this.audio.currentTime = clamped;
    } catch {
      // Ignore
    }
    this.callbacks.onTimeUpdate?.(clamped);
    this.updateMediaSessionPosition();
    if (this.currentTrackId) {
      this.lastPersistAtMs = Date.now();
      this.callbacks.onPersistPosition?.(this.currentTrackId, clamped);
    }
    return clamped;
  }

  seekBy(deltaSec: number): number {
    return this.seek(this.getCurrentTime() + deltaSec);
  }

  setPlaybackRate(rate: number): void {
    const safe = Math.max(0.5, Math.min(3, rate));
    this.basePlaybackRate = safe;
    if (!this.isTrimBoosting) {
      this.audio.playbackRate = safe;
    }
    this.enablePitchPreservation();
    this.updateMediaSessionPosition();
  }

  setSmartRewindSec(seconds: number): void {
    this.smartRewindSec = Math.max(0, Math.min(15, seconds));
  }

  setSkipIntervals(backSec: number, forwardSec: number): void {
    this.skipBackSec = backSec;
    this.skipForwardSec = forwardSec;
  }

  setLoopRange(a: number | null, b: number | null): void {
    this.loopA = a;
    this.loopB = b;
  }

  setTrimSilenceMode(mode: TrimSilenceMode): void {
    this.trimSilenceMode = mode;
    if (mode === 'off') {
      this.stopTrimSilenceMonitor();
    } else if (this.isPlaying()) {
      this.startTrimSilenceMonitor();
    }
  }

  setEqGains(gains: EqGains): void {
    this.eqGains = [...gains] as EqGains;
    if (this.eqFilters.length === 5) {
      this.eqFilters.forEach((filter, idx) => {
        filter.gain.value = this.eqGains[idx];
      });
    }
  }

  setVoiceBoost(enabled: boolean): void {
    this.voiceBoostEnabled = enabled;
    if (this.compressorNode) {
      if (enabled) {
        this.compressorNode.threshold.value = -24;
        this.compressorNode.knee.value = 18;
        this.compressorNode.ratio.value = 4.5;
        this.compressorNode.attack.value = 0.005;
        this.compressorNode.release.value = 0.16;
      } else {
        this.compressorNode.threshold.value = 0;
        this.compressorNode.knee.value = 0;
        this.compressorNode.ratio.value = 1;
      }
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.applyGain();
  }

  setFadeMultiplier(multiplier: number): void {
    this.fadeMultiplier = Math.max(0, Math.min(1, multiplier));
    this.applyGain();
  }

  persistNow(): void {
    if (!this.currentTrackId || !this.currentObjectUrl) return;
    this.lastPersistAtMs = Date.now();
    this.callbacks.onPersistPosition?.(this.currentTrackId, this.getCurrentTime());
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unload();

    this.audio.removeEventListener('timeupdate', this.handleTimeUpdate);
    this.audio.removeEventListener('loadedmetadata', this.handleLoadedMetadata);
    this.audio.removeEventListener('play', this.handlePlay);
    this.audio.removeEventListener('pause', this.handlePause);
    this.audio.removeEventListener('ended', this.handleEnded);
    this.audio.removeEventListener('error', this.handleError);

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageHide);
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close().catch(() => {});
    }
  }

  private enablePitchPreservation(): void {
    const el = this.audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in el) el.preservesPitch = true;
    if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
  }

  private applyGain(): void {
    const effective = Math.max(0, Math.min(1, this.masterVolume * this.fadeMultiplier));
    if (this.gainNode) {
      this.gainNode.gain.value = effective;
      this.audio.volume = 1;
    } else {
      this.audio.volume = effective;
    }
  }

  private startTrimSilenceMonitor(): void {
    if (this.trimSilenceMode === 'off' || this.trimIntervalId || !this.analyserNode) return;
    this.silenceStartMs = null;

    this.trimIntervalId = setInterval(() => {
      if (!this.analyserNode || !this.timeDomainSamples || !this.isPlaying()) return;
      this.analyserNode.getByteTimeDomainData(this.timeDomainSamples);

      let sumSq = 0;
      const len = this.timeDomainSamples.length;
      for (let i = 0; i < len; i++) {
        const norm = (this.timeDomainSamples[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / len);
      const threshold = this.trimSilenceMode === 'strong' ? 0.02 : 0.012;
      const now = Date.now();

      if (rms < threshold) {
        if (this.silenceStartMs === null) {
          this.silenceStartMs = now;
        } else if (now - this.silenceStartMs >= 450 && !this.isTrimBoosting) {
          this.isTrimBoosting = true;
          const mult = this.trimSilenceMode === 'strong' ? 2.2 : 1.6;
          this.audio.playbackRate = Math.min(3, this.basePlaybackRate * mult);
        }
      } else {
        this.silenceStartMs = null;
        if (this.isTrimBoosting) {
          this.isTrimBoosting = false;
          this.audio.playbackRate = this.basePlaybackRate;
        }
      }
    }, 120);
  }

  private stopTrimSilenceMonitor(): void {
    if (this.trimIntervalId) {
      clearInterval(this.trimIntervalId);
      this.trimIntervalId = null;
    }
    this.silenceStartMs = null;
    if (this.isTrimBoosting) {
      this.isTrimBoosting = false;
      this.audio.playbackRate = this.basePlaybackRate;
    }
  }

  private ensureDspGraph(): void {
    if (this.sourceNode || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);

      const filters: BiquadFilterNode[] = EQ_BAND_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = this.eqGains[idx];
        return filter;
      });

      const compressor = ctx.createDynamicsCompressor();
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      source.connect(filters[0]);
      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(compressor);
      compressor.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      this.audioCtx = ctx;
      this.sourceNode = source;
      this.eqFilters = filters;
      this.compressorNode = compressor;
      this.gainNode = gain;
      this.analyserNode = analyser;
      this.timeDomainSamples = new Uint8Array(new ArrayBuffer(analyser.fftSize));

      this.setVoiceBoost(this.voiceBoostEnabled);
      this.applyGain();
      if (this.trimSilenceMode !== 'off' && this.isPlaying()) {
        this.startTrimSilenceMonitor();
      }
    } catch {
      // Fallback to standard HTMLAudioElement output
    }
  }

  private revokeCurrentUrl(): void {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  private async acquireWakeLock(): Promise<void> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    if (this.wakeLock) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener('release', () => {
        this.wakeLock = null;
      });
    } catch {
      // Ignore
    }
  }

  private async releaseWakeLock(): Promise<void> {
    if (!this.wakeLock) return;
    try {
      await this.wakeLock.release();
    } catch {
      // Ignore
    } finally {
      this.wakeLock = null;
    }
  }

  private registerMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const trySetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignore
      }
    };

    trySetHandler('play', () => {
      void this.play();
    });
    trySetHandler('pause', () => {
      this.pause();
    });
    trySetHandler('previoustrack', () => {
      this.callbacks.onPreviousTrack?.();
    });
    trySetHandler('nexttrack', () => {
      this.callbacks.onNextTrack?.();
    });
    trySetHandler('seekbackward', (details) => {
      this.seekBy(-(details.seekOffset ?? this.skipBackSec));
    });
    trySetHandler('seekforward', (details) => {
      this.seekBy(details.seekOffset ?? this.skipForwardSec);
    });
    trySetHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        this.seek(details.seekTime);
      }
    });
    trySetHandler('stop', () => {
      this.pause();
      this.seek(0);
    });
  }

  private updateMediaSessionMetadata(track: AudioTrack): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof MediaMetadata === 'undefined'
    ) {
      return;
    }
    try {
      const artwork = track.artworkDataUrl
        ? [{ src: track.artworkDataUrl }]
        : [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || this.currentTrackTitle,
        artist: track.artist || 'Tapetomy',
        album: track.album || 'Local Library',
        artwork,
      });
    } catch {
      // Ignore
    }
  }

  private setMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }

  private updateMediaSessionPosition(): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    const duration = this.audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const position = Math.max(0, Math.min(this.getCurrentTime(), duration));
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position,
      });
    } catch {
      // Ignore
    }
  }
}
