// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gerundete Winkeltabelle für Echtzeitspiele: Browser und Server rechnen damit dieselben Schritte.
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
/** Richtungen 0–255, 0 = rechts, im Uhrzeigersinn */
const COS = Array.from({ length: 256 }, (_, i) => r6(Math.cos((i * Math.PI) / 128)));
const SIN = Array.from({ length: 256 }, (_, i) => r6(Math.sin((i * Math.PI) / 128)));
export const runeDir = (i: number): [number, number] => [COS[((Math.round(i) % 256) + 256) % 256], SIN[((Math.round(i) % 256) + 256) % 256]];
/** Nächste der 256 Richtungen zu einem Vektor */
export function runeAngle(x: number, y: number): number {
  let best = 0;
  let top = -Infinity;
  for (let i = 0; i < 256; i += 16) if (COS[i] * x + SIN[i] * y > top) [top, best] = [COS[i] * x + SIN[i] * y, i];
  for (const s of [8, 4, 2, 1]) for (const i of [best - s, best + s]) {
    const j = (i + 256) % 256;
    if (COS[j] * x + SIN[j] * y > top) [top, best] = [COS[j] * x + SIN[j] * y, j];
  }
  return best;
}
