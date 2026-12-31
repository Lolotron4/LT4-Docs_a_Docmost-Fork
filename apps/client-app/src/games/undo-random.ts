// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fassung für die Client-App von apps/server/src/lt4/games/undo-random.ts (Umleitung in vite.config.ts):
// gleicher Schlüssel = gleiche Zahlenfolge, ohne node:crypto. Hier spielt man nur gegen sich selbst.
import type { Rng } from "../../../server/src/lt4/games/types";

export const newSeed = () => crypto.randomUUID();

export function seeded(key: string): Rng {
  // xmur3 macht aus dem Text einen Startwert, sfc32 daraus die Zahlen
  let h = 1779033703 ^ key.length;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const next = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) | 0;
  };
  let [a, b, c, d] = [next(), next(), next(), next()];
  const draw = () => {
    const x = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + x) | 0;
    return x >>> 0;
  };
  for (let i = 0; i < 12; i++) draw();
  return { int: (n) => Math.floor((draw() / 2 ** 32) * n) };
}
