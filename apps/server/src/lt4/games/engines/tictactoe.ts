// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Tic-Tac-Toe: drei in einer Reihe auf 3×3, auf Wunsch mehrere Runden.
import { best, fail, GameEngine, index, log, LogEntry, newPause, Pause, pauseReady, pick, range, waiting } from '../types';

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];
export interface TicTacToeState {
  board: number[]; // -1 leer
  turn: 0 | 1;
  line: number[];
  round: number;
  rounds: number;
  score: number[];
  pause: Pause | null;
  over: boolean;
  log: LogEntry[];
}
const lineOf = (b: number[]) => LINES.find((l) => b[l[0]] >= 0 && l.every((i) => b[i] === b[l[0]])) ?? null;
const free = (b: number[]) => range(9).filter((i) => b[i] < 0);
function search(b: number[], me: number): number {
  if (lineOf(b)) return -1;
  const open = free(b);
  if (!open.length) return 0;
  return Math.max(
    ...open.map((i) => {
      b[i] = me;
      const v = -search(b, 1 - me);
      b[i] = -1;
      return v;
    }),
  );
}
function startRound(s: TicTacToeState) {
  s.board = Array(9).fill(-1);
  s.line = [];
  s.pause = null;
  s.turn = (s.round % 2) as 0 | 1;
}

export const tictactoe: GameEngine<TicTacToeState> = {
  id: 'tictactoe',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  options: { rounds: [1, 3, 5] },
  setup(_n, o) {
    const s: TicTacToeState = {
      board: [], turn: 0, line: [], round: 0, rounds: Number(o.rounds), score: [0, 0], pause: null, over: false, log: [],
    };
    startRound(s);
    return s;
  },
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : [s.turn]),
  move(s, seat, m, _rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m)) startRound(s);
      return;
    }
    const i = index(m?.cell, 9);
    if (s.board[i] >= 0) fail('This field is taken');
    s.board[i] = seat;
    s.turn = (1 - seat) as 0 | 1;
    const line = lineOf(s.board);
    if (!line && free(s.board).length) return;
    if (line) {
      s.line = line;
      s.score[seat]++;
      log(s, seat, 'wins round {{n}}', { n: s.round + 1 });
    } else log(s, null, 'Round {{n}} is a draw', { n: s.round + 1 });
    s.round++;
    if (s.round >= s.rounds) s.over = true;
    else s.pause = newPause([false, false], now);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, now) {
    if (!s.pause || now < s.pause.until) return false;
    startRound(s);
    return true;
  },
  view: (s) => ({
    board: s.board, turn: s.pause || s.over ? null : s.turn, line: s.line, round: s.round, rounds: s.rounds,
    score: s.score, pause: s.pause, log: s.log,
  }),
  result(s) {
    if (!s.over) return null;
    const winners = s.score[0] === s.score[1] ? [] : best(s.score);
    return s.rounds > 1
      ? { winners, scores: s.score, reason: 'All rounds played' }
      : { winners, reason: winners.length ? 'Three in a row' : 'The board is full' };
  },
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next' };
    const open = free(s.board);
    // Ab und zu ein zufälliger Zug, sonst wäre der Computer unschlagbar
    if (rng.int(5) === 0 || open.length === 9) return { cell: pick(open, rng) };
    const b = [...s.board];
    const v = open.map((i) => {
      b[i] = seat;
      const r = -search(b, 1 - seat);
      b[i] = -1;
      return r;
    });
    return { cell: open[pick(best(v), rng)] };
  },
};
