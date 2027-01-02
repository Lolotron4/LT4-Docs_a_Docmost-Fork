// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Reversi: Steine einschließen und umdrehen. Wer nicht setzen kann, wird übersprungen.
import { best, fail, GameEngine, index, log, LogEntry, pick, range } from '../types';

const N = 8;
export interface ReversiState {
  board: number[];
  turn: number;
  last: number | null;
  flipped: number[];
  passed: number | null;
  over: boolean;
  level: string;
  log: LogEntry[];
}
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
/** Steine, die umgedreht werden, wenn me auf i setzt (leer = verboten) */
export function reversiFlips(b: number[], i: number, me: number): number[] {
  if (b[i] >= 0) return [];
  const out: number[] = [];
  for (const [dy, dx] of DIRS) {
    const line: number[] = [];
    let x = (i % N) + dx;
    let y = Math.floor(i / N) + dy;
    while (x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === 1 - me) {
      line.push(y * N + x);
      x += dx;
      y += dy;
    }
    if (line.length && x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === me) out.push(...line);
  }
  return out;
}
export const reversiMoves = (b: number[], me: number) => range(N * N).filter((i) => reversiFlips(b, i, me).length);
const put = (b: number[], i: number, me: number) => {
  const n = [...b];
  for (const k of [i, ...reversiFlips(b, i, me)]) n[k] = me;
  return n;
};
// Ecken sind viel wert, die Felder daneben gefährlich
const ROW = [[100, -20, 10, 5], [-20, -40, -2, -2], [10, -2, 1, 1], [5, -2, 1, 0]];
const WEIGHT = range(N * N).map((i) => {
  const [x, y] = [i % N, Math.floor(i / N)];
  return ROW[Math.min(y, N - 1 - y)][Math.min(x, N - 1 - x)];
});
const count = (b: number[], me: number) => b.filter((v) => v === me).length;
function rate(b: number[], me: number): number {
  return b.reduce((a, v, i) => a + (v < 0 ? 0 : v === me ? WEIGHT[i] : -WEIGHT[i]), 0) + 6 * (reversiMoves(b, me).length - reversiMoves(b, 1 - me).length);
}
function search(b: number[], me: number, depth: number, alpha: number, beta: number, passed = false): number {
  if (!depth) return rate(b, me);
  const moves = reversiMoves(b, me).sort((p, q) => WEIGHT[q] - WEIGHT[p]);
  if (!moves.length) return passed ? (count(b, me) - count(b, 1 - me)) * 1000 : -search(b, 1 - me, depth, -beta, -alpha, true);
  for (const i of moves) {
    alpha = Math.max(alpha, -search(put(b, i, me), 1 - me, depth - 1, -beta, -alpha));
    if (alpha >= beta) break;
  }
  return alpha;
}
const cell = (i: number) => 'ABCDEFGH'[i % N] + (Math.floor(i / N) + 1);

export const reversi: GameEngine<ReversiState> = {
  id: 'reversi',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  options: { level: ['medium', 'easy', 'hard'] },
  setup(_n, o) {
    const board = Array(N * N).fill(-1);
    board[27] = board[36] = 1;
    board[28] = board[35] = 0;
    return { board, turn: 0, last: null, flipped: [], passed: null, over: false, level: String(o.level), log: [] };
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m) {
    const i = index(m?.i, N * N);
    const flips = reversiFlips(s.board, i, seat);
    if (!flips.length) fail('You must turn over at least one piece');
    s.board = put(s.board, i, seat);
    s.last = i;
    s.flipped = flips;
    s.passed = null;
    log(s, seat, 'plays {{move}} and turns {{n}}', { move: cell(i), n: flips.length });
    if (reversiMoves(s.board, 1 - seat).length) s.turn = 1 - seat;
    else if (reversiMoves(s.board, seat).length) {
      s.passed = 1 - seat;
      log(s, 1 - seat, 'cannot move and is skipped');
    } else s.over = true;
  },
  view: (s) => ({ board: s.board, turn: s.turn, last: s.last, flipped: s.flipped, passed: s.passed, log: s.log, moves: s.over ? [] : reversiMoves(s.board, s.turn), count: [0, 1].map((p) => count(s.board, p)) }),
  result(s) {
    if (!s.over) return null;
    const scores = [0, 1].map((p) => count(s.board, p));
    return { winners: scores[0] === scores[1] ? [] : best(scores), scores, reason: 'Most pieces win' };
  },
  auto(s, seat, rng) {
    const moves = reversiMoves(s.board, seat);
    if (s.level === 'easy' && rng.int(2)) return { i: pick(moves, rng) };
    const depth = s.level === 'hard' ? 4 : s.level === 'medium' ? 2 : 0;
    const rated = moves.map((i) => ({ i, v: -search(put(s.board, i, seat), 1 - seat, depth, -1e9, 1e9) }));
    const top = Math.max(...rated.map((r) => r.v));
    return { i: pick(rated.filter((r) => r.v === top), rng).i };
  },
};
