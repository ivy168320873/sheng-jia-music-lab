const DB_NAME = 'sheng-jia-music-lab-media';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export type MediaKind = 'audio' | 'cover';

interface MediaRecord {
  key: string;
  trackId: string;
  kind: MediaKind;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

function makeKey(trackId: string, kind: MediaKind): string {
  return `${trackId}:${kind}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('此瀏覽器不支援 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('無法開啟本機影音資料庫'));
  });
}

export async function saveMediaFile(trackId: string, kind: MediaKind, file: File): Promise<void> {
  const db = await openDb();
  const record: MediaRecord = {
    key: makeKey(trackId, kind),
    trackId,
    kind,
    name: file.name,
    type: file.type,
    size: file.size,
    blob: file,
    updatedAt: new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('儲存影音檔失敗'));
  });
  db.close();
}

export async function getMediaBlob(trackId: string, kind: MediaKind): Promise<MediaRecord | null> {
  try {
    const db = await openDb();
    const result = await new Promise<MediaRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(makeKey(trackId, kind));
      req.onsuccess = () => resolve((req.result as MediaRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteTrackMedia(trackId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(makeKey(trackId, 'audio'));
      store.delete(makeKey(trackId, 'cover'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore when IndexedDB unavailable
  }
}

export async function deleteSingleMedia(trackId: string, kind: MediaKind): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(makeKey(trackId, kind));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function getMediaStorageSummary(): Promise<{ count: number; totalBytes: number }> {
  try {
    const db = await openDb();
    const summary = await new Promise<{ count: number; totalBytes: number }>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as MediaRecord[]) ?? [];
        resolve({
          count: items.length,
          totalBytes: items.reduce((sum, item) => sum + (item.size || 0), 0),
        });
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return summary;
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
