// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Solitär (Klondike): allein oder um die Wette mit derselben Kartenverteilung.
import { best, fail, GameEngine, index, log, LogEntry, range, shuffle } from '../types';
import { withEndless } from '../endless';

// Karte 0–51: Farbe = c / 13 (♠♥♦♣), Wert = c % 13 (0 = Ass … 12 = König)
const suit = (c: number) => Math.floor(c / 13);
const rank = (c: number) => c % 13;
const red = (c: number) => suit(c) === 1 || suit(c) === 2;
interface Table {
  stock: number[];
  waste: number[];
  found: number[]; // Anzahl je Farbe
  down: number[][];
  up: number[][];
}
interface Seat extends Table {
  undo: string[];
  moves: number;
  /** Zeit in ms, -1 = aufgegeben, null = spielt noch */
  done: number | null;
}
export interface SolitaireState {
  draw: number;
  started: number;
  seats: Seat[];
  log: LogEntry[];
}
const UNDO = 30;
const tableOf = ({ stock, waste, found, down, up }: Table): Table => ({ stock, waste, found, down, up });
const total = (t: Table) => t.found.reduce((a, b) => a + b, 0);
const toFound = (t: Table, c: number | undefined) => c !== undefined && t.found[suit(c)] === rank(c);
const toCol = (t: Table, c: number, col: number) => {
  const up = t.up[col];
  if (!up.length) return !t.down[col].length && rank(c) === 12;
  const top = up[up.length - 1];
  return rank(top) === rank(c) + 1 && red(top) !== red(c);
};
const flip = (t: Table, col: number) => {
  if (!t.up[col].length && t.down[col].length) t.up[col].push(t.down[col].pop()!);
};

const plain: GameEngine<SolitaireState> = {
  id: 'solitaire',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { draw: [1, 3] },
  setup(n, o, rng, now) {
    const deck = shuffle(range(52), rng);
    const down = range(7).map((i) => deck.splice(0, i));
    const up = range(7).map(() => deck.splice(0, 1));
    const seat = (): Seat =>
      JSON.parse(JSON.stringify({ stock: deck, waste: [], found: [0, 0, 0, 0], down, up, undo: [], moves: 0, done: null }));
    return { draw: Number(o.draw), started: now, seats: range(n).map(seat), log: [] };
  },
  active: (s) => range(s.seats.length).filter((i) => s.seats[i].done === null),
  move(s, seat, m, _rng, now) {
    const t = s.seats[seat];
    if (m?.t === 'giveup') {
      t.done = -1;
      t.undo = [];
      log(s, seat, 'gives up');
      return;
    }
    if (m?.t === 'undo') {
      const prev = t.undo.pop();
      if (!prev) fail('Nothing to undo');
      Object.assign(t, JSON.parse(prev!));
      return;
    }
    const before = JSON.stringify(tableOf(t));
    if (m?.t === 'draw') {
      if (t.stock.length) t.waste.push(...t.stock.splice(-s.draw).reverse());
      else if (t.waste.length) {
        t.stock = t.waste.reverse();
        t.waste = [];
      } else fail();
    } else if (m?.t === 'auto') {
      let moved = false;
      for (let again = true; again; ) {
        again = false;
        for (const src of [t.waste, ...t.up]) {
          const c = src[src.length - 1];
          if (!toFound(t, c)) continue;
          t.found[suit(src.pop()!)]++;
          again = moved = true;
        }
        range(7).forEach((c) => flip(t, c));
      }
      if (!moved) fail('No card can be put away');
    } else {
      let cards: number[];
      let source: () => void;
      if (m?.from === 'waste') {
        if (!t.waste.length) fail();
        cards = t.waste.slice(-1);
        source = () => t.waste.pop();
      } else if (m?.from === 'found') {
        const f = index(m.i, 4);
        if (!t.found[f]) fail();
        cards = [f * 13 + t.found[f] - 1];
        source = () => t.found[f]--;
      } else {
        const c = index(m?.i, 7);
        const k = index(m?.k, t.up[c].length);
        cards = t.up[c].slice(k);
        source = () => {
          t.up[c].splice(k);
          flip(t, c);
        };
      }
      if (m.to === 'found') {
        if (cards.length !== 1 || !toFound(t, cards[0])) fail();
        source();
        t.found[suit(cards[0])]++;
      } else {
        const c = index(m.to, 7);
        if (!toCol(t, cards[0], c)) fail();
        source();
        t.up[c].push(...cards);
      }
    }
    t.moves++;
    t.undo.push(before);
    if (t.undo.length > UNDO) t.undo.shift();
    if (total(t) === 52) {
      t.done = now - s.started;
      t.undo = [];
      log(s, seat, 'has finished the game');
    }
  },
  view: (s, seat) => {
    const t = seat === null ? null : s.seats[seat];
    return {
      draw: s.draw, started: s.started, log: s.log, done: s.seats.map((x) => x.done), progress: s.seats.map(total), moves: s.seats.map((x) => x.moves),
      table: t && { stock: t.stock.length, waste: t.waste.slice(-3), wasteCount: t.waste.length, found: t.found, down: t.down.map((d) => d.length), up: t.up, undo: t.undo.length },
    };
  },
  result: (s) => {
    if (s.seats.some((x) => x.done === null)) return null;
    const scores = s.seats.map(total);
    const times = s.seats.filter((x) => x.done! >= 0).map((x) => x.done!);
    if (times.length) {
      const top = Math.min(...times);
      return { winners: range(s.seats.length).filter((i) => s.seats[i].done === top), scores, reason: 'All cards sorted' };
    }
    return { winners: s.seats.length > 1 && Math.max(...scores) > Math.min(...scores) ? best(scores) : [], scores, reason: 'Nobody finished, most sorted cards count' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const solitaire = withEndless(plain, { key: 'series', solved: (s) => s.seats[0].done !== null && s.seats[0].done >= 0 });
