# Tapetomy

Offline-first local audio, podcast, and audiobook player for Android and the web (`com.tapetomy.player`).

## Features

- **Library & Playlists:** Import individual files or entire folders (`MP3`, `M4A`, `OGG`, `OPUS`, `FLAC`, `WAV`), search and sort tracks, mark favorites, resume from **Continue Listening**, and organize custom playlists locally in `IndexedDB`.
- **Metadata & Waveform Scrubbing:** Extracts embedded tags and cover art via `music-metadata` and renders interactive audio waveforms via `WaveSurfer.js`.
- **Playback & Queue Tools:** Shuffle, Repeat (`Off` / `All` / `One`), Play Next, Add to Queue, **Smart Auto-Rewind** after pausing, **A–B Loop**, customizable skip intervals, variable speed (`0.5x–3.0x`), **Sleep Timer** (`+5 min` extend & smooth fade-out), Media Session lock-screen controls, and Screen `WakeLock`.
- **Audio Processing:** **5-Band Graphic Equalizer** (`60 Hz`, `230 Hz`, `910 Hz`, `3.6 kHz`, `14 kHz`) with presets (`Normal`, `Podcast`, `Bass Boost`, `Vocal`, `Acoustic`, `Late Night`), **Trim Silence** (`Off` / `Mild` / `Strong`), and **Voice Boost** (`DynamicsCompressorNode`).
- **Synced `.lrc` Lyrics & Timestamp Notes:** Attach `.lrc` files for auto-highlighted, click-to-seek lyrics or transcripts, pin timestamp bookmarks with inline notes, and export `.md`, `.txt`, or `.json` backups.
- **Offline PWA & Bilingual (`ID / EN`):** Built with Radix UI primitives, bundled offline `Inter` fonts, and Light / Dark / System themes.

## Keyboard Shortcuts (Desktop)

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `ArrowLeft` / `ArrowRight` | Skip back / forward |
| `B` | Pin timestamp bookmark |
| `L` | Cycle A–B Loop (`Set A` → `Set B` → `Clear`) |
| `S` | Toggle Shuffle |
| `R` | Cycle Repeat (`Off` → `All` → `One`) |
| `M` | Mute / Unmute |
| `[` / `]` | Decrease / Increase playback speed |

## Development & Build

```bash
npm install
npm run dev         # Start Vite dev server
npm run typecheck   # TypeScript check
npm test            # Run Vitest unit tests
npm run build       # Typecheck + production PWA bundle (dist/)
npm run cap:sync    # Build web bundle and sync Capacitor Android (android/)
```

## License

GNU General Public License v3.0 — Copyright (C) 2026 Yusar Brian Sadella. See [LICENSE](./LICENSE).
