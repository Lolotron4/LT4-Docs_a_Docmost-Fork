// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Verschlüsselter Ersatz für localStorage: Antworten in Lückentext, Quiz, Umfragen,
// Sitzplan/Anwesenheit, Baustein-Bibliothek usw. Früher lagen sie unverschlüsselt im
// Speicher der WebView. Jetzt liegen sie im Tresor (Datei "kv", XChaCha20-Poly1305)
// und nur, solange die App entsperrt ist, im Arbeitsspeicher.
import { data } from "./native";

/** Schlüssel, die in den Tresor gehören. */
export const SECURE_PREFIX = "lt4-app-";
const VAULT_NAME = "kv";

let mem: Map<string, string> | null = null;
let timer: number | null = null;
let writing: Promise<void> = Promise.resolve();

export interface KvBackend {
  read: (name: string) => Promise<string | null>;
  write: (name: string, content: string) => Promise<void>;
}

let backend: KvBackend = { read: data.read, write: data.write };

/** Nur für Tests. */
export function setKvBackend(b: KvBackend) {
  backend = b;
}

function legacyKeys(store: Storage | undefined): string[] {
  if (!store) return [];
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(SECURE_PREFIX)) keys.push(k);
  }
  return keys;
}

/**
 * Nach dem Entsperren laden. Alte Einträge aus localStorage werden einmalig in den
 * Tresor übernommen und danach aus localStorage gelöscht.
 */
export async function loadSecureKv(store: Storage | undefined = globalThis.localStorage) {
  const raw = await backend.read(VAULT_NAME);
  const map = new Map<string, string>();
  if (raw) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) {
        if (typeof v === "string") map.set(k, v);
      }
    } catch {
      // beschädigt -> leer anfangen (Seiten selbst liegen getrennt)
    }
  }
  const legacy = legacyKeys(store);
  for (const k of legacy) {
    const v = store!.getItem(k);
    if (v != null && !map.has(k)) map.set(k, v);
  }
  mem = map;
  if (legacy.length) {
    await flushSecureKv();
    for (const k of legacy) store!.removeItem(k);
  }
}

function schedule() {
  if (timer != null) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    flushSecureKv().catch((e) => console.error("Speichern fehlgeschlagen", e));
  }, 400) as unknown as number;
}

export async function flushSecureKv() {
  if (timer != null) {
    clearTimeout(timer);
    timer = null;
  }
  if (!mem) return;
  const json = JSON.stringify(Object.fromEntries(mem));
  writing = writing.then(() => backend.write(VAULT_NAME, json));
  await writing;
}

/** Beim Sperren: Inhalt aus dem Arbeitsspeicher entfernen. */
export function forgetSecureKv() {
  if (timer != null) clearTimeout(timer);
  timer = null;
  mem = null;
}

/** Gleiche Schnittstelle wie localStorage (nur getItem/setItem/removeItem). */
export const secureKv = {
  getItem(key: string): string | null {
    return mem?.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    if (!mem) return;
    mem.set(key, String(value));
    schedule();
  },
  removeItem(key: string) {
    if (!mem || !mem.has(key)) return;
    mem.delete(key);
    schedule();
  },
};
