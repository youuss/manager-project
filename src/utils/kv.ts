type KvValue = unknown;

const DB_NAME = 'manager_kv';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

type KvRecord = { key: string; value: KvValue };

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function lsGet(key: string): unknown | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return undefined;
    return safeJsonParse(raw);
  } catch {
    return undefined;
  }
}

function lsSet(key: string, value: unknown) {
  try {
    // 为了兼容旧数据（theme_mode 曾经是纯字符串），统一用 JSON 存储即可：
    // - 字符串会变成 "\"dark\"" 这种形式，但读取时会 JSON.parse 回来
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbGet(key: string): Promise<unknown | undefined> {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => {
      const rec = req.result as KvRecord | undefined;
      resolve(rec?.value);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ key, value } satisfies KvRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const kv = {
  async get<T>(key: string): Promise<T | undefined> {
    // 优先 IDB；如果 IDB 里没有，但 localStorage 有旧数据，则读取并迁移到 IDB
    if (!hasIndexedDB()) return lsGet(key) as T | undefined;
    try {
      const v = await idbGet(key);
      if (typeof v !== 'undefined') return v as T;
      const legacy = lsGet(key) as T | undefined;
      if (typeof legacy !== 'undefined') {
        // 异步迁移，不阻塞读取
        void idbSet(key, legacy);
      }
      return legacy;
    } catch {
      return lsGet(key) as T | undefined;
    }
  },

  async set<T>(key: string, value: T): Promise<void> {
    if (!hasIndexedDB()) {
      lsSet(key, value);
      return;
    }
    try {
      await idbSet(key, value);
    } catch {
      // IDB 失败时回退，保证可用性
      lsSet(key, value);
    }
  },
};
