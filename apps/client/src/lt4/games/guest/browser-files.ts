// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ablage der Gast-Spiele in IndexedDB. Ist sie gesperrt (manche privaten Fenster), gelten die Spiele nur bis zum Neuladen.
import type { Backend } from "../../../../../client-app/src/games/files";

const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("lt4-guest-games", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function browserFiles(): Backend {
  const memory = new Map<string, string>();
  const db = new Promise<IDBDatabase>((resolve) => resolve(open())).catch(() => null);
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
    const d = await db;
    if (!d) return null;
    return new Promise<T>((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    read: async (name) => ((await db) ? ((await run<string | undefined>("readonly", (s) => s.get(name))) ?? null) : (memory.get(name) ?? null)),
    write: async (name, content) => {
      if (await db) await run("readwrite", (s) => s.put(content, name));
      else memory.set(name, content);
    },
    remove: async (name) => {
      if (await db) await run("readwrite", (s) => s.delete(name));
      else memory.delete(name);
    },
  };
}
