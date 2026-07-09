// Simple asynchronous IndexedDB utility for storing large custom floors (and base64 images)
// to bypass the 5MB browser localStorage QuotaExceeded limit.

const DB_NAME = 'LeaseBaysCustomFloorsDB';
const DB_VERSION = 1;
const STORE_NAME = 'floors_store';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error('Failed to open floors database.'));
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

export interface StoredFloor {
  id: string;
  name: string;
  image: string; // base64 or object URL
  width: number;
  height: number;
  isCustom?: boolean;
}

/**
 * Saves all floors to IndexedDB
 */
export async function saveCustomFloorsDB(floors: StoredFloor[]): Promise<void> {
  try {
    const db = await openDB();
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    // Clear old floors first
    await new Promise<void>((resolve, reject) => {
      const clearRequest = store.clear();
      clearRequest.onsuccess = () => resolve();
      clearRequest.onerror = () => reject(clearRequest.error);
    });

    // Write all custom floors
    for (const floor of floors) {
      if (floor.isCustom) {
        await new Promise<void>((resolve, reject) => {
          const putRequest = store.put(floor);
          putRequest.onsuccess = () => resolve();
          putRequest.onerror = () => reject(putRequest.error);
        });
      }
    }
  } catch (error) {
    console.error('Failed to save custom floors to IndexedDB:', error);
  }
}

/**
 * Loads all saved custom floors from IndexedDB
 */
export async function loadCustomFloorsDB(): Promise<StoredFloor[]> {
  try {
    const db = await openDB();
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);

    return new Promise<StoredFloor[]>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        resolve(request.result || []);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.error('Failed to load custom floors from IndexedDB:', error);
    return [];
  }
}
