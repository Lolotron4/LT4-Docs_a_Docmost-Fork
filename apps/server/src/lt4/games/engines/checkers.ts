// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dame (deutsche Regeln): 8×8, Schlagzwang, Steine schlagen nur vorwärts,
// Damen ziehen und schlagen beliebig weit.
import { fail, GameEngine, log, LogEntry, pick } from '../types';
import { squareName } from './chess';

// w/W = Weiß Stein/Dame (Platz 0, zieht nach oben), b/B = Schwarz (Platz 1)
export interface CheckersState {
  board: string;
  turn: 0 | 1;
  quiet: number;
  last: number[] | null;
  offer: number | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
interface Path {
  path: number[];
  takes: number[];
}
const sideOf = (p: string) => (p === '.' ? -1 : p.toLowerCase() === 'w' ? 0 : 1);
const at = (r: number, c: number) => (r < 0 || c < 0 || r > 7 || c > 7 ? -1 : r * 8 + c);

function captures(b: string, from: number, me: number): Path[] {
  const king = b[from] === 'W' || b[from] === 'B';
  const fwd = me === 0 ? -1 : 1;
  const out: Path[] = [];
  const walk = (pos: number, path: number[], takes: number[]) => {
    let more = false;
    const r = pos >> 3;
    const c = pos % 8;
    for (const dr of king ? [-1, 1] : [fwd]) {
      for (const dc of [-1, 1]) {
        let k = 1;
        const free = (i: number) => i >= 0 && (b[i] === '.' || i === from);
        if (king) while (free(at(r + dr * k, c + dc * k))) k++;
        const hit = at(r + dr * k, c + dc * k);
        if (hit < 0 || sideOf(b[hit]) !== 1 - me || takes.includes(hit)) continue;
        for (let j = k + 1; ; j++) {
          const land = at(r + dr * j, c + dc * j);
          if (!free(land)) break;
          more = true;
          walk(land, [...path, land], [...takes, hit]);
          if (!king) break;
        }
      }
    }
    if (!more && takes.length) out.push({ path, takes });
  };
  walk(from, [from], []);
  return out;
}

export function checkersMoves(b: string, me: number): Path[] {
  const mine = [...Array(64).keys()].filter((i) => sideOf(b[i]) === me);
  const caps = mine.flatMap((i) => captures(b, i, me));
  if (caps.length) return caps;
  return mine.flatMap((i) => {
    const king = b[i] === 'W' || b[i] === 'B';
    const res: Path[] = [];
    for (const dr of king ? [-1, 1] : [me === 0 ? -1 : 1]) {
      for (const dc of [-1, 1]) {
        for (let k = 1; k < (king ? 8 : 2); k++) {
          const t = at((i >> 3) + dr * k, (i % 8) + dc * k);
          if (t < 0 || b[t] !== '.') break;
          res.push({ path: [i, t], takes: [] });
        }
      }
    }
    return res;
  });
}

function apply(b: string, me: number, m: Path): string {
  const a = b.split('');
  const to = m.path[m.path.length - 1];
  let p = a[m.path[0]];
  a[m.path[0]] = '.';
  for (const t of m.takes) a[t] = '.';
  if (to >> 3 === (me === 0 ? 0 : 7)) p = p.toUpperCase();
  a[to] = p;
  return a.join('');
}

function value(b: string, me: number): number {
  let n = 0;
  for (let i = 0; i < 64; i++) {
    if (b[i] === '.') continue;
    const side = sideOf(b[i]);
    const king = b[i] === 'W' || b[i] === 'B';
    const adv = side === 0 ? 7 - (i >> 3) : i >> 3;
    n += (side === me ? 1 : -1) * (king ? 3 : 1 + adv * 0.03);
  }
  return n;
}
function search(b: string, me: number, depth: number, alpha: number, beta: number): number {
  const moves = checkersMoves(b, me);
  if (!moves.length) return -100 - depth;
  if (depth <= 0 && !moves[0].takes.length) return value(b, me);
  if (depth <= -4) return value(b, me);
  for (const m of moves) {
    alpha = Math.max(alpha, -search(apply(b, me, m), 1 - me, depth - 1, -beta, -alpha));
    if (alpha >= beta) break;
  }
  return alpha;
}

export const checkers: GameEngine<CheckersState> = {
  id: 'checkers',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  setup: () => {
    let board = '';
    for (let i = 0; i < 64; i++) {
      const r = i >> 3;
      const dark = (r + i) % 2 === 1;
      board += dark && r < 3 ? 'b' : dark && r > 4 ? 'w' : '.';
    }
    return { board, turn: 0, quiet: 0, last: null, offer: null, over: null, log: [] };
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m) {
    if (m?.t === 'offer') {
      if (s.offer === seat) fail();
      s.offer = seat;
      log(s, seat, 'offers a draw');
      return;
    }
    if (m?.t === 'accept') {
      if (s.offer !== 1 - seat) fail();
      s.over = { winners: [], reason: 'Draw agreed' };
      return;
    }
    const want = Array.isArray(m?.path) ? m.path.join() : '';
    const found = checkersMoves(s.board, seat).find((p) => p.path.join() === want);
    if (!found) fail();
    const man = s.board[found!.path[0]] === s.board[found!.path[0]].toLowerCase();
    s.board = apply(s.board, seat, found!);
    s.quiet = man || found!.takes.length ? 0 : s.quiet + 1;
    s.last = found!.path;
    if (s.offer === 1 - seat) s.offer = null;
    log(s, seat, '{{move}}', { move: found!.path.map(squareName).join(found!.takes.length ? '×' : '–') });
    s.turn = (1 - seat) as 0 | 1;
    if (!checkersMoves(s.board, s.turn).length) {
      const left = [...s.board].some((p) => sideOf(p) === s.turn);
      s.over = { winners: [seat], reason: left ? 'No moves left' : 'All pieces captured' };
    } else if (s.quiet >= 30) s.over = { winners: [], reason: 'Too many moves without capture' };
  },
  view: (s, seat) => ({
    board: s.board, turn: s.turn, last: s.last, offer: s.offer,
    legal: !s.over && seat === s.turn ? checkersMoves(s.board, s.turn) : [],
    log: s.log,
  }),
  result: (s) => s.over,
  auto(s, seat, rng) {
    if (s.offer === 1 - seat && value(s.board, seat) < 0) return { t: 'accept' };
    const scored = checkersMoves(s.board, seat).map((m) => ({
      m, v: -search(apply(s.board, seat, m), 1 - seat, 3, -1000, 1000),
    }));
    const top = Math.max(...scored.map((x) => x.v));
    return { path: pick(scored.filter((x) => x.v >= top - 0.02), rng).m.path };
  },
};
