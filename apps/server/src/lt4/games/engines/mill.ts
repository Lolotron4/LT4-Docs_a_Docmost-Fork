// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mühle: 9 Steine setzen, ziehen, mit 3 Steinen springen.
import { fail, GameEngine, index, log, LogEntry, pick, range } from '../types';

// Punkte 0–7 außen, 8–15 Mitte, 16–23 innen, jeweils im Uhrzeigersinn ab oben links.
const next = (i: number) => (i & ~7) + ((i + 1) & 7);
const prev = (i: number) => (i & ~7) + ((i + 7) & 7);
export const NEIGHBORS: number[][] = range(24).map((i) => {
  const n = [next(i), prev(i)];
  if (i % 2 === 1) {
    if (i >= 8) n.push(i - 8);
    if (i < 16) n.push(i + 8);
  }
  return n;
});
export const MILLS: number[][] = [
  ...[0, 8, 16].flatMap((o) => [0, 2, 4, 6].map((k) => [o + k, o + k + 1, o + ((k + 2) & 7)])),
  ...[1, 3, 5, 7].map((k) => [k, k + 8, k + 16]),
];

export interface MillState {
  board: number[]; // -1 leer, sonst Platz
  hand: [number, number];
  turn: 0 | 1;
  /** Mühle geschlossen: gegnerischen Stein wegnehmen */
  take: boolean;
  quiet: number;
  seen: Record<string, number>;
  last: number[] | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const inMill = (b: number[], i: number) =>
  MILLS.some((m) => m.includes(i) && m.every((x) => b[x] === b[i]));
const count = (b: number[], p: number) => b.filter((x) => x === p).length;
function takeable(b: number[], victim: number): number[] {
  const all = range(24).filter((i) => b[i] === victim);
  const free = all.filter((i) => !inMill(b, i));
  return free.length ? free : all;
}
function steps(s: MillState, me: number): { from: number | null; to: number }[] {
  const empty = range(24).filter((i) => s.board[i] < 0);
  if (s.hand[me] > 0) return empty.map((to) => ({ from: null, to }));
  const mine = range(24).filter((i) => s.board[i] === me);
  const fly = mine.length === 3;
  return mine.flatMap((from) =>
    (fly ? empty : NEIGHBORS[from].filter((t) => s.board[t] < 0)).map((to) => ({ from, to })),
  );
}
function finishTurn(s: MillState) {
  const me = s.turn;
  const other = (1 - me) as 0 | 1;
  s.take = false;
  s.turn = other;
  if (s.hand[other] === 0 && count(s.board, other) < 3) {
    s.over = { winners: [me], reason: 'Only two pieces left' };
  } else if (!steps(s, other).length) {
    s.over = { winners: [me], reason: 'No moves left' };
  } else if (s.hand[0] + s.hand[1] === 0) {
    const key = s.board.join('') + other;
    s.seen[key] = (s.seen[key] ?? 0) + 1;
    if (s.seen[key] >= 3) s.over = { winners: [], reason: 'Threefold repetition' };
    else if (s.quiet >= 100) s.over = { winners: [], reason: 'Too many moves without capture' };
  }
}

export const mill: GameEngine<MillState> = {
  id: 'mill',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  setup: () => ({
    board: Array(24).fill(-1), hand: [9, 9], turn: 0, take: false, quiet: 0, seen: {},
    last: null, over: null, log: [],
  }),
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m) {
    if (s.take) {
      const i = index(m?.take, 24);
      if (!takeable(s.board, 1 - seat).includes(i)) fail('This piece is protected by a mill');
      s.board[i] = -1;
      s.quiet = 0;
      s.seen = {};
      s.last = [i];
      log(s, seat, 'takes a piece');
      finishTurn(s);
      return;
    }
    const to = index(m?.to, 24);
    const from = m?.from ?? null;
    if (!steps(s, seat).some((x) => x.from === from && x.to === to)) fail();
    if (from === null) s.hand[seat]--;
    else {
      s.board[from] = -1;
      s.quiet++;
    }
    s.board[to] = seat;
    s.last = from === null ? [to] : [from, to];
    if (inMill(s.board, to) && takeable(s.board, 1 - seat).length) {
      log(s, seat, 'closes a mill');
      s.take = true;
    } else finishTurn(s);
  },
  view: (s, seat) => ({
    board: s.board, hand: s.hand, turn: s.turn, take: s.take, last: s.last, log: s.log,
    legal: s.over || seat !== s.turn ? [] : s.take ? [] : steps(s, s.turn),
    takeable: !s.over && seat === s.turn && s.take ? takeable(s.board, 1 - s.turn) : [],
  }),
  result: (s) => s.over,
  auto(s, seat, rng) {
    const other = 1 - seat;
    const threat = (b: number[], p: number) =>
      MILLS.filter((m) => m.filter((i) => b[i] === p).length === 2 && m.some((i) => b[i] < 0)).length;
    if (s.take) {
      const opts = takeable(s.board, other).map((i) => {
        const b = [...s.board];
        b[i] = -1;
        return { i, v: -threat(b, other) * 2 + threat(b, seat) };
      });
      const top = Math.max(...opts.map((o) => o.v));
      return { take: pick(opts.filter((o) => o.v === top), rng).i };
    }
    const opts = steps(s, seat).map((m) => {
      const b = [...s.board];
      if (m.from !== null) b[m.from] = -1;
      b[m.to] = seat;
      const block = MILLS.some((x) => x.includes(m.to) && x.every((i) => i === m.to || b[i] === other));
      const free = range(24).filter((i) => b[i] === seat).reduce((n, i) => n + NEIGHBORS[i].filter((t) => b[t] < 0).length, 0);
      return { m, v: (inMill(b, m.to) ? 20 : 0) + (block ? 12 : 0) + threat(b, seat) * 3 - threat(b, other) * 3 + free * 0.2 };
    });
    const top = Math.max(...opts.map((o) => o.v));
    return pick(opts.filter((o) => o.v >= top - 0.1), rng).m;
  },
};
