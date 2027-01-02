// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sudoku in mehreren Größen: um die Wette (alle dasselbe Rätsel), allein oder gemeinsam auf einem Feld.
import { fail, GameEngine, index, log, LogEntry, range, Rng, shuffle } from '../types';
import { withEndless } from '../endless';

/** Seitenlänge -> Größe der Kästchen (Breite, Höhe) */
const BOXES: Record<number, [number, number]> = { 4: [2, 2], 6: [3, 2], 9: [3, 3], 12: [4, 3], 16: [4, 4] };
interface Layout {
  n: number;
  units: number[][];
  peers: number[][];
  all: number;
}
const layouts = new Map<number, Layout>();
function layoutOf(n: number): Layout {
  const known = layouts.get(n);
  if (known) return known;
  const [w, h] = BOXES[n];
  const box = (i: number) => Math.floor(Math.floor(i / n) / h) * h + Math.floor((i % n) / w);
  const cells = range(n * n);
  const units = range(n).flatMap((k) => [
    cells.filter((i) => Math.floor(i / n) === k),
    cells.filter((i) => i % n === k),
    cells.filter((i) => box(i) === k),
  ]);
  const peers = cells.map((i) => [...new Set(units.filter((u) => u.includes(i)).flat())].filter((j) => j !== i));
  const layout = { n, units, peers, all: 2 ** (n + 1) - 2 };
  layouts.set(n, layout);
  return layout;
}
const single = (m: number) => (m & (m - 1)) === 0;
const digit = (m: number) => 31 - Math.clz32(m);
const digits = (m: number) => range(17).filter((d) => m & (1 << d));

/**
 * Zählt Lösungen bis limit. Freie Felder werden über "nur eine Zahl möglich" und "Zahl passt nur
 * hier" gefüllt, erst danach wird geraten. budget begrenzt das Raten; ist es verbraucht, gilt das
 * Rätsel als nicht eindeutig (limit). out bekommt die gefundene Lösung.
 */
function solve(l: Layout, start: number[], limit: number, budget: { left: number }, order = (d: number[]) => d, out?: number[]): number {
  const g = [...start];
  const free = (i: number) => l.peers[i].reduce((m, j) => m & ~(1 << g[j]), l.all);
  let guess = -1;
  for (;;) {
    let changed = false;
    let fewest = 99;
    guess = -1;
    const open = g.map((v, i) => (v ? 0 : free(i)));
    for (let i = 0; i < g.length; i++) {
      if (g[i]) continue;
      const m = free(i);
      if (!m) return 0;
      if (single(m)) {
        g[i] = digit(m);
        changed = true;
      } else {
        const c = digits(m).length;
        if (c < fewest) (fewest = c), (guess = i);
      }
    }
    if (changed) continue;
    for (const u of l.units) {
      let once = 0;
      let twice = 0;
      let have = 0;
      for (const i of u) {
        have |= g[i] ? 1 << g[i] : 0;
        twice |= once & open[i];
        once |= open[i];
      }
      if ((have | once) !== l.all) return 0;
      const only = once & ~twice & ~have;
      if (!only) continue;
      const i = u.find((c) => !g[c] && open[c] & only)!;
      const m = open[i] & only;
      if (!single(m)) return 0;
      g[i] = digit(m);
      changed = true;
      break;
    }
    if (!changed) break;
  }
  if (guess < 0) {
    out?.splice(0, out.length, ...g);
    return 1;
  }
  let found = 0;
  for (const d of order(digits(free(guess)))) {
    if (--budget.left < 0) return limit;
    g[guess] = d;
    found += solve(l, g, limit - found, budget, order, out);
    if (found >= limit) return found;
  }
  return found;
}
export const countSolutions = (puzzle: number[]) => solve(layoutOf(Math.sqrt(puzzle.length)), puzzle, 2, { left: 100_000 });

/** Volles Feld: Grundmuster, in dem Zahlen, Zeilen, Spalten und ganze Blöcke vertauscht werden. */
function filled(n: number, rng: Rng): number[] {
  const [w, h] = BOXES[n];
  const lines = (size: number, block: number) =>
    shuffle(range(size / block), rng).flatMap((b) => shuffle(range(block), rng).map((k) => b * block + k));
  const rows = lines(n, h);
  const cols = lines(n, w);
  const names = shuffle(range(n), rng);
  return rows.flatMap((r) => cols.map((c) => names[((r % h) * w + Math.floor(r / h) + c) % n] + 1));
}

export function generate(clues: number, rng: Rng, n = 9): { puzzle: number[]; solution: number[] } {
  const l = layoutOf(n);
  let solution: number[] = Array(n * n).fill(0);
  if (n <= 9) solve(l, [...solution], 1, { left: 100_000 }, (d) => shuffle(d, rng), solution);
  else solution = filled(n, rng);
  const puzzle = [...solution];
  let left = n * n;
  for (const i of shuffle(range(n * n), rng)) {
    if (left <= clues) break;
    const v = puzzle[i];
    puzzle[i] = 0;
    if (solve(l, puzzle, 2, { left: 40 }) > 1) puzzle[i] = v;
    else left--;
  }
  return { puzzle, solution };
}

/** vorgegebene Zahlen je Größe: leicht, mittel, schwer */
const CLUES: Record<number, number[]> = { 4: [8, 6, 4], 6: [20, 15, 10], 9: [42, 33, 26], 12: [80, 66, 54], 16: [150, 128, 110] };
const LEVELS = ['easy', 'medium', 'hard'];
export interface SudokuState {
  /** Seitenlänge (fehlt in alten Spielständen: 9) */
  n?: number;
  puzzle: number[];
  solution: number[];
  coop: boolean;
  help: boolean;
  grids: number[][];
  started: number;
  /** Zeit in ms je Platz, -1 = aufgegeben, null = spielt noch */
  done: (number | null)[];
  log: LogEntry[];
}
const gridOf = (s: SudokuState, seat: number) => s.grids[s.coop ? 0 : seat];

const plain: GameEngine<SudokuState> = {
  id: 'sudoku',
  min: 1,
  max: 8,
  bots: false,
  options: { size: [9, 4, 6, 12, 16], level: LEVELS, mode: ['race', 'coop'], help: [true, false] },
  setup(n, o, rng, now) {
    const coop = o.mode === 'coop';
    const size = Number(o.size);
    const { puzzle, solution } = generate(CLUES[size][LEVELS.indexOf(String(o.level))], rng, size);
    return {
      n: size, puzzle, solution, coop, help: o.help === true, grids: range(coop ? 1 : n).map(() => [...puzzle]),
      started: now, done: Array(n).fill(null), log: [],
    };
  },
  active: (s) => range(s.done.length).filter((i) => s.done[i] === null),
  move(s, seat, m, _rng, now) {
    if (m?.t === 'giveup') {
      s.done[seat] = -1;
      log(s, seat, 'gives up');
      return;
    }
    const i = index(m?.i, s.puzzle.length);
    const v = index(m?.v, (s.n ?? 9) + 1);
    if (s.puzzle[i]) fail('This number is given');
    const g = gridOf(s, seat);
    g[i] = v;
    if (g.every((x, j) => x === s.solution[j])) {
      if (s.coop) s.done = s.done.map((d) => d ?? now - s.started);
      else s.done[seat] = now - s.started;
      log(s, s.coop ? null : seat, s.coop ? 'Solved together!' : 'has solved the puzzle');
    }
  },
  view: (s, seat) => {
    const g = seat === null ? (s.coop ? s.grids[0] : s.puzzle) : gridOf(s, seat);
    const over = s.done.every((d) => d !== null);
    return {
      n: s.n ?? 9, box: BOXES[s.n ?? 9], puzzle: s.puzzle, grid: g, coop: s.coop, help: s.help, started: s.started, done: s.done,
      wrong: s.help ? range(g.length).filter((i) => g[i] && g[i] !== s.solution[i]) : [],
      progress: s.done.map((_, p) => gridOf(s, p).filter((x, i) => x && !s.puzzle[i] && (!s.help || x === s.solution[i])).length),
      open: s.puzzle.filter((x) => !x).length,
      solution: over || (seat !== null && s.done[seat] !== null) ? s.solution : null,
      log: s.log,
    };
  },
  result: (s) => {
    if (s.done.some((d) => d === null)) return null;
    const times = s.done.filter((d) => d! >= 0) as number[];
    if (!times.length) return { winners: [], reason: 'Nobody solved the puzzle' };
    const top = Math.min(...times);
    return { winners: range(s.done.length).filter((i) => s.done[i] === top), reason: 'Puzzle solved' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const sudoku = withEndless(plain, { key: 'series', solved: (s) => s.done.some((d) => d !== null && d >= 0) });
