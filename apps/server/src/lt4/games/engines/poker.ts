// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Poker (Texas Hold'em ohne Limit) mit Spielchips: Blinds, All-in, Nebentöpfe.
import { best, fail, GameEngine, log, LogEntry, newPause, Pause, pauseReady, range, Rng, shuffle, waiting } from '../types';

// Karte 0–51: Farbe = c / 13 (♠♥♦♣), Wert = c % 13 (0 = 2 … 12 = Ass)
export interface PokerState {
  stacks: number[];
  cards: number[][];
  deck: number[];
  board: number[];
  folded: boolean[];
  bet: number[]; // Einsatz in dieser Setzrunde
  total: number[]; // Einsatz in dieser Hand
  acted: boolean[];
  dealer: number;
  turn: number;
  high: number;
  raise: number; // kleinste Erhöhung
  hand: number;
  hands: number; // 0 = bis zum Schluss
  small: number;
  show: { open: boolean; won: number[]; names: (string | null)[] } | null;
  pause: Pause | null;
  over: boolean;
  log: LogEntry[];
}
const HAND_NAMES = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

function rank5(c: number[]): number[] {
  const v = c.map((x) => x % 13).sort((a, b) => b - a);
  const flush = c.every((x) => Math.floor(x / 13) === Math.floor(c[0] / 13));
  const counts = [...new Set(v)].map((x) => [v.filter((y) => y === x).length, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const uniq = counts.length === 5;
  const wheel = uniq && v.join() === '12,3,2,1,0';
  const straight = uniq && (v[0] - v[4] === 4 || wheel);
  const top = wheel ? [3] : counts.map((x) => x[1]);
  const shape = counts.map((x) => x[0]).join('');
  const kind = straight && flush ? 8 : shape === '41' ? 7 : shape === '32' ? 6 : flush ? 5 : straight ? 4 : shape === '311' ? 3 : shape === '221' ? 2 : shape === '2111' ? 1 : 0;
  return [kind, ...top];
}
export const compareRank = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
};
export function bestRank(cards: number[]): number[] {
  let top: number[] = [-1];
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const r = rank5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
      if (compareRank(r, top) > 0) top = r;
    }
  return top;
}

const n = (s: PokerState) => s.stacks.length;
/** noch in der Hand */
const inHand = (s: PokerState) => range(n(s)).filter((i) => !s.folded[i]);
const after = (s: PokerState, from: number, ok: (i: number) => boolean): number => {
  for (let k = 1; k <= n(s); k++) {
    const i = (from + k) % n(s);
    if (ok(i)) return i;
  }
  return -1;
};
function pay(s: PokerState, seat: number, amount: number) {
  const a = Math.min(amount, s.stacks[seat]);
  s.stacks[seat] -= a;
  s.bet[seat] += a;
  s.total[seat] += a;
}
function deal(s: PokerState, rng: Rng) {
  const alive = s.stacks.map((x) => x > 0);
  s.hand++;
  if (s.hand > 1 && (s.hand - 1) % 8 === 0) {
    s.small *= 2;
    log(s, null, 'The blinds rise to {{a}}/{{b}}', { a: s.small, b: s.small * 2 });
  }
  s.dealer = after(s, s.dealer, (i) => alive[i]);
  s.deck = shuffle(range(52), rng);
  s.cards = alive.map((x) => (x ? s.deck.splice(0, 2) : []));
  s.board = [];
  s.folded = alive.map((x) => !x);
  s.bet = alive.map(() => 0);
  s.total = alive.map(() => 0);
  s.acted = alive.map(() => false);
  s.show = null;
  s.pause = null;
  const heads = alive.filter(Boolean).length === 2;
  const sb = heads ? s.dealer : after(s, s.dealer, (i) => alive[i]);
  const bb = after(s, sb, (i) => alive[i]);
  pay(s, sb, s.small);
  pay(s, bb, s.small * 2);
  s.high = s.small * 2;
  s.raise = s.small * 2;
  s.turn = bb;
}
const canAct = (s: PokerState, i: number) => !s.folded[i] && s.stacks[i] > 0;

function payout(s: PokerState, now: number) {
  const left = inHand(s);
  const won = range(n(s)).map(() => 0);
  const open = left.length > 1;
  const ranks = range(n(s)).map((i) => (open && !s.folded[i] ? bestRank([...s.cards[i], ...s.board]) : null));
  // Töpfe nach Einsatzhöhe aufteilen
  let rest = [...s.total];
  while (rest.some((x) => x > 0)) {
    const part = Math.min(...rest.filter((x) => x > 0));
    const paying = range(n(s)).filter((i) => rest[i] > 0);
    const pot = part * paying.length;
    let claim = paying.filter((i) => !s.folded[i]);
    if (!claim.length) claim = left;
    let winners = claim;
    if (open) {
      const top = claim.reduce((a, i) => (compareRank(ranks[i]!, a) > 0 ? ranks[i]! : a), [-1]);
      winners = claim.filter((i) => compareRank(ranks[i]!, top) === 0);
    }
    const share = Math.floor(pot / winners.length);
    winners.forEach((i, k) => (won[i] += share + (k < pot % winners.length ? 1 : 0)));
    rest = rest.map((x) => Math.max(0, x - part));
  }
  won.forEach((x, i) => {
    s.stacks[i] += x;
    if (x > s.total[i] || (x && !open)) log(s, i, 'wins {{n}} chips', { n: x });
  });
  s.show = { open, won, names: ranks.map((r) => (r ? HAND_NAMES[r[0]] : null)) };
  const alive = s.stacks.filter((x) => x > 0).length;
  if (alive < 2 || (s.hands && s.hand >= s.hands)) s.over = true;
  else s.pause = newPause(s.stacks.map((x) => x === 0), now);
}
function advance(s: PokerState, now: number) {
  if (inHand(s).length === 1) return payout(s, now);
  const next = after(s, s.turn, (i) => canAct(s, i) && (!s.acted[i] || s.bet[i] < s.high));
  const alone = inHand(s).filter((i) => s.stacks[i] > 0).length <= 1;
  if (next >= 0 && !(alone && s.bet[next] >= s.high)) {
    s.turn = next;
    return;
  }
  // Setzrunde vorbei
  for (;;) {
    if (s.board.length === 5) return payout(s, now);
    s.board.push(...s.deck.splice(0, s.board.length ? 1 : 3));
    s.bet.fill(0);
    s.acted.fill(false);
    s.high = 0;
    s.raise = s.small * 2;
    if (!alone) {
      s.turn = after(s, s.dealer, (i) => canAct(s, i));
      return;
    }
  }
}

export const poker: GameEngine<PokerState> = {
  id: 'poker',
  min: 2,
  max: 8,
  local: 'hidden',
  bots: true,
  options: { chips: [1000, 500, 2000], hands: [15, 10, 25, 0] },
  setup(count, o, rng) {
    const s: PokerState = {
      stacks: Array(count).fill(Number(o.chips)), cards: [], deck: [], board: [], folded: [], bet: [], total: [], acted: [],
      dealer: rng.int(count), turn: 0, high: 0, raise: 0, hand: 0, hands: Number(o.hands), small: Number(o.chips) / 100,
      show: null, pause: null, over: false, log: [],
    };
    deal(s, rng);
    advance(s, 0);
    return s;
  },
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : [s.turn]),
  move(s, seat, m, rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m)) {
        deal(s, rng);
        advance(s, now);
      }
      return;
    }
    const toCall = s.high - s.bet[seat];
    if (m?.t === 'fold') {
      s.folded[seat] = true;
      log(s, seat, 'folds');
    } else if (m?.t === 'call') {
      pay(s, seat, toCall);
      log(s, seat, toCall ? (s.stacks[seat] ? 'calls' : 'is all-in') : 'checks');
    } else if (m?.t === 'raise') {
      const to = Number(m.to);
      const max = s.bet[seat] + s.stacks[seat];
      if (!Number.isInteger(to) || to > max || to <= s.high || (to < s.high + s.raise && to !== max)) fail('This bet is not possible');
      pay(s, seat, to - s.bet[seat]);
      s.raise = Math.max(s.raise, to - s.high);
      s.high = to;
      s.acted.fill(false);
      log(s, seat, s.stacks[seat] ? 'raises to {{n}}' : 'is all-in', { n: to });
    } else fail();
    s.acted[seat] = true;
    advance(s, now);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, now, rng) {
    if (!s.pause || now < s.pause.until) return false;
    deal(s, rng);
    advance(s, now);
    return true;
  },
  view: (s, seat) => ({
    stacks: s.stacks, board: s.board, folded: s.folded, bet: s.bet, dealer: s.dealer, turn: s.pause || s.over ? null : s.turn,
    pot: s.show ? 0 : s.total.reduce((a, b) => a + b, 0), high: s.high, raise: s.raise, hand: s.hand, hands: s.hands, small: s.small,
    show: s.show, pause: s.pause, log: s.log,
    cards: s.cards.map((c, i) => (i === seat || (s.show?.open && !s.folded[i]) ? c : c.map(() => null))),
    name: seat !== null && s.board.length >= 3 && s.cards[seat]?.length ? HAND_NAMES[bestRank([...s.cards[seat], ...s.board])[0]] : null,
  }),
  result: (s) => (s.over ? { winners: best(s.stacks), scores: s.stacks, reason: s.stacks.filter((x) => x > 0).length === 1 ? 'All chips won' : 'All hands played' } : null),
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next' };
    const [a, b] = s.cards[seat].map((c) => c % 13);
    let power: number;
    if (s.board.length) {
      const r = bestRank([...s.cards[seat], ...s.board]);
      const common = s.board.length === 5 ? bestRank(s.board)[0] : 0;
      power = Math.min(1, (r[0] - common) * 0.28 + r[1] / 60 + 0.05);
    } else power = (a + b) / 40 + (a === b ? 0.35 : 0) + (s.cards[seat][0] / 13 === s.cards[seat][1] / 13 ? 0.05 : 0);
    power += (rng.int(100) - 50) / 400;
    const toCall = s.high - s.bet[seat];
    const max = s.bet[seat] + s.stacks[seat];
    const pot = s.total.reduce((x, y) => x + y, 0);
    const to = s.high + Math.max(s.raise, Math.floor(pot / 2));
    if (power > 0.6 && to < max && rng.int(3) > 0) return { t: 'raise', to };
    if (!toCall || power > 0.15 + (toCall / (pot + toCall)) * 0.7) return { t: 'call' };
    return { t: 'fold' };
  },
};
