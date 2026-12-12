# Tapetomy

Lightweight, offline-first cross-platform Audio & Video Media Player for Android (Capacitor 8) and the Web (`com.tapetomy.player`), styled with a clean Mid-Century Modern 1950s ("Braun Ivory & Walnut") interface.

## Core Architecture & Libraries

- **UI & Reactive State:** Preact 10, `@preact/signals`, TypeScript (strict), Tailwind CSS v4, Radix UI (`dialog`, `popover`, `slider`, `switch`, `tabs`), and `lucide-preact`.
- **Media Engine (`src/audio/playerEngine.ts`):** Unified `<video playsInline>` element routed through a Web Audio DSP chain (`5-band BiquadFilter EQ` → `DynamicsCompressorNode` soft limiter / Voice Boost → `GainNode` `0%–200%` → `DelayNode` `0–2000ms` audio sync → `AnalyserNode` `fftSize=128` for visualizer & silence trimming).
- **Network Streaming (`hls.js/dist/hls.light.min.js`):** Dynamically lazy-loaded HLS Light build for `.m3u8` adaptive streams alongside HTTP/HTTPS direct URLs and `RemotePlayback` casting.
- **Worker Metadata & Zero-OOM Storage (`src/audio/metadata.worker.ts`, `src/audio/runtimeMedia.ts`, `src/db/`):** `music-metadata` (ESM) + `OffscreenCanvas` cover compression (`<= 400×400` WebP/JPEG) run in a dedicated Web Worker. Video files and large blobs stay in session RAM / `FileSystemFileHandle` rather than copying huge blobs into `IndexedDB` (`tapetomy-db` v2).
- **Video Pipeline (`src/components/VideoStage.tsx`, `src/components/SeekTimelineBar.tsx`):** GPU-accelerated CSS filters (`brightness`, `contrast`, `saturate`, `hue-rotate`), lazy SVG `<feComponentTransfer>` Gamma filter (attached only when `gamma !== 1.0`), Rotate/Flip, Aspect Ratio & Zoom (`fit`, `16:9`, `4:3`, `21:9`, `fill`, `zoom`), optional Deinterlacing, Picture-in-Picture, Fullscreen auto-hiding OSD, PNG original-resolution Snapshots, low-res `160px` throttled thumbnail hover preview, and `.srt` / `.ass` / `.vtt` subtitle parser with customization & delay sync.
- **Playlists & Library (`src/utils/playlistFormats.ts`, `src/components/LibraryView.tsx`):** `.m3u` / `.pls` import & export, playlist track reordering, auto-grouping (`Artist`, `Album`, `Genre`, `Year`, `Folder`), ID3/metadata editor, chapter navigation, timestamp bookmarks, and `.md`/`.txt`/`.json` export.

## Project Structure

```text
tapetomy/
├── public/                 # Offline DM Sans & IBM Plex Mono .woff2 fonts, PWA icons
├── src/
│   ├── audio/              # playerEngine.ts, metadata.worker.ts, metadata.ts, runtimeMedia.ts, subtitleParser.ts, lrcParser.ts
│   ├── components/         # VideoStage.tsx, AudioVisualizer.tsx, SeekTimelineBar.tsx, WaveSurferBar.tsx, LibraryView.tsx, NowPlayingPanel.tsx, PlayerBar.tsx, Sidebar.tsx, TagEditorModal.tsx, CodecInspectorModal.tsx, StreamDialog.tsx, SettingsModal.tsx
│   ├── db/                 # schema.ts (tapetomy-db v2), repository.ts
│   ├── i18n/               # Signal-based ID/EN dictionaries
│   ├── platform/           # Capacitor 8 StatusBar/Keyboard & Workbox PWA bridge
│   ├── state/              # Global signals & playback/library actions
│   ├── styles/             # theme.css (1950s Ivory & Walnut Light/Dark tokens)
│   ├── types/              # Domain TypeScript contracts
│   └── utils/              # formatters.ts, playlistFormats.ts
├── tests/                  # Vitest suite (storage, audio, parsers, formatters, i18n)
└── android/                # Capacitor 8 Android APK project
```

## Platform Notes (WebView / Android APK)

Because Tapetomy targets Capacitor 8 Android WebView and standard browsers without bundling a native `libmpv`/`FFmpeg` binary, raw socket protocols (`RTSP`, `SMB`, `DLNA`) and OS-level Always-on-Top windows outside Picture-in-Picture are unavailable unless paired with a custom native Android/Electron bridge.

## Development & Build

```bash
npm install
npm run dev         # Start Vite dev server
npm run typecheck   # Strict TypeScript check
npm test            # Run Vitest unit tests
npm run build       # Typecheck + production PWA bundle (dist/)
npm run cap:sync    # Build web bundle and sync Capacitor Android (android/)
```

## License

GNU General Public License v3.0 — Copyright (C) 2026 Yusar Brian Sadella. See [LICENSE](./LICENSE).
