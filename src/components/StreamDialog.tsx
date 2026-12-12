import { Radio } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { addStreamUrlAction, streamDialogOpenSignal } from '../state/store';
import { Dialog } from './ui/Dialog';

export function StreamDialog() {
  const isOpen = streamDialogOpenSignal.value;
  const dict = t.value;

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'video' | 'audio'>('video');

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const added = await addStreamUrlAction({
      url,
      title,
      mediaKind: kind,
    });
    if (added) {
      setUrl('');
      setTitle('');
      streamDialogOpenSignal.value = false;
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        streamDialogOpenSignal.value = open;
      }}
      title={dict.stream.title}
      closeLabel={dict.app.close}
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-4">
        <div>
          <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
            {dict.stream.urlLabel}
          </label>
          <input
            type="url"
            required
            value={url}
            placeholder={dict.stream.urlPlaceholder}
            onInput={(e) => setUrl((e.currentTarget as HTMLInputElement).value)}
            class="w-full px-3 py-2 text-xs tp-mono rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
          />
        </div>

        <div>
          <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
            {dict.stream.titleLabel}
          </label>
          <input
            type="text"
            value={title}
            placeholder={dict.stream.titlePlaceholder}
            onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)}
            class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
          />
        </div>

        <div>
          <p class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] mb-1.5">
            {dict.stream.kindLabel}
          </p>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-active={kind === 'video' ? 'true' : 'false'}
              onClick={() => setKind('video')}
              class="tp-btn py-2 text-xs"
            >
              {dict.stream.kindAuto}
            </button>
            <button
              type="button"
              data-active={kind === 'audio' ? 'true' : 'false'}
              onClick={() => setKind('audio')}
              class="tp-btn py-2 text-xs"
            >
              {dict.stream.kindAudio}
            </button>
          </div>
        </div>

        <p class="text-[11px] text-[var(--tp-ink-muted)] leading-relaxed rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 p-2.5">
          {dict.stream.note}
        </p>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              streamDialogOpenSignal.value = false;
            }}
            class="tp-btn px-4 py-2 text-xs"
          >
            {dict.app.cancel}
          </button>
          <button type="submit" class="tp-btn-primary px-4 py-2 text-xs">
            <Radio size={13} />
            <span>{dict.stream.playStream}</span>
          </button>
        </div>
      </form>
    </Dialog>
  );
}
