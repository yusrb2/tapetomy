import { Music } from 'lucide-preact';

export function CoverArt({
  title,
  artworkDataUrl,
  size = 'md',
}: {
  title: string;
  artworkDataUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'xs'
      ? 'w-9 h-9 rounded-md'
      : size === 'sm'
        ? 'w-11 h-11 rounded-lg'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : 'w-44 h-44 sm:w-52 sm:h-52 rounded-xl';

  if (artworkDataUrl) {
    return (
      <div
        class={`${dims} overflow-hidden border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] shrink-0`}
      >
        <img src={artworkDataUrl} alt={title} class="w-full h-full object-cover" />
      </div>
    );
  }

  const iconSize = size === 'lg' ? 48 : size === 'xs' ? 16 : 20;

  return (
    <div
      class={`${dims} border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] text-[var(--tp-ink-muted)] flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Music size={iconSize} strokeWidth={1.75} />
    </div>
  );
}
