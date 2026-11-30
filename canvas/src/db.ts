// IndexedDB: the map as one record, and the bytes of every file someone dropped in, one record each.

const NAME = "canvas-demo";
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("doc");
      req.result.createObjectStore("blobs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const loadDoc = () => run<unknown>("doc", "readonly", (s) => s.get("main")).catch(() => undefined);
export const saveDoc = (doc: unknown) => run("doc", "readwrite", (s) => s.put(doc, "main")).catch(() => undefined);
export const putBlob = (id: string, blob: Blob) => run("blobs", "readwrite", (s) => s.put(blob, id));
export const getBlob = (id: string) => run<Blob | undefined>("blobs", "readonly", (s) => s.get(id)).catch(() => undefined);
export const deleteBlob = (id: string) => run("blobs", "readwrite", (s) => s.delete(id)).catch(() => undefined);
export const listBlobs = () => run<IDBValidKey[]>("blobs", "readonly", (s) => s.getAllKeys()).catch(() => [] as IDBValidKey[]);

export async function clearAll() {
  await run("doc", "readwrite", (s) => s.clear()).catch(() => undefined);
  await run("blobs", "readwrite", (s) => s.clear()).catch(() => undefined);
}
