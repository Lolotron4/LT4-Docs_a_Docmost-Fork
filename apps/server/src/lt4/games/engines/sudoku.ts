// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sudoku: um die Wette (alle dasselbe Rätsel), allein oder gemeinsam auf einem Feld.
import { fail, GameEngine, index, log, LogEntry, range, Rng, shuffle } from '../types';

const PEERS = range(81).map((i) => {
  const r = Math.floor(i / 9);
  const c = i % 9;
  return range(81).filter((j) => {
    const r2 = Math.floor(j / 9);
    const c2 = j % 9;
    return j !== i && (r === r2 || c === c2 || (Math.floor(r / 3) === Math.floor(r2 / 3) && Math.floor(c / 3) === Math.floor(c2 / 3)));
  });
});
const ALL = 0x3fe; // Bits 1–9
const free = (g: number[], i: number) => PEERS[i].reduce((m, j) => (g[j] ? m & ~(1 << g[j]) : m), ALL);
const bits = (m: number) => range(10).filter((d) => m & (1 << d));

/** Zählt Lösungen bis limit; füllt g mit der letzten, wenn keep. */
function solve(g: number[], limit: number, order: (d: number[]) => number[], keep = false): number {
  let bestI = -1;
  let opts: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const o = bits(free(g, i));
    if (!o.length) return 0;
    if (bestI < 0 || o.length < opts.length) {
      bestI = i;
      opts = o;
      if (o.length === 1) break;
    }
  }
  if (bestI < 0) return 1;
  let n = 0;
  for (const d of order(opts)) {
    g[bestI] = d;
    n += solve(g, limit - n, order, keep);
    if (n >= limit) {
      if (!keep) g[bestI] = 0;
      return n;
    }
  }
  g[bestI] = 0;
  return n;
}
export const countSolutions = (puzzle: number[]) => solve([...puzzle], 2, (d) => d);

export function generate(clues: number, rng: Rng): { puzzle: number[]; solution: number[] } {
  const solution = Array(81).fill(0);
  solve(solution, 1, (d) => shuffle(d, rng), true);
  const puzzle = [...solution];
  let left = 81;
  for (const i of shuffle(range(81), rng)) {
    if (left <= clues) break;
    const v = puzzle[i];
    puzzle[i] = 0;
    if (countSolutions(puzzle) > 1) puzzle[i] = v;
    else left--;
  }
  return { puzzle, solution };
}

const CLUES: Record<string, number> = { easy: 42, medium: 33, hard: 26 };
export interface SudokuState {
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

export const sudoku: GameEngine<SudokuState> = {
  id: 'sudoku',
  min: 1,
  max: 8,
  bots: false,
  options: { level: ['easy', 'medium', 'hard'], mode: ['race', 'coop'], help: [true, false] },
  setup(n, o, rng, now) {
    const coop = o.mode === 'coop';
    const { puzzle, solution } = generate(CLUES[String(o.level)], rng);
    return {
      puzzle, solution, coop, help: o.help === true, grids: range(coop ? 1 : n).map(() => [...puzzle]),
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
    const i = index(m?.i, 81);
    const v = index(m?.v, 10);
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
      puzzle: s.puzzle, grid: g, coop: s.coop, help: s.help, started: s.started, done: s.done,
      wrong: s.help ? range(81).filter((i) => g[i] && g[i] !== s.solution[i]) : [],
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
