// Session recordings live in this browser only (IndexedDB): never uploaded, $0.
// A recording is a list of short, self-contained audio parts so a crash loses at most one part
// and transcription can stop and pick up again part by part.

const DB = "dm-tool-recordings";
const PARTS = "parts";
const TEXTS = "texts";

export type Part = { sessionId: string; n: number; blob: Blob; startedAt: string; ms: number };
export type PartText = { sessionId: string; n: number; text: string };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PARTS)) db.createObjectStore(PARTS, { keyPath: ["sessionId", "n"] });
      if (!db.objectStoreNames.contains(TEXTS)) db.createObjectStore(TEXTS, { keyPath: ["sessionId", "n"] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    tx.onerror = () => reject(tx.error);
  });
}

const range = (sessionId: string) => IDBKeyRange.bound([sessionId, 0], [sessionId, Number.MAX_SAFE_INTEGER]);

export const putPart = (p: Part) => run(PARTS, "readwrite", (s) => s.put(p));
export const putText = (t: PartText) => run(TEXTS, "readwrite", (s) => s.put(t));
export async function listParts(sessionId: string): Promise<Part[]> {
  return ((await run<Part[]>(PARTS, "readonly", (s) => s.getAll(range(sessionId)) as IDBRequest<Part[]>)) ?? []).sort((a, b) => a.n - b.n);
}
export async function listTexts(sessionId: string): Promise<PartText[]> {
  return ((await run<PartText[]>(TEXTS, "readonly", (s) => s.getAll(range(sessionId)) as IDBRequest<PartText[]>)) ?? []).sort((a, b) => a.n - b.n);
}
export async function clearRecording(sessionId: string) {
  await run(PARTS, "readwrite", (s) => s.delete(range(sessionId)));
  await run(TEXTS, "readwrite", (s) => s.delete(range(sessionId)));
}
