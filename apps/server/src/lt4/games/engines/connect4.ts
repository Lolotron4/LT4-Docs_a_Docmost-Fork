// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Vier in einer Reihe: Steine fallen in 7 Spalten.
import { fail, GameEngine, index, log, LogEntry, pick, range } from '../types';

const W = 7;
const H = 6;
export interface Connect4State {
  board: number[]; // Zeile 0 oben
  turn: 0 | 1;
  last: number | null;
  line: number[];
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const LINES: number[][] = [];
for (let r = 0; r < H; r++)
  for (let c = 0; c < W; c++)
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const er = r + 3 * dr;
      const ec = c + 3 * dc;
      if (er < H && ec >= 0 && ec < W) LINES.push(range(4).map((k) => (r + k * dr) * W + c + k * dc));
    }
const lineOf = (b: number[]) => LINES.find((l) => b[l[0]] >= 0 && l.every((i) => b[i] === b[l[0]])) ?? null;
const drop = (b: number[], c: number) => {
  for (let r = H - 1; r >= 0; r--) if (b[r * W + c] < 0) return r * W + c;
  return -1;
};
const open = (b: number[]) => [3, 2, 4, 1, 5, 0, 6].filter((c) => b[c] < 0);
function score(b: number[], me: number): number {
  let n = 0;
  for (const l of LINES) {
    const a = l.filter((i) => b[i] === me).length;
    const o = l.filter((i) => b[i] === 1 - me).length;
    if (a && !o) n += a * a;
    if (o && !a) n -= o * o;
  }
  return n;
}
function search(b: number[], me: number, depth: number, alpha: number, beta: number): number {
  if (lineOf(b)) return -10_000 - depth;
  const cols = open(b);
  if (!cols.length) return 0;
  if (!depth) return score(b, me);
  for (const c of cols) {
    const i = drop(b, c);
    b[i] = me;
    alpha = Math.max(alpha, -search(b, 1 - me, depth - 1, -beta, -alpha));
    b[i] = -1;
    if (alpha >= beta) break;
  }
  return alpha;
}

export const connect4: GameEngine<Connect4State> = {
  id: 'connect4',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  setup: () => ({ board: Array(W * H).fill(-1), turn: 0, last: null, line: [], over: null, log: [] }),
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m) {
    const c = index(m?.col, W);
    const i = drop(s.board, c);
    if (i < 0) fail('This column is full');
    s.board[i] = seat;
    s.last = i;
    s.turn = (1 - seat) as 0 | 1;
    log(s, seat, 'plays column {{n}}', { n: c + 1 });
    const line = lineOf(s.board);
    if (line) {
      s.line = line;
      s.over = { winners: [seat], reason: 'Four in a row' };
    } else if (!open(s.board).length) s.over = { winners: [], reason: 'The board is full' };
  },
  view: (s) => ({ board: s.board, turn: s.turn, last: s.last, line: s.line, log: s.log }),
  result: (s) => s.over,
  auto(s, seat, rng) {
    const b = [...s.board];
    const opts = open(b).map((c) => {
      const i = drop(b, c);
      b[i] = seat;
      const v = -search(b, 1 - seat, 4, -1e6, 1e6);
      b[i] = -1;
      return { c, v };
    });
    const top = Math.max(...opts.map((o) => o.v));
    return { col: pick(opts.filter((o) => o.v === top), rng).c };
  },
};
