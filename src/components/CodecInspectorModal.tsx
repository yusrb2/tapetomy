import { t } from '../i18n';
import {
  activeTrackSignal,
  codecInspectorOpenSignal,
  getPlayerEngine,
  preferencesSignal,
} from '../state/store';
import { formatBitrateKbps, formatDuration, formatFileSizeMB } from '../utils/formatters';
import { Dialog } from './ui/Dialog';

export function CodecInspectorModal() {
  const isOpen = codecInspectorOpenSignal.value;
  const track = activeTrackSignal.value;
  const dict = t.value;
  const prefs = preferencesSignal.value;
  const engine = getPlayerEngine();
  const vidEl = engine.getMediaElement();
  const liveFps = engine.getMeasuredFps();

  const videoWidth = track?.videoWidth || vidEl.videoWidth || 0;
  const videoHeight = track?.videoHeight || vidEl.videoHeight || 0;

  const rows: Array<{ label: string; value: string }> = track
    ? [
        { label: dict.inspector.kind, value: track.mediaKind.toUpperCase() },
        { label: dict.inspector.source, value: track.sourceType === 'stream' ? track.streamUrl || 'Stream' : 'Local File' },
        { label: dict.inspector.container, value: track.mimeType || '—' },
        { label: dict.inspector.videoCodec, value: track.videoCodec || (track.mediaKind === 'video' ? track.codec || 'Browser Native' : '—') },
        { label: dict.inspector.audioCodec, value: track.audioCodec || track.codec || '—' },
        { label: dict.inspector.resolution, value: videoWidth > 0 && videoHeight > 0 ? `${videoWidth} × ${videoHeight}` : '—' },
        { label: dict.inspector.fps, value: liveFps > 0 ? `${liveFps} fps` : track.fps ? `${track.fps} fps` : '—' },
        { label: dict.inspector.bitrate, value: formatBitrateKbps(track.bitrate) || '—' },
        { label: dict.inspector.sampleRate, value: track.sampleRate > 0 ? `${track.sampleRate} Hz` : '—' },
        { label: dict.inspector.duration, value: formatDuration(track.durationSec) },
        { label: dict.inspector.fileSize, value: track.fileSize > 0 ? formatFileSizeMB(track.fileSize) : '—' },
        { label: dict.inspector.folder, value: track.folderPath || '—' },
        {
          label: dict.inspector.hwDecode,
          value:
            prefs.videoAdjustments.hwAccelHint && !prefs.videoAdjustments.deinterlace
              ? dict.videoFx.hwAccelActive
              : dict.videoFx.hwAccelCanvas,
        },
      ]
    : [];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        codecInspectorOpenSignal.value = open;
      }}
      title={dict.inspector.title}
      closeLabel={dict.app.close}
    >
      {track ? (
        <div class="divide-y divide-[var(--tp-border)] border border-[var(--tp-border)] rounded-xl bg-[var(--tp-surface-muted)]/35 overflow-hidden">
          {rows.map((row) => (
            <div key={row.label} class="px-3.5 py-2 flex items-center justify-between gap-4 text-xs">
              <span class="text-[var(--tp-ink-muted)] shrink-0">{row.label}</span>
              <span class="tp-mono text-right truncate font-medium">{row.value}</span>
            </div>
          ))}
        </div>
      ) : (
        <p class="text-xs text-[var(--tp-ink-muted)] py-6 text-center">{dict.player.noTrack}</p>
      )}
    </Dialog>
  );
}
