// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Blackjack mit Spielchips: Alle spielen gegen die Bank, die der Computer übernimmt. Sechs Kartendecks,
// die Bank zieht bis 16 und bleibt ab 17 stehen, Blackjack zahlt 3 zu 2.
import { best, fail, GameEngine, log, LogEntry, newPause, Pause, pauseReady, range, Rng, shuffle, waiting } from '../types';

const DECKS = 6;
export const BLACKJACK_MIN = 10;
interface Hand {
  cards: number[];
  bet: number;
  /** keine Karte mehr */
  done: boolean;
  doubled: boolean;
  /** Ergebnis in Chips, wenn die Runde vorbei ist */
  won: number | null;
}
export interface BlackjackState {
  stacks: number[];
  shoe: number[];
  bets: (number | null)[];
  hands: Hand[][];
  dealer: number[];
  /** Platz und Hand am Zug, null = Einsätze oder Rundenende */
  at: [number, number] | null;
  hand: number;
  /** 0 = endlos: Wer pleite ist, bekommt neue Chips, die am Ende abgezogen werden */
  max: number;
  chips?: number;
  loans?: number[];
  pause: Pause | null;
  over: boolean;
  log: LogEntry[];
}
/** Punkte: Rang 0 = Zwei … 12 = Ass, Farbe egal */
export function blackjackValue(cards: number[]): { n: number; soft: boolean } {
  const n = cards.reduce((a, c) => a + (c % 13 === 12 ? 1 : Math.min(10, (c % 13) + 2)), 0);
  const soft = cards.some((c) => c % 13 === 12) && n <= 11;
  return { n: soft ? n + 10 : n, soft };
}
const natural = (h: Hand, hands: Hand[]) => hands.length === 1 && h.cards.length === 2 && blackjackValue(h.cards).n === 21;
const worth = (c: number) => blackjackValue([c]).n;
const draw = (s: BlackjackState, rng: Rng) => {
  if (!s.shoe.length) s.shoe = shuffle(range(52 * DECKS).map((c) => c % 52), rng);
  return s.shoe.pop()!;
};
const total = (s: BlackjackState) => s.stacks.map((x, i) => x - (s.loans?.[i] ?? 0));
const playing = (s: BlackjackState) => range(s.stacks.length).filter((i) => s.hands[i].length);

function open(s: BlackjackState, rng: Rng) {
  s.pause = null;
  s.hand++;
  s.loans?.forEach((_, i) => {
    if (s.stacks[i] >= BLACKJACK_MIN) return;
    s.stacks[i] += s.chips!;
    s.loans![i] += s.chips!;
    log(s, i, 'gets {{n}} new chips', { n: s.chips! });
  });
  // Unter einem Viertel wird neu gemischt
  if (s.shoe.length < 13 * DECKS) s.shoe = shuffle(range(52 * DECKS).map((c) => c % 52), rng);
  s.bets = s.stacks.map((x) => (x >= BLACKJACK_MIN ? null : 0));
  s.hands = s.stacks.map(() => []);
  s.dealer = [];
  s.at = null;
}
function deal(s: BlackjackState, rng: Rng, now: number) {
  s.bets.forEach((b, i) => {
    if (!b) return;
    s.stacks[i] -= b;
    s.hands[i] = [{ cards: [draw(s, rng), draw(s, rng)], bet: b, done: false, doubled: false, won: null }];
    if (blackjackValue(s.hands[i][0].cards).n === 21) s.hands[i][0].done = true;
  });
  s.dealer = [draw(s, rng), draw(s, rng)];
  next(s, rng, now);
}
function next(s: BlackjackState, rng: Rng, now: number) {
  // Hat die Bank einen Blackjack, ist die Runde sofort vorbei
  if (blackjackValue(s.dealer).n !== 21) {
    for (const i of playing(s)) {
      const k = s.hands[i].findIndex((h) => !h.done);
      if (k >= 0) {
        s.at = [i, k];
        return;
      }
    }
  }
  s.at = null;
  const need = playing(s).some((i) => s.hands[i].some((h) => blackjackValue(h.cards).n <= 21 && !natural(h, s.hands[i])));
  if (need) while (blackjackValue(s.dealer).n < 17) s.dealer.push(draw(s, rng));
  const bank = blackjackValue(s.dealer).n;
  const bankNatural = bank === 21 && s.dealer.length === 2;
  for (const i of playing(s)) {
    let sum = 0;
    for (const h of s.hands[i]) {
      const { n } = blackjackValue(h.cards);
      const mine = natural(h, s.hands[i]);
      const pay = n > 21 ? 0 : mine && !bankNatural ? h.bet * 2.5 : bankNatural && !mine ? 0 : bank > 21 || n > bank ? h.bet * 2 : n === bank ? h.bet : 0;
      h.done = true;
      h.won = Math.floor(pay) - h.bet;
      s.stacks[i] += Math.floor(pay);
      sum += h.won;
    }
    if (sum > 0) log(s, i, 'wins {{n}} chips', { n: sum });
    else if (sum < 0) log(s, i, 'loses {{n}} chips', { n: -sum });
  }
  if (s.max && (s.hand >= s.max || s.stacks.every((x) => x < BLACKJACK_MIN))) s.over = true;
  else s.pause = newPause(s.stacks.map((x) => s.max > 0 && x < BLACKJACK_MIN), now);
}
/** Was in der aktuellen Hand geht */
function can(s: BlackjackState) {
  if (!s.at) return { double: false, split: false };
  const [i, k] = s.at;
  const h = s.hands[i][k];
  const two = h.cards.length === 2 && s.stacks[i] >= h.bet;
  return { double: two, split: two && s.hands[i].length < 4 && worth(h.cards[0]) === worth(h.cards[1]) };
}

export const blackjack: GameEngine<BlackjackState> = {
  id: 'blackjack',
  min: 1,
  max: 6,
  local: 'open',
  bots: true,
  // Sonst ließe sich jede verlorene Karte zurücknehmen
  undo: false,
  options: { chips: [500, 200, 1000], hands: [10, 5, 20, 0] },
  setup(n, o, rng) {
    const s: BlackjackState = { stacks: Array(n).fill(Number(o.chips)), shoe: [], bets: [], hands: [], dealer: [], at: null, hand: 0, max: Number(o.hands), pause: null, over: false, log: [], ...(o.hands ? {} : { chips: Number(o.chips), loans: Array(n).fill(0) }) };
    open(s, rng);
    return s;
  },
  active(s) {
    if (s.over) return [];
    if (s.pause) return waiting(s.pause);
    return s.at ? [s.at[0]] : range(s.stacks.length).filter((i) => s.bets[i] === null);
  },
  move(s, seat, m, rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m, now)) open(s, rng);
      return;
    }
    if (!s.at) {
      if (m?.t !== 'bet' || !Number.isInteger(m.n) || m.n < BLACKJACK_MIN || m.n > s.stacks[seat] || m.n % 10) fail('This bet is not possible');
      s.bets[seat] = m.n;
      if (s.bets.every((b) => b !== null)) deal(s, rng, now);
      return;
    }
    const hands = s.hands[seat];
    const h = hands[s.at[1]];
    const may = can(s);
    if (m?.t === 'hit') h.cards.push(draw(s, rng));
    else if (m?.t === 'stand') h.done = true;
    else if (m?.t === 'double' && may.double) {
      s.stacks[seat] -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      h.cards.push(draw(s, rng));
      h.done = true;
    } else if (m?.t === 'split' && may.split) {
      s.stacks[seat] -= h.bet;
      // Geteilte Asse bekommen nur je eine Karte
      const aces = h.cards[0] % 13 === 12;
      const other: Hand = { ...h, cards: [h.cards.pop()!, draw(s, rng)] };
      h.cards.push(draw(s, rng));
      hands.splice(s.at[1] + 1, 0, other);
      for (const x of [h, other]) x.done = aces || blackjackValue(x.cards).n === 21;
    } else fail();
    if (blackjackValue(h.cards).n >= 21) h.done = true;
    next(s, rng, now);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, _now, rng) {
    if (!s.pause) return false;
    open(s, rng);
    return true;
  },
  view: (s) => {
    const shown = s.pause || s.over;
    return {
      stacks: s.stacks, bets: s.bets, hands: s.hands, at: s.at, hand: s.hand, max: s.max, loans: s.loans ?? null, min: BLACKJACK_MIN, pause: s.pause, log: s.log,
      dealer: s.dealer.map((c, i) => (i === 1 && !shown ? null : c)), can: can(s),
      points: s.hands.map((list) => list.map((h) => blackjackValue(h.cards))), bank: s.dealer.length ? blackjackValue(shown ? s.dealer : s.dealer.slice(0, 1)).n : 0,
    };
  },
  leave(s, seat, rest) {
    if (s.max) return false;
    log(s, seat, 'gives up');
    if (rest) return;
    // Die angefangene Hand zählt nicht mehr
    s.hands.forEach((list, i) => list.forEach((h) => (s.stacks[i] += h.won === null ? h.bet : 0)));
    s.pause = null;
    s.at = null;
    s.over = true;
  },
  result: (s) => (s.over ? { winners: s.stacks.length > 1 && s.stacks.some(Boolean) ? best(total(s)) : [], scores: total(s), reason: s.stacks.length > 1 ? 'Most chips win' : 'Game finished' } : null),
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next', auto: true };
    if (!s.at) return { t: 'bet', n: Math.max(BLACKJACK_MIN, Math.min(s.stacks[seat] - (s.stacks[seat] % 10), Math.round((s.stacks[seat] * (5 + rng.int(12))) / 1000) * 10)) };
    const h = s.hands[seat][s.at[1]];
    const { n, soft } = blackjackValue(h.cards);
    const bank = worth(s.dealer[0]);
    const may = can(s);
    if (may.split && [11, 8].includes(worth(h.cards[0]))) return { t: 'split' };
    if (may.double && !soft && (n === 11 || (n === 10 && bank < 10))) return { t: 'double' };
    const stop = soft ? 18 : bank >= 7 ? 17 : bank >= 4 ? 12 : 13;
    return { t: n < stop ? 'hit' : 'stand' };
  },
};
