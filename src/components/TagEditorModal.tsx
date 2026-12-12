import { ImagePlus, Trash2 } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import {
  showToast,
  tagEditorTrackIdSignal,
  tracksByIdSignal,
  updateTrackMetadataAction,
} from '../state/store';
import { CoverArt } from './CoverArt';
import { Dialog } from './ui/Dialog';

async function compressImageFileToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/webp', 0.84);
        resolve(dataUrl.startsWith('data:image/webp') ? dataUrl : canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export function TagEditorModal() {
  const trackId = tagEditorTrackIdSignal.value;
  const track = trackId ? tracksByIdSignal.value.get(trackId) ?? null : null;
  const dict = t.value;

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [year, setYear] = useState('');
  const [artwork, setArtwork] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album);
    setGenre(track.genre || '');
    setYear(track.year ? String(track.year) : '');
    setArtwork(track.artworkDataUrl);
  }, [track?.id]);

  const handleCoverPick = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file);
    if (compressed) setArtwork(compressed);
    input.value = '';
  };

  const handleSave = async (e: Event) => {
    e.preventDefault();
    if (!track) return;
    const parsedYear = Number(year.trim());
    await updateTrackMetadataAction(track.id, {
      title: title.trim() || track.title,
      artist: artist.trim(),
      album: album.trim(),
      genre: genre.trim(),
      year: year.trim() && Number.isFinite(parsedYear) && parsedYear > 0 ? Math.round(parsedYear) : null,
      artworkDataUrl: artwork,
    });
    tagEditorTrackIdSignal.value = null;
    showToast(dict.tagEditor.saved);
  };

  return (
    <Dialog
      open={Boolean(track)}
      onOpenChange={(open) => {
        if (!open) tagEditorTrackIdSignal.value = null;
      }}
      title={dict.tagEditor.title}
      closeLabel={dict.app.close}
    >
      {track && (
        <form onSubmit={(e) => void handleSave(e)} class="space-y-4">
          <div class="flex items-center gap-4">
            <CoverArt
              title={title || track.title}
              artworkDataUrl={artwork}
              size="md"
              mediaKind={track.mediaKind}
            />
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleCoverPick(e)}
              class="hidden"
            />
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                class="tp-btn px-3 py-1.5 text-xs"
              >
                <ImagePlus size={13} />
                <span>{dict.tagEditor.changeCover}</span>
              </button>
              {artwork && (
                <button
                  type="button"
                  onClick={() => setArtwork(null)}
                  class="tp-btn px-2.5 py-1.5 text-xs text-[var(--tp-danger)]"
                >
                  <Trash2 size={13} />
                  <span>{dict.tagEditor.removeCover}</span>
                </button>
              )}
            </div>
          </div>

          <div class="space-y-3">
            <div>
              <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
                {dict.tagEditor.fieldTitle}
              </label>
              <input
                type="text"
                value={title}
                onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)}
                class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
                  {dict.tagEditor.fieldArtist}
                </label>
                <input
                  type="text"
                  value={artist}
                  onInput={(e) => setArtist((e.currentTarget as HTMLInputElement).value)}
                  class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
                />
              </div>

              <div>
                <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
                  {dict.tagEditor.fieldAlbum}
                </label>
                <input
                  type="text"
                  value={album}
                  onInput={(e) => setAlbum((e.currentTarget as HTMLInputElement).value)}
                  class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
                  {dict.tagEditor.fieldGenre}
                </label>
                <input
                  type="text"
                  value={genre}
                  onInput={(e) => setGenre((e.currentTarget as HTMLInputElement).value)}
                  class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
                />
              </div>

              <div>
                <label class="tp-mono text-[11px] uppercase tracking-wider text-[var(--tp-ink-muted)] block mb-1">
                  {dict.tagEditor.fieldYear}
                </label>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={year}
                  onInput={(e) => setYear((e.currentTarget as HTMLInputElement).value)}
                  class="w-full px-3 py-2 text-xs tp-mono rounded-lg border border-[var(--tp-border)] bg-[var(--tp-surface-muted)]/50 text-[var(--tp-ink)] focus:outline-none focus:border-[var(--tp-accent)]"
                />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                tagEditorTrackIdSignal.value = null;
              }}
              class="tp-btn px-4 py-2 text-xs"
            >
              {dict.app.cancel}
            </button>
            <button type="submit" class="tp-btn-primary px-4 py-2 text-xs">
              {dict.app.save}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
