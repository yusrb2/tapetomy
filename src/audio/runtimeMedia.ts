import type { AudioTrack } from '../types/domain';

interface PermissionCapableHandle extends FileSystemFileHandle {
  queryPermission?: (descriptor: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

// In-memory runtime cache for active session files (prevents storing giant video Blobs in IndexedDB)
const runtimeBlobs = new Map<string, Blob>();

export function registerRuntimeMediaBlob(trackId: string, blob: Blob): void {
  runtimeBlobs.set(trackId, blob);
}

export function unregisterRuntimeMediaBlob(trackId: string): void {
  runtimeBlobs.delete(trackId);
}

export function hasRuntimeMediaBlob(trackId: string): boolean {
  return runtimeBlobs.has(trackId);
}

export async function resolvePlayableBlob(track: AudioTrack): Promise<Blob | null> {
  const mem = runtimeBlobs.get(track.id);
  if (mem) return mem;

  if (track.blob) return track.blob;

  const handle = track.fileHandle as PermissionCapableHandle | null | undefined;
  if (handle) {
    try {
      if (typeof handle.queryPermission === 'function') {
        const perm = await handle.queryPermission({ mode: 'read' });
        if (perm === 'granted') {
          const file = await handle.getFile();
          runtimeBlobs.set(track.id, file);
          return file;
        }
        if (typeof handle.requestPermission === 'function') {
          const req = await handle.requestPermission({ mode: 'read' });
          if (req === 'granted') {
            const file = await handle.getFile();
            runtimeBlobs.set(track.id, file);
            return file;
          }
        }
      } else {
        const file = await handle.getFile();
        runtimeBlobs.set(track.id, file);
        return file;
      }
    } catch {
      return null;
    }
  }

  return null;
}
