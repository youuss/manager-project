import type { Requirement, StaffProfile } from '../types';

const DB_NAME = 'manager_app';
const DB_VERSION = 1;

const STORE_REQUIREMENTS = 'requirements';
const STORE_STAFFS = 'staffs';

let dbPromise: Promise<IDBDatabase> | null = null;

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_REQUIREMENTS)) {
        db.createObjectStore(STORE_REQUIREMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_STAFFS)) {
        db.createObjectStore(STORE_STAFFS, { keyPath: 'account' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result ?? []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function clearAndPutAll<T>(
  storeName: string,
  rows: T[],
  keyLabel: string
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const clearReq = store.clear();
    clearReq.onerror = () => reject(clearReq.error);
    clearReq.onsuccess = () => {
      let failed = false;
      const fail = (err: unknown) => {
        if (failed) return;
        failed = true;
        try {
          tx.abort();
        } catch {
          // ignore
        }
        reject(err instanceof Error ? err : new Error(String(err)));
      };
      for (const row of rows) {
        // 注意：当 row 是 Vue reactive proxy / 不可 structured-clone 的对象时，put 会直接抛 DataCloneError
        let putReq: IDBRequest | null = null;
        try {
          putReq = store.put(row as any);
        } catch (e) {
          fail(new Error(`Failed to put ${keyLabel}: ${String(e)}`));
          return;
        }
        putReq.onerror = () =>
          fail(
            new Error(`Failed to put ${keyLabel}: ${String(putReq?.error)}`)
          );
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const appDb = {
  hasIndexedDB,

  async getAllRequirements(): Promise<Requirement[]> {
    if (!hasIndexedDB()) return [];
    try {
      return await getAll<Requirement>(STORE_REQUIREMENTS);
    } catch {
      return [];
    }
  },

  async getAllStaffs(): Promise<StaffProfile[]> {
    if (!hasIndexedDB()) return [];
    try {
      return await getAll<StaffProfile>(STORE_STAFFS);
    } catch {
      return [];
    }
  },

  async setAllRequirements(reqs: Requirement[]): Promise<void> {
    if (!hasIndexedDB()) return;
    // IndexedDB 写入要求数据可 structured-clone；这里用 JSON 快照去掉 Vue proxy / 非法字段
    const safeReqs = JSON.parse(JSON.stringify(reqs ?? [])) as Requirement[];
    await clearAndPutAll(STORE_REQUIREMENTS, safeReqs, 'requirement');
  },

  async setAllStaffs(staffs: StaffProfile[]): Promise<void> {
    if (!hasIndexedDB()) return;
    const safeStaffs = JSON.parse(
      JSON.stringify(staffs ?? [])
    ) as StaffProfile[];
    await clearAndPutAll(STORE_STAFFS, safeStaffs, 'staff');
  },
};
