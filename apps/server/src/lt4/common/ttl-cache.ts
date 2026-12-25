// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.

export type TtlCache<T> = Map<string, { at: number; value: Promise<T> }>;

const MAX_ENTRIES = 5000;

/**
 * Ergebnis für kurze Zeit merken. Gleichzeitige Anfragen teilen sich eine
 * Berechnung; Fehler werden nicht gemerkt.
 */
export function cachedFor<T>(map: TtlCache<T>, key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = map.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value;
  const value = fn().catch((err) => {
    map.delete(key);
    throw err;
  });
  map.set(key, { at: now, value });
  if (map.size > MAX_ENTRIES) {
    for (const [k, v] of map) if (now - v.at >= ttlMs) map.delete(k);
  }
  return value;
}
