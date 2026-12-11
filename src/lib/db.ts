import type { Garment, TelemetryEvent, UserPreferences, WeatherSnapshot } from '../types';

const DB_NAME = 'fitflash-wardrobe-db';
const DB_VERSION = 1;

const STORE_GARMENTS = 'garments';
const STORE_META = 'meta';
const STORE_TELEMETRY = 'telemetry';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_GARMENTS)) {
        db.createObjectStore(STORE_GARMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_TELEMETRY)) {
        db.createObjectStore(STORE_TELEMETRY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllGarments(): Promise<Garment[]> {
  const list = await withStore<Garment[]>(STORE_GARMENTS, 'readonly', (s) => s.getAll());
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveGarment(garment: Garment): Promise<void> {
  await withStore(STORE_GARMENTS, 'readwrite', (s) => s.put(garment));
}

export async function saveGarmentsBatch(garments: Garment[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GARMENTS, 'readwrite');
    const store = tx.objectStore(STORE_GARMENTS);
    for (const item of garments) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteGarment(id: string): Promise<void> {
  await withStore(STORE_GARMENTS, 'readwrite', (s) => s.delete(id));
}

export async function clearAllGarments(): Promise<void> {
  await withStore(STORE_GARMENTS, 'readwrite', (s) => s.clear());
}

export function createDefaultPreferences(): UserPreferences {
  return {
    anonId: crypto.randomUUID(),
    styleProfile: 'menswear',
    ageBracket: '18-24',
    telemetryConsent: true,
    modelAllowed: false,
    modelCached: false,
    googlePhotosConnected: false,
    cityQuery: '',
  };
}

export async function getPreferences(): Promise<UserPreferences> {
  const rec = await withStore<{ key: string; value: Partial<UserPreferences> } | undefined>(
    STORE_META,
    'readonly',
    (s) => s.get('prefs')
  );
  const defaults = createDefaultPreferences();
  if (rec?.value) {
    return { ...defaults, ...rec.value };
  }
  await savePreferences(defaults);
  return defaults;
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  await withStore(STORE_META, 'readwrite', (s) => s.put({ key: 'prefs', value: prefs }));
}

export async function getCachedWeather(): Promise<WeatherSnapshot | null> {
  const rec = await withStore<{ key: string; value: WeatherSnapshot } | undefined>(
    STORE_META,
    'readonly',
    (s) => s.get('weather')
  );
  return rec?.value ?? null;
}

export async function saveCachedWeather(weather: WeatherSnapshot): Promise<void> {
  await withStore(STORE_META, 'readwrite', (s) => s.put({ key: 'weather', value: weather }));
}

export async function enqueueTelemetryEvent(event: TelemetryEvent): Promise<void> {
  await withStore(STORE_TELEMETRY, 'readwrite', (s) => s.put(event));
}

export async function getAllTelemetryEvents(): Promise<TelemetryEvent[]> {
  const list = await withStore<TelemetryEvent[]>(STORE_TELEMETRY, 'readonly', (s) => s.getAll());
  return list.sort((a, b) => b.timestamp - a.timestamp);
}

export async function markTelemetrySynced(ids: string[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TELEMETRY, 'readwrite');
    const store = tx.objectStore(STORE_TELEMETRY);
    for (const id of ids) {
      const req = store.get(id);
      req.onsuccess = () => {
        const val = req.result as TelemetryEvent | undefined;
        if (val) {
          val.synced = true;
          store.put(val);
        }
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
