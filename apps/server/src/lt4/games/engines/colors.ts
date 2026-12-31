// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Buntes Mau-Mau": Karten nach Farbe oder Zahl ablegen, Sonderkarten, letzte Karte ansagen.
import { best, fail, GameEngine, index, log, LogEntry, newPause, pick, Pause, pauseReady, range, Rng, shuffle, waiting } from '../types';

// Karte = Farbe * 15 + Wert; Farbe 0–3, 4 = Joker. Wert 0–9, 10 Aussetzen, 11 Richtung, 12 +2, 13 Farbwahl, 14 Farbwahl +4
const col = (c: number) => Math.floor(c / 15);
const val = (c: number) => c % 15;
const DECK = [0, 1, 2, 3].flatMap((c) => [0, ...range(12).flatMap((v) => [v + 1, v + 1])].map((v) => c * 15 + v)).concat(
  range(4).flatMap(() => [73, 74]),
);
export interface ColorsState {
  hands: number[][];
  deck: number[];
  pile: number[];
  color: number;
  dir: 1 | -1;
  turn: number;
  /** angesammelte Strafkarten */
  pending: number;
  /** gerade gezogene, noch spielbare Karte */
  drawn: boolean;
  stack: boolean;
  round: number;
  rounds: number;
  score: number[];
  pause: Pause | null;
  won: number | null;
  over: boolean;
  log: LogEntry[];
}
function take(s: ColorsState, seat: number, k: number, rng: Rng) {
  for (let i = 0; i < k; i++) {
    if (!s.deck.length) {
      const top = s.pile.pop()!;
      s.deck = shuffle(s.pile, rng);
      s.pile = [top];
    }
    const c = s.deck.pop();
    if (c !== undefined) s.hands[seat].push(c);
  }
}
const step = (s: ColorsState, k = 1) => {
  const n = s.hands.length;
  s.turn = (((s.turn + s.dir * k) % n) + n) % n;
  s.drawn = false;
};
function playable(s: ColorsState, seat: number): number[] {
  const top = s.pile[s.pile.length - 1];
  const hand = s.hands[seat];
  return range(hand.length).filter((i) => {
    const c = hand[i];
    if (s.drawn && i !== hand.length - 1) return false;
    if (s.pending) return s.stack && (val(c) === 14 || (val(c) === 12 && val(top) === 12));
    if (val(c) === 14) return !hand.some((x) => col(x) === s.color);
    return col(c) === 4 || col(c) === s.color || (col(top) < 4 && val(c) === val(top));
  });
}
const points = (c: number) => (col(c) === 4 ? 50 : val(c) > 9 ? 20 : val(c));
function dealRound(s: ColorsState, rng: Rng) {
  s.deck = shuffle(DECK, rng);
  s.hands = s.hands.map(() => s.deck.splice(0, 7));
  const first = s.deck.findIndex((c) => val(c) < 10);
  s.pile = s.deck.splice(first, 1);
  s.color = col(s.pile[0]);
  s.dir = 1;
  s.pending = 0;
  s.drawn = false;
  s.pause = null;
  s.won = null;
  s.turn = s.round % s.hands.length;
}

export const colors: GameEngine<ColorsState> = {
  id: 'colors',
  min: 2,
  max: 8,
  local: 'hidden',
  bots: true,
  options: { rounds: [1, 3, 5], stack: [true, false] },
  setup(n, o, rng) {
    const s: ColorsState = {
      hands: range(n).map(() => []), deck: [], pile: [], color: 0, dir: 1, turn: 0, pending: 0, drawn: false,
      stack: o.stack === true, round: 0, rounds: Number(o.rounds), score: Array(n).fill(0), pause: null, won: null, over: false, log: [],
    };
    dealRound(s, rng);
    return s;
  },
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : [s.turn]),
  move(s, seat, m, rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m)) dealRound(s, rng);
      return;
    }
    if (m?.t === 'draw') {
      if (s.drawn) fail('You already drew a card');
      if (s.pending) {
        log(s, seat, 'draws {{n}} cards', { n: s.pending });
        take(s, seat, s.pending, rng);
        s.pending = 0;
        step(s);
        return;
      }
      take(s, seat, 1, rng);
      log(s, seat, 'draws a card');
      s.drawn = true;
      if (!playable(s, seat).length) step(s);
      return;
    }
    if (m?.t === 'pass') {
      if (!s.drawn) fail('Draw a card first');
      step(s);
      return;
    }
    const i = index(m?.card, s.hands[seat].length);
    if (!playable(s, seat).includes(i)) fail('This card does not fit');
    const c = s.hands[seat][i];
    const color = col(c) === 4 ? index(m.color, 4) : col(c);
    s.hands[seat].splice(i, 1);
    s.pile.push(c);
    s.color = color;
    const left = s.hands[seat].length;
    if (left === 1) {
      if (m.last === true) log(s, seat, 'calls “Last card!”');
      else {
        log(s, seat, 'forgot to call “Last card!” and draws 2 cards');
        take(s, seat, 2, rng);
      }
    }
    if (!left) {
      if (val(c) === 12 || val(c) === 14) {
        step(s);
        take(s, s.turn, s.pending + (val(c) === 12 ? 2 : 4), rng);
      }
      const sum = s.hands.reduce((a, h) => a + h.reduce((x, y) => x + points(y), 0), 0);
      s.score[seat] += sum;
      s.won = seat;
      s.pending = 0;
      log(s, seat, 'wins the round and gets {{n}} points', { n: sum });
      s.round++;
      if (s.round >= s.rounds) s.over = true;
      else s.pause = newPause(s.hands.map(() => false), now);
      return;
    }
    const v = val(c);
    if (v === 11) s.dir = (s.dir * -1) as 1 | -1;
    if (v === 10 || (v === 11 && s.hands.length === 2)) step(s, 2);
    else if (v === 12 || v === 14) {
      s.pending += v === 12 ? 2 : 4;
      step(s);
      if (!s.stack) {
        log(s, s.turn, 'draws {{n}} cards', { n: s.pending });
        take(s, s.turn, s.pending, rng);
        s.pending = 0;
        step(s);
      }
    } else step(s);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, now, rng) {
    if (!s.pause || now < s.pause.until) return false;
    dealRound(s, rng);
    return true;
  },
  view: (s, seat) => ({
    hand: seat === null ? [] : s.hands[seat], counts: s.hands.map((h) => h.length), top: s.pile[s.pile.length - 1], color: s.color,
    dir: s.dir, turn: s.pause || s.over ? null : s.turn, pending: s.pending, drawn: s.drawn, deck: s.deck.length,
    playable: seat !== null && seat === s.turn && !s.pause && !s.over ? playable(s, seat) : [],
    round: s.round, rounds: s.rounds, score: s.score, pause: s.pause, won: s.won, log: s.log,
  }),
  result: (s) => (s.over ? { winners: best(s.score), scores: s.score, reason: s.rounds > 1 ? 'All rounds played' : 'All cards played' } : null),
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next' };
    const opts = playable(s, seat);
    if (!opts.length) return { t: s.drawn ? 'pass' : 'draw' };
    const hand = s.hands[seat];
    // Joker aufheben, sonst teure Karten zuerst
    const v = opts.map((i) => (col(hand[i]) === 4 ? 0 : 10 + val(hand[i])));
    const card = opts[pick(best(v), rng)];
    const count = range(4).map((c) => hand.filter((x) => col(x) === c).length);
    return { card, color: best(count)[0], last: rng.int(10) > 0 };
  },
};
