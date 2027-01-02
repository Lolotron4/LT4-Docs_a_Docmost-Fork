// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zufall mit festem Startwert fürs Zurücknehmen (undo.ts). Eigene Datei, weil die Client-App ohne node:crypto
// auskommen muss und hier ihre Fassung einsetzt (apps/client-app/src/games/undo-random.ts).
import { createHash, randomBytes } from 'node:crypto';
import { Rng } from './types';

export const newSeed = () => randomBytes(16).toString('hex');

export function seeded(key: string): Rng {
  let i = 0;
  return { int: (n) => createHash('sha256').update(`${key}:${i++}`).digest().readUIntBE(0, 6) % n };
}
