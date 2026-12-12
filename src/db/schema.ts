import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AudioTrack, BookmarkItem, Playlist, UserPreferences } from '../types/domain';

export const DB_NAME = 'tapetomy-db';
export const DB_VERSION = 2;

export type PreferenceKey = keyof UserPreferences;
export type PreferenceValue = UserPreferences[PreferenceKey];

export interface TapetomyDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: AudioTrack;
    indexes: {
      addedAt: number;
      lastPlayedAt: number;
      mediaKind: string;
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
      upgrade(db, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          if (!db.objectStoreNames.contains('tracks')) {
            const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
            trackStore.createIndex('addedAt', 'addedAt', { unique: false });
            trackStore.createIndex('lastPlayedAt', 'lastPlayedAt', { unique: false });
            trackStore.createIndex('mediaKind', 'mediaKind', { unique: false });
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
        } else if (oldVersion < 2) {
          if (db.objectStoreNames.contains('tracks')) {
            const trackStore = transaction.objectStore('tracks');
            if (!trackStore.indexNames.contains('mediaKind')) {
              trackStore.createIndex('mediaKind', 'mediaKind', { unique: false });
            }
          }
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
