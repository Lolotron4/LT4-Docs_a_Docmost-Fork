// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Schach mit allen Regeln: Rochade, en passant, Umwandlung, Matt, Patt,
// dreifache Wiederholung, 50 Züge, zu wenig Material, Remis-Angebot.
import { fail, GameEngine, index, log, LogEntry, pick, Rng } from '../types';

// Feld 0 = a8 … 63 = h1. Großbuchstaben = Weiß (Platz 0), klein = Schwarz (Platz 1).
export interface ChessState {
  board: string; // 64 Zeichen, '.' = leer
  turn: 0 | 1;
  castle: string; // Teilmenge von KQkq
  ep: number; // Zielfeld für en passant, -1 = keins
  half: number;
  seen: Record<string, number>;
  last: [number, number] | null;
  offer: number | null;
  taken: string;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
interface Move {
  from: number;
  to: number;
  promo?: string;
}
type Pos = Pick<ChessState, 'board' | 'turn' | 'castle' | 'ep'>;

const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const sideOf = (p: string) => (p === '.' ? -1 : p < 'a' ? 0 : 1);
const at = (r: number, c: number) => (r < 0 || c < 0 || r > 7 || c > 7 ? -1 : r * 8 + c);
export const squareName = (i: number) => 'abcdefgh'[i % 8] + (8 - (i >> 3));

function attacked(b: string, sq: number, by: number): boolean {
  const r = sq >> 3;
  const c = sq % 8;
  const is = (i: number, kinds: string) =>
    i >= 0 && sideOf(b[i]) === by && kinds.includes(b[i].toLowerCase());
  const pr = by === 0 ? r + 1 : r - 1;
  if (is(at(pr, c - 1), 'p') || is(at(pr, c + 1), 'p')) return true;
  if (KNIGHT.some(([dr, dc]) => is(at(r + dr, c + dc), 'n'))) return true;
  for (const [dirs, kinds] of [[DIAG, 'bq'], [LINE, 'rq']] as [number[][], string][]) {
    for (const [dr, dc] of dirs) {
      for (let k = 1; k < 8; k++) {
        const i = at(r + dr * k, c + dc * k);
        if (i < 0) break;
        if (b[i] === '.') continue;
        if (is(i, kinds) || (k === 1 && is(i, 'k'))) return true;
        break;
      }
    }
  }
  return false;
}

export function inCheck(b: string, side: number): boolean {
  return attacked(b, b.indexOf(side === 0 ? 'K' : 'k'), 1 - side);
}

function apply(p: Pos, m: Move): Pos {
  const b = p.board.split('');
  const piece = b[m.from];
  const kind = piece.toLowerCase();
  b[m.to] = m.promo ? (p.turn === 0 ? m.promo.toUpperCase() : m.promo) : piece;
  b[m.from] = '.';
  if (kind === 'p' && m.to === p.ep) b[m.to + (p.turn === 0 ? 8 : -8)] = '.';
  if (kind === 'k' && Math.abs(m.to - m.from) === 2) {
    const right = m.to > m.from;
    b[right ? m.to - 1 : m.to + 1] = b[right ? m.to + 1 : m.to - 2];
    b[right ? m.to + 1 : m.to - 2] = '.';
  }
  let castle = p.castle;
  for (const [sq, flags] of [[60, 'KQ'], [4, 'kq'], [63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']] as [number, string][]) {
    if (m.from === sq || m.to === sq) for (const f of flags) castle = castle.replace(f, '');
  }
  return {
    board: b.join(''),
    turn: (1 - p.turn) as 0 | 1,
    castle,
    ep: kind === 'p' && Math.abs(m.to - m.from) === 16 ? (m.to + m.from) / 2 : -1,
  };
}

export function legalMoves(p: Pos): Move[] {
  const b = p.board;
  const me = p.turn;
  const out: Move[] = [];
  const add = (from: number, to: number) => {
    const row = to >> 3;
    if (b[from].toLowerCase() === 'p' && (row === 0 || row === 7)) {
      for (const promo of 'qrbn') out.push({ from, to, promo });
    } else out.push({ from, to });
  };
  for (let i = 0; i < 64; i++) {
    if (sideOf(b[i]) !== me) continue;
    const r = i >> 3;
    const c = i % 8;
    const kind = b[i].toLowerCase();
    if (kind === 'p') {
      const d = me === 0 ? -1 : 1;
      const one = at(r + d, c);
      if (one >= 0 && b[one] === '.') {
        add(i, one);
        const two = at(r + 2 * d, c);
        if (r === (me === 0 ? 6 : 1) && b[two] === '.') add(i, two);
      }
      for (const dc of [-1, 1]) {
        const t = at(r + d, c + dc);
        if (t >= 0 && (sideOf(b[t]) === 1 - me || t === p.ep)) add(i, t);
      }
      continue;
    }
    const step = kind === 'n' ? KNIGHT : kind === 'b' ? DIAG : kind === 'r' ? LINE : [...DIAG, ...LINE];
    const far = kind === 'n' || kind === 'k' ? 1 : 7;
    for (const [dr, dc] of step) {
      for (let k = 1; k <= far; k++) {
        const t = at(r + dr * k, c + dc * k);
        if (t < 0 || sideOf(b[t]) === me) break;
        add(i, t);
        if (b[t] !== '.') break;
      }
    }
    if (kind === 'k' && !attacked(b, i, 1 - me)) {
      const [k, q] = me === 0 ? 'KQ' : 'kq';
      if (p.castle.includes(k) && b[i + 1] === '.' && b[i + 2] === '.' && !attacked(b, i + 1, 1 - me)) {
        add(i, i + 2);
      }
      if (
        p.castle.includes(q) &&
        b[i - 1] === '.' && b[i - 2] === '.' && b[i - 3] === '.' &&
        !attacked(b, i - 1, 1 - me)
      ) {
        add(i, i - 2);
      }
    }
  }
  return out.filter((m) => !inCheck(apply(p, m).board, me));
}

/** Zugfolgen zählen (nur für Tests: bekannte Vergleichswerte). */
export function perft(p: Pos, depth: number): number {
  const moves = legalMoves(p);
  if (depth <= 1) return moves.length;
  return moves.reduce((n, m) => n + perft(apply(p, m), depth - 1), 0);
}

function insufficient(b: string): boolean {
  const rest = b.replace(/[.kK]/g, '');
  if (rest.length <= 1) return !/[pqr]/i.test(rest);
  // nur Läufer auf derselben Feldfarbe
  if (/[^bB]/.test(rest)) return false;
  const colors = new Set<number>();
  for (let i = 0; i < 64; i++) if (b[i] === 'b' || b[i] === 'B') colors.add(((i >> 3) + i) % 2);
  return colors.size === 1;
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0, '.': 0 };
function material(b: string, side: number): number {
  let n = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p === '.') continue;
    const r = i >> 3;
    const c = i % 8;
    const center = (3.5 - Math.abs(3.5 - c) + (3.5 - Math.abs(3.5 - r))) * (p.toLowerCase() === 'k' ? -0.02 : 0.03);
    n += (sideOf(p) === side ? 1 : -1) * (VALUE[p.toLowerCase()] + center);
  }
  return n;
}
/** Bewertung aus Sicht der Person am Zug, Schlagfolgen werden etwas weiter gerechnet. */
function search(p: Pos, depth: number, alpha: number, beta: number): number {
  if (depth <= -3) return material(p.board, p.turn);
  let moves = legalMoves(p);
  if (!moves.length) return inCheck(p.board, p.turn) ? -1000 - depth : 0;
  if (depth <= 0) {
    const stand = material(p.board, p.turn);
    if (stand >= beta) return stand;
    alpha = Math.max(alpha, stand);
    moves = moves.filter((m) => p.board[m.to] !== '.');
  }
  const gain = (m: Move) => VALUE[p.board[m.to].toLowerCase()];
  moves.sort((a, b) => gain(b) - gain(a));
  for (const m of moves) {
    const v = -search(apply(p, m), depth - 1, -beta, -alpha);
    if (v >= beta) return v;
    alpha = Math.max(alpha, v);
  }
  return alpha;
}

export const chess: GameEngine<ChessState> = {
  id: 'chess',
  min: 2,
  max: 2,
  local: 'open',
  // Gezeichnet in apps/client/src/lt4/games/boards/chess-sets.tsx
  looks: ['classic', 'wood', 'minimal', 'crystal', 'pixel', 'hardware', 'animals', 'space', 'letters'],
  bots: true,
  setup: () => ({
    board: START, turn: 0, castle: 'KQkq', ep: -1, half: 0, seen: {}, last: null,
    offer: null, taken: '', over: null, log: [],
  }),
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
    const from = index(m?.from, 64);
    const to = index(m?.to, 64);
    const found = legalMoves(s).find(
      (x) => x.from === from && x.to === to && (!x.promo || x.promo === (m.promo ?? 'q')),
    );
    if (!found) fail();
    const piece = s.board[from];
    const isPawn = piece.toLowerCase() === 'p';
    const captured = s.board[to] !== '.' ? s.board[to] : isPawn && to === s.ep ? (seat ? 'P' : 'p') : '';
    Object.assign(s, apply(s, found));
    s.taken += captured;
    s.half = isPawn || captured ? 0 : s.half + 1;
    if (s.half === 0) s.seen = {};
    s.last = [from, to];
    if (s.offer === 1 - seat) s.offer = null;
    const key = [s.board, s.turn, s.castle, s.ep].join('|');
    s.seen[key] = (s.seen[key] ?? 0) + 1;
    const check = inCheck(s.board, s.turn);
    const none = !legalMoves(s).length;
    log(s, seat, '{{move}}', {
      move:
        (isPawn ? '' : piece.toUpperCase() + ' ') + squareName(from) + (captured ? '×' : '–') + squareName(to) +
        (found!.promo ? '=' + found!.promo.toUpperCase() : '') + (none && check ? '#' : check ? '+' : ''),
    });
    if (none) s.over = check ? { winners: [seat], reason: 'Checkmate' } : { winners: [], reason: 'Stalemate' };
    else if (s.seen[key] >= 3) s.over = { winners: [], reason: 'Threefold repetition' };
    else if (s.half >= 100) s.over = { winners: [], reason: 'Fifty moves without capture' };
    else if (insufficient(s.board)) s.over = { winners: [], reason: 'Not enough pieces to win' };
  },
  view: (s, seat) => ({
    board: s.board,
    turn: s.turn,
    last: s.last,
    taken: s.taken,
    offer: s.offer,
    check: inCheck(s.board, s.turn) ? s.board.indexOf(s.turn === 0 ? 'K' : 'k') : null,
    legal: !s.over && seat === s.turn ? legalMoves(s) : [],
    log: s.log,
  }),
  result: (s) => s.over,
  auto(s, seat, rng: Rng) {
    if (s.offer === 1 - seat && material(s.board, seat) < -1) return { t: 'accept' };
    const scored = legalMoves(s).map((m) => {
      const next = apply(s, m);
      const repeat = s.seen[[next.board, next.turn, next.castle, next.ep].join('|')] ?? 0;
      return { m, v: -search(next, 1, -2000, 2000) - repeat * 0.5 };
    });
    const top = Math.max(...scored.map((x) => x.v));
    return pick(scored.filter((x) => x.v >= top - 0.05), rng).m;
  },
};
