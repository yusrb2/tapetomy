import type Hls from 'hls.js';
import {
  EQ_BAND_FREQUENCIES,
  type AudioTrack,
  type EqGains,
  type MediaAudioTrackOption,
  type MediaTextTrackOption,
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
  onTracksChanged?: () => void;
  onError?: (message: string) => void;
}

interface NativeAudioTrack {
  id: string;
  label: string;
  language: string;
  enabled: boolean;
}

interface NativeAudioTrackList extends ArrayLike<NativeAudioTrack> {
  addEventListener?: (type: string, listener: () => void) => void;
}

export class PlayerEngine {
  private media: HTMLVideoElement;
  private callbacks: PlayerEngineCallbacks;
  private currentObjectUrl: string | null = null;
  private currentSourceKind: 'blob' | 'stream' | null = null;
  private hlsInstance: Hls | null = null;
  private currentTrackId: string | null = null;
  private currentTrackTitle = '';
  private lastPersistAtMs = 0;
  private wakeLock: WakeLockSentinel | null = null;
  private destroyed = false;

  // Live FPS monitor via requestVideoFrameCallback
  private measuredFps = 0;
  private fpsFrameCount = 0;
  private fpsLastCheckMs = 0;
  private rvfHandle: number | null = null;

  // A-B Loop
  private loopA: number | null = null;
  private loopB: number | null = null;

  // Smart Auto-Rewind tracking
  private pausedAtMs: number | null = null;
  private smartRewindSec = 2;

  // Web Audio DSP graph (fftSize=128 per Optimization #6)
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private gainNode: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private timeDomainSamples: Uint8Array<ArrayBuffer> | null = null;

  private eqGains: EqGains = [0, 0, 0, 0, 0];
  private voiceBoostEnabled = false;
  private masterVolume = 1; // 0.0 - 2.0 (200% boost)
  private audioDelayMs = 0; // 0 - 2000 ms
  private fadeMultiplier = 1;
  private basePlaybackRate = 1;
  private skipBackSec = 10;
  private skipForwardSec = 10;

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
    if (this.currentTrackId && !this.media.paused && now - this.lastPersistAtMs >= 2000) {
      this.lastPersistAtMs = now;
      this.callbacks.onPersistPosition?.(this.currentTrackId, t);
    }
  };

  private readonly handleLoadedMetadata = () => {
    if (Number.isFinite(this.media.duration) && this.media.duration > 0) {
      this.callbacks.onDurationChange?.(this.media.duration);
      this.updateMediaSessionPosition();
    }
    this.callbacks.onTracksChanged?.();
  };

  private readonly handlePlay = () => {
    this.callbacks.onPlayStateChange?.(true);
    this.setMediaSessionPlaybackState('playing');
    void this.acquireWakeLock();
    this.startTrimSilenceMonitor();
    this.startFpsProbe();
  };

  private readonly handlePause = () => {
    this.stopTrimSilenceMonitor();
    this.stopFpsProbe();
    this.pausedAtMs = Date.now();
    this.callbacks.onPlayStateChange?.(false);
    this.setMediaSessionPlaybackState('paused');
    void this.releaseWakeLock();
    if (this.currentTrackId && !this.media.ended) {
      this.persistNow();
    }
  };

  private readonly handleEnded = () => {
    this.stopTrimSilenceMonitor();
    this.stopFpsProbe();
    this.pausedAtMs = null;
    this.callbacks.onPlayStateChange?.(false);
    this.setMediaSessionPlaybackState('none');
    void this.releaseWakeLock();
    const endedId = this.currentTrackId;
    try {
      this.media.currentTime = 0;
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
    this.stopFpsProbe();
    this.callbacks.onPlayStateChange?.(false);
    void this.releaseWakeLock();
    this.callbacks.onError?.('Unable to decode or play this media.');
  };

  private readonly handleVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.persistNow();
    } else if (document.visibilityState === 'visible' && !this.media.paused) {
      void this.acquireWakeLock();
    }
  };

  private readonly handlePageHide = () => {
    this.persistNow();
  };

  constructor(callbacks: PlayerEngineCallbacks = {}, mediaElement?: HTMLMediaElement) {
    this.callbacks = callbacks;
    if (mediaElement) {
      this.media = mediaElement as HTMLVideoElement;
    } else if (typeof document !== 'undefined') {
      const vid = document.createElement('video');
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      this.media = vid;
    } else {
      this.media = new Audio() as unknown as HTMLVideoElement;
    }
    this.media.preload = 'metadata';

    this.media.addEventListener('timeupdate', this.handleTimeUpdate);
    this.media.addEventListener('loadedmetadata', this.handleLoadedMetadata);
    this.media.addEventListener('play', this.handlePlay);
    this.media.addEventListener('pause', this.handlePause);
    this.media.addEventListener('ended', this.handleEnded);
    this.media.addEventListener('error', this.handleError);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
    }

    this.registerMediaSessionHandlers();
  }

  getMediaElement(): HTMLVideoElement {
    return this.media;
  }

  // Backward-compatible alias for WaveSurfer & tests
  getAudioElement(): HTMLMediaElement {
    return this.media;
  }

  getActiveTrackId(): string | null {
    return this.currentTrackId;
  }

  getCurrentObjectUrl(): string | null {
    return this.currentObjectUrl;
  }

  getCurrentTime(): number {
    const t = this.media.currentTime;
    return Number.isFinite(t) && t >= 0 ? t : 0;
  }

  getMeasuredFps(): number {
    return this.measuredFps;
  }

  isPlaying(): boolean {
    return !this.media.paused && !this.media.ended;
  }

  loadTrack(track: AudioTrack, resolvedBlob?: Blob | null): void {
    if (this.destroyed) return;

    this.persistNow();
    this.stopTrimSilenceMonitor();
    this.stopFpsProbe();
    this.measuredFps = 0;
    this.media.pause();
    this.destroyHls();
    this.revokeCurrentUrl();
    this.loopA = null;
    this.loopB = null;
    this.pausedAtMs = null;

    this.currentTrackId = track.id;
    this.currentTrackTitle = track.title;
    this.basePlaybackRate = track.playbackRate;

    if (track.sourceType === 'stream' && track.streamUrl) {
      this.currentSourceKind = 'stream';
      const url = track.streamUrl;
      const isHls = /\.m3u8(\?|$)/i.test(url) || track.mimeType.includes('mpegurl');
      if (isHls) {
        void this.attachHlsStream(url, track);
      } else {
        this.media.src = url;
        this.applyTrackLoadMetadata(track);
      }
      return;
    }

    const playable = resolvedBlob ?? track.blob ?? null;
    if (!playable) {
      this.currentSourceKind = null;
      this.callbacks.onError?.('Media file reference unavailable. Please re-import the file.');
      return;
    }

    this.currentSourceKind = 'blob';
    const objectUrl = URL.createObjectURL(playable);
    this.currentObjectUrl = objectUrl;
    this.media.src = objectUrl;
    this.applyTrackLoadMetadata(track);
  }

  private async attachHlsStream(url: string, track: AudioTrack): Promise<void> {
    try {
      const mod = await import('hls.js/dist/hls.light.min.js');
      const HlsCtor = ((mod as unknown as { default?: typeof Hls }).default ??
        (mod as unknown as typeof Hls));
      if (this.destroyed || this.currentTrackId !== track.id) return;

      if (HlsCtor && HlsCtor.isSupported()) {
        const hls = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: false,
        });
        this.hlsInstance = hls;
        hls.loadSource(url);
        hls.attachMedia(this.media);
        hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
          this.applyTrackLoadMetadata(track);
          this.callbacks.onTracksChanged?.();
        });
        hls.on(HlsCtor.Events.AUDIO_TRACKS_UPDATED, () => {
          this.callbacks.onTracksChanged?.();
        });
        hls.on(HlsCtor.Events.ERROR, (_ev: unknown, data: { fatal?: boolean; details?: string }) => {
          if (data?.fatal) {
            this.callbacks.onError?.(`Stream error: ${data.details || 'network failure'}`);
          }
        });
        return;
      }
    } catch {
      // Fallback to native HLS (e.g. Safari/Android native)
    }

    if (this.media.canPlayType('application/vnd.apple.mpegurl')) {
      this.media.src = url;
      this.applyTrackLoadMetadata(track);
    } else {
      this.callbacks.onError?.('HLS stream playback is not supported in this browser.');
    }
  }

  private applyTrackLoadMetadata(track: AudioTrack): void {
    this.media.playbackRate = track.playbackRate;
    this.enablePitchPreservation();

    const targetPos =
      track.sourceType === 'stream'
        ? 0
        : Math.max(
            0,
            Math.min(track.playbackPosition, track.durationSec || track.playbackPosition),
          );

    const applyResume = () => {
      try {
        if (targetPos > 0) {
          this.media.currentTime = targetPos;
        }
      } catch {
        // Ignore seek before metadata
      }
      this.callbacks.onTimeUpdate?.(targetPos);
      this.updateMediaSessionMetadata(track);
      this.updateMediaSessionPosition();
    };

    if (this.media.readyState >= 1) {
      applyResume();
    } else {
      this.media.addEventListener('loadedmetadata', applyResume, { once: true });
      this.callbacks.onTimeUpdate?.(targetPos);
      this.updateMediaSessionMetadata(track);
    }
  }

  unload(): void {
    this.persistNow();
    this.stopTrimSilenceMonitor();
    this.stopFpsProbe();
    this.media.pause();
    this.destroyHls();
    this.revokeCurrentUrl();
    this.currentSourceKind = null;
    this.currentTrackId = null;
    this.currentTrackTitle = '';
    this.loopA = null;
    this.loopB = null;
    this.pausedAtMs = null;
    try {
      this.media.removeAttribute('src');
      this.media.load();
    } catch {
      // Ignore in jsdom
    }
    this.setMediaSessionPlaybackState('none');
    void this.releaseWakeLock();
    this.callbacks.onPlayStateChange?.(false);
    this.callbacks.onTimeUpdate?.(0);
  }

  async play(nowMs = Date.now()): Promise<boolean> {
    if ((!this.currentObjectUrl && this.currentSourceKind !== 'stream') || this.destroyed) {
      return false;
    }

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
      await this.media.play();
      return true;
    } catch {
      this.callbacks.onPlayStateChange?.(false);
      return false;
    }
  }

  pause(): void {
    this.media.pause();
  }

  stop(): void {
    this.media.pause();
    this.seek(0);
    this.setMediaSessionPlaybackState('none');
  }

  seek(seconds: number): number {
    if (!this.currentObjectUrl && this.currentSourceKind !== 'stream') return 0;
    const duration = Number.isFinite(this.media.duration) ? this.media.duration : Infinity;
    const clamped = Math.max(0, Math.min(seconds, duration));
    try {
      this.media.currentTime = clamped;
    } catch {
      // Ignore
    }
    this.callbacks.onTimeUpdate?.(clamped);
    this.updateMediaSessionPosition();
    if (this.currentTrackId && this.currentSourceKind === 'blob') {
      this.lastPersistAtMs = Date.now();
      this.callbacks.onPersistPosition?.(this.currentTrackId, clamped);
    }
    return clamped;
  }

  seekBy(deltaSec: number): number {
    return this.seek(this.getCurrentTime() + deltaSec);
  }

  setPlaybackRate(rate: number): void {
    const safe = Math.max(0.25, Math.min(4, rate));
    this.basePlaybackRate = safe;
    if (!this.isTrimBoosting) {
      this.media.playbackRate = safe;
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
    this.applyCompressorState();
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(2, volume));
    this.applyGain();
    this.applyCompressorState();
  }

  setAudioDelayMs(delayMs: number): void {
    this.audioDelayMs = Math.max(0, Math.min(2000, delayMs));
    if (this.delayNode && this.audioCtx) {
      this.delayNode.delayTime.setValueAtTime(this.audioDelayMs / 1000, this.audioCtx.currentTime);
    }
  }

  setFadeMultiplier(multiplier: number): void {
    this.fadeMultiplier = Math.max(0, Math.min(1, multiplier));
    this.applyGain();
  }

  // Optimization #6: returns false when analyser inactive so Visualizer stops rAF cleanly
  sampleVisualizerData(frequencyOut: Uint8Array<ArrayBuffer>, timeOut: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode || !this.isPlaying()) return false;
    this.analyserNode.getByteFrequencyData(frequencyOut);
    this.analyserNode.getByteTimeDomainData(timeOut);
    return true;
  }

  getAnalyserBinCount(): number {
    return this.analyserNode?.frequencyBinCount ?? 64;
  }

  getAudioTracks(): MediaAudioTrackOption[] {
    if (this.hlsInstance && Array.isArray(this.hlsInstance.audioTracks)) {
      const current = this.hlsInstance.audioTrack;
      return this.hlsInstance.audioTracks.map((tr, i) => ({
        id: i,
        label: tr.name || `Audio ${i + 1}`,
        language: tr.lang || '',
        active: i === current,
      }));
    }

    const nativeList = (this.media as unknown as { audioTracks?: NativeAudioTrackList }).audioTracks;
    if (nativeList && nativeList.length > 0) {
      const result: MediaAudioTrackOption[] = [];
      for (let i = 0; i < nativeList.length; i++) {
        const tr = nativeList[i];
        result.push({
          id: tr.id || i,
          label: tr.label || `Track ${i + 1}`,
          language: tr.language || '',
          active: tr.enabled,
        });
      }
      return result;
    }
    return [];
  }

  selectAudioTrack(trackId: string | number): void {
    if (this.hlsInstance && typeof trackId === 'number') {
      this.hlsInstance.audioTrack = trackId;
      this.callbacks.onTracksChanged?.();
      return;
    }
    const nativeList = (this.media as unknown as { audioTracks?: NativeAudioTrackList }).audioTracks;
    if (nativeList) {
      for (let i = 0; i < nativeList.length; i++) {
        const tr = nativeList[i];
        tr.enabled = (tr.id || i) === trackId;
      }
      this.callbacks.onTracksChanged?.();
    }
  }

  getNativeTextTracks(): MediaTextTrackOption[] {
    const list = this.media.textTracks;
    if (!list || list.length === 0) return [];
    const out: MediaTextTrackOption[] = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      out.push({
        id: i,
        label: t.label || `Subtitle ${i + 1}`,
        language: t.language || '',
        active: t.mode === 'showing',
      });
    }
    return out;
  }

  selectNativeTextTrack(index: number | null): void {
    const list = this.media.textTracks;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      list[i].mode = index === i ? 'showing' : 'disabled';
    }
    this.callbacks.onTracksChanged?.();
  }

  async togglePictureInPicture(): Promise<'entered' | 'exited' | 'unsupported'> {
    if (typeof document === 'undefined') return 'unsupported';
    try {
      if (document.pictureInPictureElement === this.media) {
        await document.exitPictureInPicture();
        return 'exited';
      }
      if (
        document.pictureInPictureEnabled &&
        typeof this.media.requestPictureInPicture === 'function' &&
        this.media.videoWidth > 0
      ) {
        await this.media.requestPictureInPicture();
        return 'entered';
      }
    } catch {
      return 'unsupported';
    }
    return 'unsupported';
  }

  isRemotePlaybackAvailable(): boolean {
    const remote = (this.media as unknown as { remote?: RemotePlayback }).remote;
    return Boolean(remote && typeof remote.prompt === 'function');
  }

  async promptRemotePlayback(): Promise<boolean> {
    const remote = (this.media as unknown as { remote?: RemotePlayback }).remote;
    if (!remote || typeof remote.prompt !== 'function') return false;
    try {
      await remote.prompt();
      return true;
    } catch {
      return false;
    }
  }

  captureSnapshotBlob(): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (
        typeof document === 'undefined' ||
        this.media.videoWidth <= 0 ||
        this.media.videoHeight <= 0
      ) {
        resolve(null);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = this.media.videoWidth;
        canvas.height = this.media.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(this.media, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        resolve(null);
      }
    });
  }

  persistNow(): void {
    if (!this.currentTrackId || this.currentSourceKind !== 'blob') return;
    this.lastPersistAtMs = Date.now();
    this.callbacks.onPersistPosition?.(this.currentTrackId, this.getCurrentTime());
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unload();

    this.media.removeEventListener('timeupdate', this.handleTimeUpdate);
    this.media.removeEventListener('loadedmetadata', this.handleLoadedMetadata);
    this.media.removeEventListener('play', this.handlePlay);
    this.media.removeEventListener('pause', this.handlePause);
    this.media.removeEventListener('ended', this.handleEnded);
    this.media.removeEventListener('error', this.handleError);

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

  private destroyHls(): void {
    if (this.hlsInstance) {
      this.hlsInstance.destroy();
      this.hlsInstance = null;
    }
  }

  private enablePitchPreservation(): void {
    const el = this.media as HTMLMediaElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in el) el.preservesPitch = true;
    if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
  }

  private applyCompressorState(): void {
    if (!this.compressorNode) return;
    if (this.voiceBoostEnabled) {
      this.compressorNode.threshold.value = -24;
      this.compressorNode.knee.value = 18;
      this.compressorNode.ratio.value = 4.5;
      this.compressorNode.attack.value = 0.005;
      this.compressorNode.release.value = 0.16;
    } else if (this.masterVolume > 1.05) {
      // Soft safety limiter when 100%-200% boost is active
      this.compressorNode.threshold.value = -6;
      this.compressorNode.knee.value = 6;
      this.compressorNode.ratio.value = 12;
      this.compressorNode.attack.value = 0.003;
      this.compressorNode.release.value = 0.1;
    } else {
      this.compressorNode.threshold.value = 0;
      this.compressorNode.knee.value = 0;
      this.compressorNode.ratio.value = 1;
    }
  }

  private applyGain(): void {
    const effective = Math.max(0, Math.min(2, this.masterVolume * this.fadeMultiplier));
    if (this.gainNode) {
      this.gainNode.gain.value = effective;
      this.media.volume = 1;
    } else {
      this.media.volume = Math.min(1, effective);
    }
  }

  private startFpsProbe(): void {
    if (this.rvfHandle !== null) return;
    const vid = this.media as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: (now: number) => void) => number;
    };
    if (typeof vid.requestVideoFrameCallback !== 'function' || this.media.videoWidth <= 0) return;

    this.fpsFrameCount = 0;
    this.fpsLastCheckMs = performance.now();

    const tick = (now: number) => {
      if (!this.isPlaying() || this.destroyed) {
        this.rvfHandle = null;
        return;
      }
      this.fpsFrameCount += 1;
      const elapsed = now - this.fpsLastCheckMs;
      if (elapsed >= 1000) {
        this.measuredFps = Math.round((this.fpsFrameCount * 1000) / elapsed);
        this.fpsFrameCount = 0;
        this.fpsLastCheckMs = now;
      }
      this.rvfHandle = vid.requestVideoFrameCallback!(tick);
    };

    this.rvfHandle = vid.requestVideoFrameCallback(tick);
  }

  private stopFpsProbe(): void {
    const vid = this.media as HTMLVideoElement & {
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    if (this.rvfHandle !== null && typeof vid.cancelVideoFrameCallback === 'function') {
      vid.cancelVideoFrameCallback(this.rvfHandle);
    }
    this.rvfHandle = null;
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
          this.media.playbackRate = Math.min(4, this.basePlaybackRate * mult);
        }
      } else {
        this.silenceStartMs = null;
        if (this.isTrimBoosting) {
          this.isTrimBoosting = false;
          this.media.playbackRate = this.basePlaybackRate;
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
      this.media.playbackRate = this.basePlaybackRate;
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
      const source = ctx.createMediaElementSource(this.media);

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
      const delay = ctx.createDelay(2.0);
      delay.delayTime.value = this.audioDelayMs / 1000;

      // Optimization #6: low fftSize = 128 for minimal Android WebView CPU
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;

      source.connect(filters[0]);
      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(compressor);
      compressor.connect(gain);
      gain.connect(delay);
      delay.connect(analyser);
      analyser.connect(ctx.destination);

      this.audioCtx = ctx;
      this.sourceNode = source;
      this.eqFilters = filters;
      this.compressorNode = compressor;
      this.gainNode = gain;
      this.delayNode = delay;
      this.analyserNode = analyser;
      this.timeDomainSamples = new Uint8Array(new ArrayBuffer(analyser.fftSize));

      this.applyCompressorState();
      this.applyGain();
      if (this.trimSilenceMode !== 'off' && this.isPlaying()) {
        this.startTrimSilenceMonitor();
      }
    } catch {
      // Fallback to standard HTMLMediaElement output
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
      this.stop();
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
    const duration = this.media.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const position = Math.max(0, Math.min(this.getCurrentTime(), duration));
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.media.playbackRate || 1,
        position,
      });
    } catch {
      // Ignore
    }
  }
}
