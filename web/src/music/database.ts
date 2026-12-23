import type { LyricsResult, Track } from './types';

const DATABASE_NAME = 'kaze-player';
const DATABASE_VERSION = 1;
const LYRICS_STORE = 'lyrics';
const TRACK_STORE = 'tracks';

let openPromise: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is not available.'));
  if (!openPromise) {
    openPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(LYRICS_STORE)) db.createObjectStore(LYRICS_STORE);
        if (!db.objectStoreNames.contains(TRACK_STORE)) db.createObjectStore(TRACK_STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open the local music library.'));
    });
  }
  return openPromise;
}

function requestValue<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
  });
}

export function lyricCacheKey(track: Pick<Track, 'title' | 'artist' | 'duration'>) {
  return `${track.artist.trim().toLowerCase()}\u0000${track.title.trim().toLowerCase()}\u0000${Math.round(track.duration)}`;
}

export async function getCachedLyrics(track: Track) {
  try {
    const db = await openDatabase();
    const tx = db.transaction(LYRICS_STORE, 'readonly');
    return await requestValue(tx.objectStore(LYRICS_STORE).get(lyricCacheKey(track))) as LyricsResult | undefined;
  } catch {
    return undefined;
  }
}

export async function cacheLyrics(track: Track, lyrics: LyricsResult) {
  try {
    const db = await openDatabase();
    const tx = db.transaction(LYRICS_STORE, 'readwrite');
    tx.objectStore(LYRICS_STORE).put(lyrics, lyricCacheKey(track));
  } catch {
    // The player can still show remote lyrics when browser storage is unavailable.
  }
}

export async function saveLocalTrack(track: Track) {
  if (!track.audioBlob) return;
  const db = await openDatabase();
  const tx = db.transaction(TRACK_STORE, 'readwrite');
  const saved = { ...track, url: '', source: 'local' as const };
  delete (saved as Partial<Track>).audioBlob;
  const record = { ...saved, blob: track.audioBlob };
  await requestValue(tx.objectStore(TRACK_STORE).put(record));
}

export async function loadLocalTracks() {
  try {
    const db = await openDatabase();
    const tx = db.transaction(TRACK_STORE, 'readonly');
    const records = await requestValue(tx.objectStore(TRACK_STORE).getAll()) as Array<Track & { blob: Blob }>;
    return records.map(({ blob, ...track }) => ({
      ...track,
      url: URL.createObjectURL(blob),
      audioBlob: blob,
    }));
  } catch {
    return [];
  }
}

export async function removeLocalTrack(id: string) {
  const db = await openDatabase();
  await requestValue(db.transaction(TRACK_STORE, 'readwrite').objectStore(TRACK_STORE).delete(id));
}
