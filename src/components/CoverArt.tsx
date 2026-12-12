export interface SleevePalette {
  bg: string;
  shapeA: string;
  shapeB: string;
  ink: string;
  accent: string;
}

const RISO_PALETTES: readonly SleevePalette[] = [
  // 1. Warm cobalt & ochre paper
  {
    bg: '#E8DEC8',
    shapeA: '#2B4C7E',
    shapeB: '#D99B38',
    ink: '#1B1917',
    accent: '#C94A2A',
  },
  // 2. Vermilion & olive cutout
  {
    bg: '#ECE3D3',
    shapeA: '#C94A2A',
    shapeB: '#5B6B46',
    ink: '#1B1917',
    accent: '#D99B38',
  },
  // 3. Pine & apricot
  {
    bg: '#E3DFD3',
    shapeA: '#2F5249',
    shapeB: '#E07A5F',
    ink: '#1B1917',
    accent: '#F2CC8F',
  },
  // 4. Umber & mustard
  {
    bg: '#EFE6D5',
    shapeA: '#6E473B',
    shapeB: '#D8A24A',
    ink: '#1B1917',
    accent: '#2B4C7E',
  },
  // 5. Terracotta & slate-blue
  {
    bg: '#E7E0D6',
    shapeA: '#B85038',
    shapeB: '#4A6274',
    ink: '#1B1917',
    accent: '#E2B45A',
  },
  // 6. Espresso & sage
  {
    bg: '#EAE4D8',
    shapeA: '#2D2926',
    shapeB: '#738C74',
    ink: '#1B1917',
    accent: '#C94A2A',
  },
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
  const idx = hashSeed(seed || 'tapetomy') % RISO_PALETTES.length;
  return RISO_PALETTES[idx];
}

export function getPlaylistDotColor(name: string): string {
  return getSleevePalette(name).shapeA;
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
  variant = 'default',
  caption,
  className = '',
}: {
  title: string;
  artworkDataUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'full';
  variant?: 'default' | 'polaroid';
  caption?: string;
  className?: string;
}) {
  const dims =
    size === 'xs'
      ? 'w-9 h-9 rounded-md'
      : size === 'sm'
        ? 'w-11 h-11 rounded-md'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : size === 'lg'
            ? 'w-52 h-52 sm:w-56 sm:h-56 md:w-48 md:h-48 rounded-md'
            : 'w-full aspect-square rounded-md';

  const hash = hashSeed(title || 'tapetomy');
  const palette = getSleevePalette(title);
  const monogram = getMonogram(title);
  const layoutVariant = hash % 3;

  const innerContent = artworkDataUrl ? (
    <div
      class={`${dims} overflow-hidden border border-[var(--tp-border)] bg-[var(--tp-surface-muted)] shrink-0 ${variant === 'default' ? className : ''}`}
    >
      <img src={artworkDataUrl} alt={title} class="w-full h-full object-cover block" />
    </div>
  ) : (
    <div
      class={`${dims} overflow-hidden border border-[var(--tp-border)] shrink-0 select-none relative ${variant === 'default' ? className : ''}`}
      style={{ backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" class="w-full h-full block" preserveAspectRatio="xMidYMid slice">
        <rect width="120" height="120" fill={palette.bg} />

        {/* Halftone paper dots */}
        <g fill={palette.ink} opacity="0.14">
          <circle cx="16" cy="18" r="1.5" />
          <circle cx="26" cy="18" r="1.5" />
          <circle cx="36" cy="18" r="1.5" />
          <circle cx="16" cy="28" r="1.5" />
          <circle cx="26" cy="28" r="1.5" />
          <circle cx="36" cy="28" r="1.5" />
          <circle cx="88" cy="92" r="1.5" />
          <circle cx="98" cy="92" r="1.5" />
          <circle cx="88" cy="102" r="1.5" />
          <circle cx="98" cy="102" r="1.5" />
        </g>

        {layoutVariant === 0 && (
          <>
            {/* Angled paper cutout block */}
            <polygon points="-8,52 128,24 128,128 -8,128" fill={palette.shapeA} opacity="0.92" />
            {/* Quarter-record arc */}
            <path d="M120 10C75 10 38 47 38 92H120V10Z" fill={palette.shapeB} opacity="0.9" />
            <circle cx="92" cy="76" r="14" fill={palette.bg} />
            <circle cx="92" cy="76" r="4.5" fill={palette.ink} />
          </>
        )}

        {layoutVariant === 1 && (
          <>
            {/* Layered geometric strip + circle cutout */}
            <rect
              x="12"
              y="-10"
              width="58"
              height="136"
              transform="rotate(-8 41 58)"
              fill={palette.shapeB}
              opacity="0.92"
            />
            <circle cx="84" cy="78" r="44" fill={palette.shapeA} opacity="0.94" />
            <circle cx="84" cy="78" r="11" fill={palette.bg} />
            <rect x="16" y="88" width="42" height="10" rx="2" fill={palette.accent} />
          </>
        )}

        {layoutVariant === 2 && (
          <>
            {/* Diagonal collage slice + disc notch */}
            <polygon points="0,0 96,0 56,120 0,120" fill={palette.shapeA} opacity="0.92" />
            <circle cx="88" cy="38" r="30" fill={palette.shapeB} opacity="0.92" />
            <circle cx="88" cy="38" r="8" fill={palette.bg} />
            <polygon points="74,98 108,82 108,112" fill={palette.accent} />
          </>
        )}

        {/* Thin print registration crosshair */}
        <g stroke={palette.ink} strokeWidth="0.9" opacity="0.45">
          <line x1="94" y1="14" x2="106" y2="14" />
          <line x1="100" y1="8" x2="100" y2="20" />
          <circle cx="100" cy="14" r="3.5" fill="none" />
        </g>

        {/* Monogram label on larger sleeves */}
        {(size === 'lg' || size === 'full' || size === 'md') && (
          <g>
            <rect x="10" y="10" width="34" height="20" rx="3" fill="#FBF8F2" opacity="0.92" />
            <text
              x="27"
              y="24"
              textAnchor="middle"
              fill="#1B1917"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="'Bricolage Grotesque', 'DM Sans', sans-serif"
              letterSpacing="-0.4"
            >
              {monogram}
            </text>
          </g>
        )}
      </svg>
    </div>
  );

  if (variant === 'polaroid') {
    return (
      <div class={`tp-polaroid inline-flex flex-col items-stretch ${className}`}>
        {innerContent}
        {caption && (
          <p class="tp-mono text-[10px] text-[var(--tp-ink-muted)] mt-2 px-0.5 truncate text-center max-w-[13rem]">
            {caption}
          </p>
        )}
      </div>
    );
  }

  return innerContent;
}
