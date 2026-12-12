import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetDbForTests } from '../src/db/schema';
import {
  DEFAULT_PREFERENCES,
  EQ_PRESETS,
  addBookmark,
  addTrack,
  addTrackToPlaylist,
  createPlaylist,
  deleteBookmark,
  deletePlaylist,
  exportBackupData,
  getAllBookmarks,
  getAllPlaylists,
  getAllTracks,
  getBookmarksByTrack,
  getPreferences,
  getTrack,
  importBackupJson,
  removeTrack,
  removeTrackFromPlaylist,
  renamePlaylist,
  reorderPlaylistTracks,
  savePreferences,
  serializeBackupJson,
  setPreference,
  updateBookmarkNote,
  updateTrack,
} from '../src/db/repository';

function makeAudioBlob(label: string): Blob {
  return new Blob([`mock-audio-${label}`], { type: 'audio/mpeg' });
}

describe('IndexedDB library, playlists, bookmarks & preferences repository', () => {
  beforeEach(async () => {
    await resetDbForTests(true);
  });

  afterEach(async () => {
    await resetDbForTests(true);
  });

  it('stores unlimited tracks, persists favorites/playback position, and supports playlists', async () => {
    const t1 = await addTrack({
      title: 'Episode 01',
      artist: 'Host A',
      durationSec: 1200,
      fileSize: 5_000_000,
      mimeType: 'audio/mpeg',
      codec: 'MPEG 1 Layer 3',
      bitrate: 192000,
      peaks: [0.3, 0.7],
      blob: makeAudioBlob('1'),
    });
    const t2 = await addTrack({
      title: 'Episode 02',
      durationSec: 1800,
      fileSize: 6_000_000,
      mimeType: 'audio/mpeg',
      peaks: [0.4, 0.8],
      blob: makeAudioBlob('2'),
    });

    await updateTrack(t1.id, { playbackPosition: 320, playbackRate: 1.5, favorite: true });
    const fetched = await getTrack(t1.id);
    expect(fetched?.playbackPosition).toBe(320);
    expect(fetched?.playbackRate).toBe(1.5);
    expect(fetched?.favorite).toBe(true);

    const pl = await createPlaylist('Commute Mix', [t1.id]);
    await addTrackToPlaylist(pl.id, t2.id);
    await renamePlaylist(pl.id, 'Morning Commute');

    const playlists = await getAllPlaylists();
    expect(playlists).toHaveLength(1);
    expect(playlists[0].name).toBe('Morning Commute');
    expect(playlists[0].trackIds).toEqual([t1.id, t2.id]);

    await removeTrackFromPlaylist(pl.id, t1.id);
    const updatedPlaylists = await getAllPlaylists();
    expect(updatedPlaylists[0].trackIds).toEqual([t2.id]);

    await deletePlaylist(pl.id);
    expect(await getAllPlaylists()).toHaveLength(0);
    expect(await getAllTracks()).toHaveLength(2);
  });

  it('removes a track and cascades cleanup across bookmarks and playlists', async () => {
    const tA = await addTrack({
      title: 'Track A',
      durationSec: 500,
      fileSize: 1_000_000,
      mimeType: 'audio/mpeg',
      peaks: [0.3],
      blob: makeAudioBlob('A'),
    });
    const tB = await addTrack({
      title: 'Track B',
      durationSec: 700,
      fileSize: 1_500_000,
      mimeType: 'audio/mpeg',
      peaks: [0.4],
      blob: makeAudioBlob('B'),
    });

    const pl = await createPlaylist('Study', [tA.id, tB.id]);

    await addBookmark({
      trackId: tA.id,
      trackTitle: 'Track A',
      timestampSec: 120,
      note: 'Key insight A1',
    });
    await addBookmark({
      trackId: tA.id,
      trackTitle: 'Track A',
      timestampSec: 45,
      note: 'Intro A0',
    });
    await addBookmark({
      trackId: tB.id,
      trackTitle: 'Track B',
      timestampSec: 300,
      note: 'Keep B intact',
    });

    const aBookmarks = await getBookmarksByTrack(tA.id);
    expect(aBookmarks.map((b) => b.timestampSec)).toEqual([45, 120]);

    const result = await removeTrack(tA.id);
    expect(result.removedBookmarksCount).toBe(2);

    expect(await getTrack(tA.id)).toBeNull();
    expect(await getBookmarksByTrack(tA.id)).toHaveLength(0);

    const playlists = await getAllPlaylists();
    expect(playlists.find((p) => p.id === pl.id)?.trackIds).toEqual([tB.id]);

    const bBookmarks = await getBookmarksByTrack(tB.id);
    expect(bBookmarks).toHaveLength(1);
    expect(bBookmarks[0].note).toBe('Keep B intact');
  });

  it('supports bookmark edit/delete and DSP/playback preferences + JSON backup roundtrip', async () => {
    const t1 = await addTrack({
      title: 'Systems Talk',
      durationSec: 900,
      fileSize: 1_000_000,
      mimeType: 'audio/mpeg',
      peaks: [0.5],
      blob: makeAudioBlob('S'),
    });

    const pl = await createPlaylist('Talks', [t1.id]);
    const bm = await addBookmark({
      trackId: t1.id,
      trackTitle: 'Systems Talk',
      timestampSec: 95,
      note: 'Initial note',
    });

    const updated = await updateBookmarkNote(bm.id, 'Refined note');
    expect(updated?.note).toBe('Refined note');

    await setPreference('theme', 'dark');
    await setPreference('shuffle', true);
    await setPreference('repeatMode', 'all');
    await setPreference('trimSilence', 'strong');
    await setPreference('smartRewindSec', 5);
    await setPreference('eqPreset', 'podcast');
    await setPreference('eqGains', EQ_PRESETS.podcast);
    await setPreference('voiceBoost', true);

    const prefs = await getPreferences();
    expect(prefs.theme).toBe('dark');
    expect(prefs.shuffle).toBe(true);
    expect(prefs.repeatMode).toBe('all');
    expect(prefs.trimSilence).toBe('strong');
    expect(prefs.smartRewindSec).toBe(5);
    expect(prefs.eqPreset).toBe('podcast');
    expect(prefs.eqGains).toEqual(EQ_PRESETS.podcast);
    expect(prefs.voiceBoost).toBe(true);

    const payload = await exportBackupData();
    expect(payload.app).toBe('tapetomy');
    expect(payload.schemaVersion).toBe(1);
    expect(payload.playlists).toHaveLength(1);
    expect(payload.bookmarks).toHaveLength(1);

    const serialized = await serializeBackupJson();
    await deleteBookmark(bm.id);
    await deletePlaylist(pl.id);
    await savePreferences(DEFAULT_PREFERENCES);
    expect(await getAllBookmarks()).toHaveLength(0);
    expect(await getAllPlaylists()).toHaveLength(0);

    const imported = await importBackupJson(serialized);
    expect(imported.importedBookmarks).toBe(1);
    expect(imported.importedPlaylists).toBe(1);
    expect(imported.preferences.theme).toBe('dark');
    expect(imported.preferences.trimSilence).toBe('strong');
    expect(await getAllBookmarks()).toHaveLength(1);
    expect(await getAllPlaylists()).toHaveLength(1);

    await expect(importBackupJson('not json')).rejects.toThrow();
    await expect(importBackupJson('{"app":"other","schemaVersion":1}')).rejects.toThrow();
  });

  it('omits large/video blobs in IndexedDB to prevent OOM, supports 200% boost & playlist reordering', async () => {
    const vid = await addTrack({
      title: '4K Documentary',
      mediaKind: 'video',
      durationSec: 3600,
      fileSize: 250_000_000,
      mimeType: 'video/mp4',
      genre: 'Documentary',
      year: 2025,
      peaks: [0.3],
      blob: new Blob(['video-bytes'], { type: 'video/mp4' }),
    });
    const storedVid = await getTrack(vid.id);
    expect(storedVid?.blob).toBeNull();
    expect(storedVid?.mediaKind).toBe('video');

    const a1 = await addTrack({
      title: 'Small Track',
      mediaKind: 'audio',
      durationSec: 120,
      fileSize: 1024,
      mimeType: 'audio/mpeg',
      peaks: [0.5],
      blob: makeAudioBlob('small'),
    });
    const storedAudio = await getTrack(a1.id);
    expect(storedAudio?.blob).not.toBeNull();

    const pl = await createPlaylist('Queue', [vid.id, a1.id]);
    const reordered = await reorderPlaylistTracks(pl.id, [a1.id, vid.id]);
    expect(reordered?.trackIds).toEqual([a1.id, vid.id]);

    await setPreference('volume', 1.85);
    await setPreference('eqPreset', 'rock');
    await setPreference('eqGains', EQ_PRESETS.rock);
    const prefs = await getPreferences();
    expect(prefs.volume).toBe(1.85);
    expect(prefs.eqPreset).toBe('rock');
  });
});
