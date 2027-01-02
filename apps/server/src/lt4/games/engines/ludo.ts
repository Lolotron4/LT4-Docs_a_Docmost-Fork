// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Ludo": Laufspiel mit vier Figuren pro Person auf einem Stern mit
// 4, 6 oder 8 Armen, für 2 bis 8 Personen.
import { best, DICE_OPTION, fail, GameEngine, index, log, LogEntry, pick, range, rollDice } from '../types';

const PAWNS = 4;
export interface LudoState {
  /** eigene Würfel: Ergebnisse werden eingegeben */
  own?: boolean;
  arms: number;
  /** Arm (Farbe) je Platz */
  arm: number[];
  /** Fortschritt je Figur: -1 im Haus, 0 … L-1 auf der Bahn, L … L+3 im Ziel */
  pawns: number[][];
  turn: number;
  die: number | null;
  /** letzter Wurf zum Anzeigen */
  shown: { seat: number; die: number } | null;
  tries: number;
  last: { seat: number; pawn: number; from: number; to: number } | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const trackLen = (s: LudoState) => s.arms * 10;
const cell = (s: LudoState, seat: number, p: number) => (s.arm[seat] * 10 + p) % trackLen(s);

export function ludoMoves(s: LudoState, seat: number, die: number): number[] {
  const L = trackLen(s);
  const own = s.pawns[seat];
  const target = (p: number) => (p < 0 ? (die === 6 ? 0 : null) : p + die);
  const ok = (i: number) => {
    const p = own[i];
    const t = target(p);
    if (t === null || t >= L + PAWNS || own.includes(t)) return false;
    // Im Ziel wird nicht übersprungen
    return !own.some((q) => q >= L && q > p && q < t);
  };
  const legal = range(PAWNS).filter(ok);
  // Haus geht vor: bei 6 einsetzen, Startfeld freimachen
  if (own.includes(-1)) {
    const enter = legal.filter((i) => own[i] < 0);
    if (enter.length) return [enter[0]];
    const start = legal.filter((i) => own[i] === 0);
    if (start.length) return start;
  }
  return legal;
}
/** Keine Figur kann sich ohne 6 bewegen: dreimal würfeln. */
function stuck(s: LudoState, seat: number): boolean {
  const L = trackLen(s);
  return range(5).every((k) => !ludoMoves(s, seat, k + 1).length) && s.pawns[seat].every((p) => p < 0 || p >= L);
}
function nextTurn(s: LudoState) {
  s.turn = (s.turn + 1) % s.pawns.length;
  s.die = null;
  s.tries = stuck(s, s.turn) ? 3 : 1;
}

export const ludo: GameEngine<LudoState> = {
  id: 'ludo',
  min: 2,
  max: 8,
  local: 'open',
  bots: true,
  options: { board: ['auto', 4, 6, 8], dice: DICE_OPTION },
  setup(n, o, rng) {
    const fit = n <= 4 ? 4 : n <= 6 ? 6 : 8;
    const arms = Math.max(fit, o.board === 'auto' ? 0 : Number(o.board));
    const s: LudoState = {
      own: o.dice === 'own',
      arms,
      arm: range(n).map((i) => Math.floor((i * arms) / n)),
      pawns: range(n).map(() => Array(PAWNS).fill(-1)),
      turn: rng.int(n), die: null, shown: null, tries: 3, last: null, over: null, log: [],
    };
    log(s, s.turn, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    if (s.die === null) {
      if (m?.t !== 'roll') fail('Roll the dice first');
      const [die] = rollDice(1, rng, s.own, m.dice);
      s.shown = { seat, die };
      s.tries--;
      if (ludoMoves(s, seat, die).length) {
        s.die = die;
        return;
      }
      log(s, seat, 'rolls {{n}} and cannot move', { n: die });
      if (die === 6) s.tries = 1;
      else if (s.tries <= 0) nextTurn(s);
      return;
    }
    const i = index(m?.pawn, PAWNS);
    const die = s.die;
    if (!ludoMoves(s, seat, die).includes(i)) fail();
    const L = trackLen(s);
    const from = s.pawns[seat][i];
    const to = from < 0 ? 0 : from + die;
    s.pawns[seat][i] = to;
    s.last = { seat, pawn: i, from, to };
    if (to < L) {
      s.pawns.forEach((ps, other) => {
        if (other === seat) return;
        ps.forEach((p, j) => {
          if (p >= 0 && p < L && cell(s, other, p) === cell(s, seat, to)) {
            ps[j] = -1;
            log(s, seat, 'sends a pawn of {{other}} home', { other });
          }
        });
      });
    }
    if (s.pawns[seat].every((p) => p >= L)) {
      s.over = { winners: [seat], reason: 'All pawns are home' };
      return;
    }
    s.die = null;
    if (die === 6) s.tries = 1;
    else nextTurn(s);
  },
  view: (s, seat) => ({
    arms: s.arms, arm: s.arm, pawns: s.pawns, turn: s.turn, die: s.die, shown: s.shown, tries: s.tries,
    last: s.last, log: s.log,
    legal: !s.over && seat === s.turn && s.die !== null ? ludoMoves(s, s.turn, s.die) : [],
  }),
  result: (s) =>
    s.over && { ...s.over, scores: s.pawns.map((ps) => ps.filter((p) => p >= trackLen(s)).length) },
  auto(s, seat, rng) {
    if (s.die === null) return { t: 'roll' };
    const L = trackLen(s);
    const opts = ludoMoves(s, seat, s.die);
    const v = opts.map((i) => {
      const p = s.pawns[seat][i];
      const t = p < 0 ? 0 : p + s.die!;
      const hits =
        t < L && s.pawns.some((ps, o) => o !== seat && ps.some((q) => q >= 0 && q < L && cell(s, o, q) === cell(s, seat, t)));
      return (hits ? 100 : 0) + (t >= L && p < L ? 50 : 0) + (p >= L ? -20 : p / L) ;
    });
    return { pawn: opts[pick(best(v), rng)] };
  },
};
