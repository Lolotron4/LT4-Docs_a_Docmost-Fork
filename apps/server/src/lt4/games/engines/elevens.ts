// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Elferreihe": Reihen von der 11 aus nach unten bis 1 und nach oben bis 20 anlegen.
import { fail, GameEngine, index, log, LogEntry, pick, best, range, Rng, shuffle } from '../types';

// Karte = Farbe (0–3) * 20 + Zahl-1
const col = (c: number) => Math.floor(c / 20);
const num = (c: number) => (c % 20) + 1;
export interface ElevensState {
  hands: number[][];
  deck: number[];
  rows: ([number, number] | null)[];
  turn: number;
  played: number;
  draws: number;
  last: number[];
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const fits = (s: ElevensState, c: number) => {
  const r = s.rows[col(c)];
  return r ? num(c) === r[0] - 1 || num(c) === r[1] + 1 : num(c) === 11;
};
const playable = (s: ElevensState, seat: number) => range(s.hands[seat].length).filter((i) => fits(s, s.hands[seat][i]));
const next = (s: ElevensState) => {
  s.turn = (s.turn + 1) % s.hands.length;
  s.played = 0;
  s.draws = 0;
  s.last = [];
};

export const elevens: GameEngine<ElevensState> = {
  id: 'elevens',
  min: 2,
  max: 6,
  local: 'hidden',
  bots: true,
  setup(n, _o, rng: Rng) {
    const deck = shuffle(range(80), rng);
    const size = [0, 0, 20, 20, 15, 12, 10][n];
    const hands = range(n).map(() => deck.splice(0, size).sort((a, b) => a - b));
    const s: ElevensState = { hands, deck, rows: [null, null, null, null], turn: 0, played: 0, draws: 0, last: [], over: null, log: [] };
    for (const c of range(4)) {
      const who = hands.findIndex((h) => h.includes(c * 20 + 10));
      if (who >= 0) {
        s.turn = who;
        break;
      }
    }
    log(s, s.turn, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    const hand = s.hands[seat];
    if (m?.t === 'draw') {
      if (playable(s, seat).length || s.played) fail('You can play a card');
      if (s.deck.length) {
        hand.push(s.deck.pop()!);
        hand.sort((a, b) => a - b);
        s.draws++;
      }
      if (!playable(s, seat).length && (s.draws >= 3 || !s.deck.length)) {
        log(s, seat, 'draws {{n}} cards and passes', { n: s.draws });
        next(s);
      }
      return;
    }
    if (m?.t === 'end') {
      if (!s.played) fail('Play at least one card');
      next(s);
      return;
    }
    const i = index(m?.card, hand.length);
    if (!fits(s, hand[i])) fail('This card does not fit');
    const c = hand.splice(i, 1)[0];
    const r = s.rows[col(c)];
    s.rows[col(c)] = r ? [Math.min(r[0], num(c)), Math.max(r[1], num(c))] : [11, 11];
    s.played++;
    s.last.push(c);
    if (!hand.length) {
      s.over = { winners: [seat], reason: 'All cards played' };
      return;
    }
    if (!playable(s, seat).length) {
      log(s, seat, 'plays {{n}} cards', { n: s.played });
      next(s);
    }
    void rng;
  },
  view: (s, seat) => ({
    hand: seat === null ? [] : s.hands[seat], counts: s.hands.map((h) => h.length), rows: s.rows, deck: s.deck.length,
    turn: s.turn, played: s.played, draws: s.draws, last: s.last, log: s.log,
    playable: seat !== null && seat === s.turn && !s.over ? playable(s, seat) : [],
  }),
  result: (s) => (s.over ? { ...s.over, scores: s.hands.map((h) => h.length) } : null),
  auto(s, seat, rng) {
    const opts = playable(s, seat);
    if (!opts.length) return { t: s.played ? 'end' : 'draw' };
    // Weit von der 11 entfernte Karten zuerst
    return { card: opts[pick(best(opts.map((i) => Math.abs(num(s.hands[seat][i]) - 11))), rng)] };
  },
};
