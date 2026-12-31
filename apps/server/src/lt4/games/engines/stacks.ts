// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Stapel leer!": eigenen Vorratsstapel als Erste:r loswerden. Die vier gemeinsamen Stapel laufen je nach
// Einstellung von 1 bis 12 hinauf oder von 12 bis 1 hinunter.
import { fail, GameEngine, index, log, LogEntry, pick, range, Rng, shuffle } from '../types';

// Karte 1–12, 0 = Joker
export interface StacksState {
  stock: number[][];
  hands: number[][];
  side: number[][][]; // [Platz][4][Karten]
  build: number[][]; // 4 gemeinsame Stapel
  /** Stapel, die von 12 nach 1 laufen (fehlt in alten Spielständen: keiner) */
  down?: boolean[];
  deck: number[];
  used: number[];
  turn: number;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
function draw(s: StacksState, seat: number, rng: Rng) {
  while (s.hands[seat].length < 5) {
    if (!s.deck.length) {
      if (!s.used.length) return;
      s.deck = shuffle(s.used, rng);
      s.used = [];
    }
    s.hands[seat].push(s.deck.pop()!);
  }
}
const top = (a: number[]) => (a.length ? a[a.length - 1] : null);
/** Zahl der n-ten Karte eines Stapels (n ab 1) */
const value = (s: StacksState, pile: number, n: number) => (s.down?.[pile] ? 13 - n : n);
const need = (s: StacksState, pile: number) => value(s, pile, s.build[pile].length + 1);
const DOWN: Record<string, number> = { up: 0, mixed: 2, down: 4 };
const fits = (s: StacksState, card: number | null, pile: number) => card !== null && (card === 0 || card === need(s, pile));

export const stacks: GameEngine<StacksState> = {
  id: 'stacks',
  min: 2,
  max: 6,
  local: 'hidden',
  bots: true,
  options: { size: [10, 15, 20, 30], piles: ['up', 'mixed', 'down'] },
  setup(n, o, rng) {
    const deck = shuffle([...range(12).flatMap((v) => Array(12).fill(v + 1)), ...Array(18).fill(0)], rng);
    // Bei 5–6 Personen reichen die Karten nur für 20er-Stapel
    const size = Math.min(Number(o.size), n > 4 ? 20 : 30);
    const s: StacksState = {
      stock: range(n).map(() => deck.splice(0, size)), hands: range(n).map(() => []), side: range(n).map(() => [[], [], [], []]),
      build: [[], [], [], []], down: range(4).map((i) => i >= 4 - DOWN[String(o.piles)]), deck, used: [], turn: rng.int(n), over: null, log: [],
    };
    draw(s, s.turn, rng);
    log(s, s.turn, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    const pile = index(m?.pile, 4);
    if (m.t === 'discard') {
      const i = index(m.i, s.hands[seat].length);
      s.side[seat][pile].push(s.hands[seat].splice(i, 1)[0]);
      s.turn = (seat + 1) % s.hands.length;
      draw(s, s.turn, rng);
      return;
    }
    const src = m.from === 'hand' ? s.hands[seat] : m.from === 'stock' ? s.stock[seat] : s.side[seat][index(m.i, 4)];
    const at = m.from === 'hand' ? index(m.i, src.length) : src.length - 1;
    if (at < 0 || !fits(s, src[at], pile)) fail('This card does not fit');
    s.build[pile].push(src.splice(at, 1)[0]);
    if (m.from === 'stock') log(s, seat, 'plays from the stockpile ({{n}} left)', { n: s.stock[seat].length });
    if (s.build[pile].length === 12) {
      s.used.push(...s.build[pile]);
      s.build[pile] = [];
      log(s, seat, 'completes a pile');
    }
    if (!s.stock[seat].length) s.over = { winners: [seat], reason: 'The stockpile is empty' };
    else if (!s.hands[seat].length) draw(s, seat, rng);
  },
  view: (s, seat) => ({
    hand: seat === null ? [] : s.hands[seat], counts: s.hands.map((h) => h.length), deck: s.deck.length,
    stock: s.stock.map((x) => ({ n: x.length, top: top(x) })), side: s.side,
    build: s.build.map((b, i) => ({ n: b.length ? value(s, i, b.length) : 0, need: need(s, i), down: !!s.down?.[i], joker: top(b) === 0 })), turn: s.turn, log: s.log,
  }),
  result: (s) => (s.over ? { ...s.over, scores: s.stock.map((x) => x.length) } : null),
  auto(s, seat, rng) {
    const piles = range(4);
    const st = piles.find((p) => fits(s, top(s.stock[seat]), p));
    if (st !== undefined) return { from: 'stock', pile: st };
    const goal = top(s.stock[seat]) ?? 0;
    // Joker nur, wenn er den Stapel näher an die eigene Vorratskarte bringt
    const helps = (x: number) => (s.down?.[x] ? need(s, x) > goal : need(s, x) < goal);
    for (const i of piles) {
      const p = piles.find((x) => top(s.side[seat][i]) !== 0 && fits(s, top(s.side[seat][i]), x));
      if (p !== undefined) return { from: 'side', i, pile: p };
    }
    const hand = s.hands[seat];
    for (const i of range(hand.length)) {
      const p = piles.find((x) => fits(s, hand[i], x) && (hand[i] !== 0 || helps(x)));
      if (p !== undefined) return { from: 'hand', i, pile: p };
    }
    const natural = range(hand.length).filter((i) => hand[i] !== 0);
    const i = pick(natural.length ? natural : range(hand.length), rng);
    const side = s.side[seat];
    const pile = piles.find((p) => top(side[p]) === hand[i]) ?? piles.find((p) => !side[p].length) ?? piles.find((p) => top(side[p]) === hand[i] + 1) ?? rng.int(4);
    return { t: 'discard', i, pile };
  },
};
