// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Lückenfüller": Formen auf ein Feld mit 8 × 8 Kästchen legen, volle Reihen und Spalten verschwinden.
// Welche Formen kommen, hängt nur vom Startwert ab, darum bekommen alle dieselben.
import { arcadeRandom } from "./blocks";

export const GAPS_N = 8;
const row = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [i, 0]);
const box = (w: number, h: number): [number, number][] => Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)]);
const turn = (c: [number, number][]): [number, number][] => {
  const top = Math.max(...c.map(([, y]) => y));
  return c.map(([x, y]) => [top - y, x]);
};
const turns = (c: [number, number][], n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: i }).reduce<[number, number][]>((a) => turn(a), c));
/** Formen mit Häufigkeit: Felder als [x, y] */
const GROUPS: [number, [number, number][][]][] = [
  [1, [row(1)]],
  [3, turns(row(2), 2)],
  [4, turns(row(3), 2)],
  [4, turns(row(4), 2)],
  [2, turns(row(5), 2)],
  [4, [box(2, 2)]],
  [2, [box(3, 3)]],
  [3, turns(box(3, 2), 2)],
  [4, turns([[0, 0], [0, 1], [1, 1]], 4)],
  [4, turns([[0, 0], [0, 1], [0, 2], [1, 2]], 4)],
  [3, turns([[1, 0], [1, 1], [1, 2], [0, 2]], 4)],
  [2, turns([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], 4)],
  [3, turns([[0, 0], [1, 0], [2, 0], [1, 1]], 4)],
  [2, turns([[1, 0], [2, 0], [0, 1], [1, 1]], 2)],
  [2, turns([[0, 0], [1, 0], [1, 1], [2, 1]], 2)],
];
export const GAP_SHAPES: [number, number][][] = GROUPS.flatMap(([, s]) => s);
const BAG = GROUPS.flatMap(([w, s], g) => Array.from({ length: w }, () => ({ first: GROUPS.slice(0, g).reduce((a, x) => a + x[1].length, 0), n: s.length })));

/** Die drei Formen von Runde n */
export function gapTrio(seed: number, n: number): number[] {
  const rnd = arcadeRandom(seed + n * 104_729);
  return [0, 1, 2].map(() => {
    const g = BAG[rnd(BAG.length)];
    return g.first + rnd(g.n);
  });
}
export interface GapsRun {
  /** 0 = leer, sonst Farbe 1–7 */
  cells: number[];
  /** Runde: alle drei Formen gelegt = eine Runde weiter */
  trio: number;
  /** noch nicht gelegte Formen, null = gelegt */
  hand: (number | null)[];
  /** gelegte Formen insgesamt */
  n: number;
  score: number;
  /** wie viele Züge hintereinander etwas verschwand */
  streak: number;
  over: boolean;
}
/** [Platz in der Hand, Feld der linken oberen Ecke] */
export type GapStep = [number, number];
export const gapColor = (shape: number) => (shape % 7) + 1;
export const newGapsRun = (seed: number): GapsRun => ({ cells: Array(GAPS_N * GAPS_N).fill(0), trio: 0, hand: gapTrio(seed, 0), n: 0, score: 0, streak: 0, over: false });

/** Felder der Form an dieser Stelle oder null, wenn sie nicht passt */
export function gapCells(cells: number[], shape: number, at: number): number[] | null {
  if (at < 0) return null;
  const [x0, y0] = [at % GAPS_N, Math.floor(at / GAPS_N)];
  const out: number[] = [];
  for (const [x, y] of GAP_SHAPES[shape]) {
    const i = (y0 + y) * GAPS_N + x0 + x;
    if (x0 + x >= GAPS_N || y0 + y >= GAPS_N || cells[i]) return null;
    out.push(i);
  }
  return out;
}
export const gapFits = (cells: number[], shape: number) => cells.some((_, i) => gapCells(cells, shape, i));
/** Reihen und Spalten, die voll sind, als Liste ihrer Felder */
function full(cells: number[]): number[][] {
  const line = Array.from({ length: GAPS_N }, (_, i) => i);
  return line.flatMap((a) => [line.map((b) => a * GAPS_N + b), line.map((b) => b * GAPS_N + a)]).filter((l) => l.every((i) => cells[i]));
}
/** Legt eine Form; null = geht nicht. Zurück kommen die verschwundenen Felder. */
export function gapPlace(r: GapsRun, seed: number, [slot, at]: GapStep): { gone: number[]; points: number } | null {
  const shape = r.hand[slot];
  const put = r.over || shape === null || shape === undefined ? null : gapCells(r.cells, shape, at);
  if (!put) return null;
  put.forEach((i) => (r.cells[i] = gapColor(shape!)));
  const lines = full(r.cells);
  const gone = [...new Set(lines.flat())];
  gone.forEach((i) => (r.cells[i] = 0));
  r.streak = lines.length ? r.streak + 1 : 0;
  // Mehrere Reihen auf einmal und Serien zählen mehr
  const points = put.length + 10 * lines.length * lines.length * Math.min(r.streak, 5) + (lines.length && r.cells.every((c) => !c) ? 200 : 0);
  r.score += points;
  r.n++;
  r.hand[slot] = null;
  if (r.hand.every((h) => h === null)) r.hand = gapTrio(seed, ++r.trio);
  r.over = !r.hand.some((h) => h !== null && gapFits(r.cells, h));
  return { gone, points };
}
