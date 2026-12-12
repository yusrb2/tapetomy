export interface SleevePalette {
  bg: string;
  primary: string;
  secondary: string;
  ink: string;
}

const RETRO_PALETTES: readonly SleevePalette[] = [
  { bg: '#EFE7D8', primary: '#D14D28', secondary: '#2E6F68', ink: '#1D1B18' },
  { bg: '#E9E2D3', primary: '#2B4C7E', secondary: '#D99B38', ink: '#1D1B18' },
  { bg: '#ECE4D7', primary: '#2E6F68', secondary: '#D14D28', ink: '#1D1B18' },
  { bg: '#F1E9DA', primary: '#7C4D3A', secondary: '#D8A24A', ink: '#1D1B18' },
  { bg: '#E7E0D4', primary: '#3A4A5A', secondary: '#E07A5F', ink: '#1D1B18' },
];

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getSleevePalette(seed: string): SleevePalette {
  const idx = hashSeed(seed || 'tapetomy') % RETRO_PALETTES.length;
  return RETRO_PALETTES[idx];
}

export function getPlaylistDotColor(name: string): string {
  return getSleevePalette(name).primary;
}

function getMonogram(title: string): string {
  const cleaned = title
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return 'TP';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function CoverArt({
  title,
  artworkDataUrl,
  size = 'md',
  className = '',
  mediaKind = 'audio',
}: {
  title: string;
  artworkDataUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'full';
  className?: string;
  mediaKind?: 'audio' | 'video';
}) {
  const dims =
    size === 'xs'
      ? 'w-9 h-9 rounded-md'
      : size === 'sm'
        ? 'w-11 h-11 rounded-lg'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : size === 'lg'
            ? 'w-48 h-48 sm:w-52 sm:h-52 rounded-xl'
            : 'w-full aspect-square rounded-lg';

  if (artworkDataUrl) {
    return (
      <div
        class={`${dims} overflow-hidden border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] shrink-0 ${className}`}
      >
        <img src={artworkDataUrl} alt={title} class="w-full h-full object-cover block" />
      </div>
    );
  }

  const palette = getSleevePalette(title);
  const monogram = getMonogram(title);
  const variant = hashSeed(title || 'tapetomy') % 2;

  return (
    <div
      class={`${dims} overflow-hidden border border-[var(--tp-border)] shrink-0 select-none ${className}`}
      style={{ backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" class="w-full h-full block" preserveAspectRatio="xMidYMid slice">
        <rect width="120" height="120" fill={palette.bg} />

        {mediaKind === 'video' ? (
          <>
            {/* Mid-Century 1950s Cinema Frame */}
            <rect x="10" y="22" width="100" height="76" rx="8" fill={palette.ink} />
            <rect x="18" y="30" width="84" height="60" rx="4" fill={palette.secondary} />
            <circle cx="84" cy="46" r="10" fill={palette.primary} />
            <path d="M52 46L74 60L52 74V46Z" fill="#FCFBF8" />
          </>
        ) : variant === 0 ? (
          <>
            {/* Braun Concentric Vinyl Disc */}
            <circle cx="72" cy="70" r="46" fill={palette.ink} />
            <circle cx="72" cy="70" r="34" fill="none" stroke="#35312B" strokeWidth="1.5" />
            <circle cx="72" cy="70" r="22" fill={palette.primary} />
            <circle cx="72" cy="70" r="6" fill={palette.bg} />
            <rect x="12" y="14" width="38" height="10" rx="5" fill={palette.secondary} />
          </>
        ) : (
          <>
            {/* Swiss-Modernist 50s Geometric Split */}
            <rect x="0" y="64" width="120" height="56" fill={palette.primary} />
            <circle cx="84" cy="44" r="24" fill={palette.secondary} />
            <rect x="12" y="16" width="26" height="4" rx="2" fill={palette.ink} opacity="0.55" />
            <rect x="12" y="25" width="18" height="4" rx="2" fill={palette.ink} opacity="0.35" />
          </>
        )}

        {(size === 'lg' || size === 'full' || size === 'md') && (
          <g>
            <rect x="10" y="90" width="32" height="18" rx="4" fill="#FCFBF8" opacity="0.94" />
            <text
              x="26"
              y="103"
              textAnchor="middle"
              fill="#1D1B18"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="'IBM Plex Mono', monospace"
            >
              {monogram}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
