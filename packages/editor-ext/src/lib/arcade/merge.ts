// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "2048": Zahlen zusammenschieben. Neue Zahlen hängen nur von Startwert und Zugnummer ab, darum darf der
// Browser vorausrechnen.
import { arcadeRandom } from "./blocks";

export interface MergeRun {
  size: number;
  /** Zweierpotenz je Feld, 0 = leer */
  cells: number[];
  /** Züge bisher */
  n: number;
  score: number;
  over: boolean;
}
export interface MergeStep {
  /** bewegte Zahlen: von, nach */
  moves: { from: number; to: number }[];
  merged: number[];
  added: number;
}
/** Zugrichtungen: hoch, rechts, runter, links */
export const MERGE_DIRS = "URDL";

function add(r: MergeRun, seed: number): number {
  const free = r.cells.flatMap((v, i) => (v ? [] : [i]));
  const rnd = arcadeRandom(seed + r.n * 6151 + r.cells.length);
  const at = free[rnd(free.length)];
  r.cells[at] = rnd(10) ? 1 : 2;
  return at;
}
export function newMergeRun(seed: number, size: number): MergeRun {
  const r: MergeRun = { size, cells: Array(size * size).fill(0), n: 0, score: 0, over: false };
  add(r, seed);
  add(r, seed + 1);
  return r;
}
/** Felder einer Reihe in Schieberichtung, das vorderste zuerst */
function lines(size: number, d: number): number[][] {
  return Array.from({ length: size }, (_, a) =>
    Array.from({ length: size }, (_, b) => {
      const k = d === 1 || d === 2 ? size - 1 - b : b;
      return d === 0 || d === 2 ? k * size + a : a * size + k;
    }),
  );
}
const stuck = (r: MergeRun) =>
  r.cells.every((v, i) => v && !(i % r.size < r.size - 1 && r.cells[i + 1] === v) && !(i + r.size < r.cells.length && r.cells[i + r.size] === v));

/** Führt einen Zug aus; null = nichts bewegt sich. */
export function mergeMove(r: MergeRun, d: number, seed: number): MergeStep | null {
  if (r.over) return null;
  const cells = Array<number>(r.cells.length).fill(0);
  const moves: MergeStep["moves"] = [];
  const merged: number[] = [];
  for (const line of lines(r.size, d)) {
    let k = -1;
    let open = false;
    for (const i of line) {
      const v = r.cells[i];
      if (!v) continue;
      if (open && cells[line[k]] === v) {
        cells[line[k]]++;
        r.score += 2 ** (v + 1);
        merged.push(line[k]);
        open = false;
      } else {
        cells[line[++k]] = v;
        open = true;
      }
      moves.push({ from: i, to: line[k] });
    }
  }
  if (moves.every((m) => m.from === m.to)) return null;
  r.cells = cells;
  r.n++;
  const added = add(r, seed);
  r.over = stuck(r);
  return { moves, merged, added };
}
