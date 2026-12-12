import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AudioTrack, BookmarkItem, Playlist, UserPreferences } from '../types/domain';

export const DB_NAME = 'tapetomy-db';
export const DB_VERSION = 1;

export type PreferenceKey = keyof UserPreferences;
export type PreferenceValue = UserPreferences[PreferenceKey];

export interface TapetomyDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: AudioTrack;
    indexes: {
      addedAt: number;
      lastPlayedAt: number;
    };
  };
  playlists: {
    key: string;
    value: Playlist;
    indexes: {
      createdAt: number;
    };
  };
  bookmarks: {
    key: string;
    value: BookmarkItem;
    indexes: {
      trackId: string;
      createdAt: number;
    };
  };
  preferences: {
    key: PreferenceKey;
    value: PreferenceValue;
  };
}

let dbPromise: Promise<IDBPDatabase<TapetomyDBSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<TapetomyDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TapetomyDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('addedAt', 'addedAt', { unique: false });
          trackStore.createIndex('lastPlayedAt', 'lastPlayedAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('playlists')) {
          const playlistStore = db.createObjectStore('playlists', { keyPath: 'id' });
          playlistStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('bookmarks')) {
          const bookmarkStore = db.createObjectStore('bookmarks', { keyPath: 'id' });
          bookmarkStore.createIndex('trackId', 'trackId', { unique: false });
          bookmarkStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences');
        }
      },
    });
  }
  return dbPromise;
}

export async function resetDbForTests(wipe = true): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
  if (wipe) {
    await deleteDB(DB_NAME);
  }
}
