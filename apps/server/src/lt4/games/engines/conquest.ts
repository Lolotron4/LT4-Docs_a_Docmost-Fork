// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Weltenreich": Gebiete erobern auf einer eigenen Fantasie-Karte aus Sechsecken.
import { best, fail, GameEngine, index, log, LogEntry, pick, range, Rng, shuffle } from '../types';

// Jeder Buchstabe ist ein Sechseck des Gebiets, ungerade Zeilen sind um ein halbes Feld versetzt.
const MAP = [
  'aaabb...ooopp.....',
  'aaabbb..oooppp....',
  '.ccbbd..ooqqpp.rr.',
  '.cccdd...qqqqrrrr.',
  '...cdd....qq.srrtt',
  '.ee.......ss.ssttt',
  'eeeff..jj.sss..tt.',
  'eeffff.jjkkk..uu..',
  '.gghff.jlkkk.uuuvv',
  '.ggghh..lllmm..wvv',
  '..gghh..llmmm.wwwv',
  '...gi....nnmm..xww',
  '..iii....nnn..xxx.',
  '..ii......n...xx..',
];
export const LANDS = [
  'Norvik', 'Skarn', 'Ulfheim', 'Tarn', 'Westra', 'Corvo', 'Almera', 'Duneth', 'Palos', 'Midra', 'Kelm', 'Loria',
  'Marn', 'Sunda', 'Volgar', 'Ishra', 'Tamur', 'Keshan', 'Orlan', 'Yara', 'Koru', 'Vanua', 'Tikal', 'Nalo',
];
export const REGIONS = [
  { name: 'Frostland', lands: [0, 1, 2, 3], bonus: 3 },
  { name: 'Westlande', lands: [4, 5, 6, 7, 8], bonus: 3 },
  { name: 'Mittelsee', lands: [9, 10, 11, 12, 13], bonus: 4 },
  { name: 'Ostlande', lands: [14, 15, 16, 17, 18, 19], bonus: 5 },
  { name: 'Korallen', lands: [20, 21, 22, 23], bonus: 2 },
];
const SEA: [number, number][] = [[3, 14], [2, 4], [5, 9], [8, 13], [19, 20], [12, 20], [13, 23]];
export const HEXES = MAP.flatMap((row, y) => [...row].map((c, x) => [x, y, c.charCodeAt(0) - 97])).filter(([, , l]) => l >= 0);
const LAND_AT = new Map(HEXES.map(([x, y, l]) => [x + ',' + y, l]));
export const BORDERS: number[][] = (() => {
  const b = LANDS.map(() => new Set<number>());
  for (const [x, y, l] of HEXES) {
    const o = y % 2 ? [[1, 0], [0, 1], [1, 1]] : [[1, 0], [-1, 1], [0, 1]];
    for (const [dx, dy] of o) {
      const other = LAND_AT.get(x + dx + ',' + (y + dy));
      if (other !== undefined && other !== l) b[l].add(other), b[other].add(l);
    }
  }
  for (const [a, c] of SEA) b[a].add(c), b[c].add(a);
  return b.map((x) => [...x]);
})();
const MAX_ROUNDS = 40;
const N = LANDS.length;

export interface ConquestState {
  owner: number[];
  army: number[];
  cards: number[][]; // Symbole 0–2
  sets: number;
  turn: number;
  phase: 'place' | 'attack' | 'occupy' | 'move';
  left: number;
  conquered: boolean;
  occupy: { from: number; to: number; min: number; max: number } | null;
  dice: { from: number; to: number; a: number[]; d: number[] } | null;
  goal: number; // Prozent
  round: number;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const count = (s: ConquestState, p: number) => s.owner.filter((o) => o === p).length;
const setBonus = (k: number) => [4, 6, 8, 10, 12, 15][k] ?? 15 + (k - 5) * 5;
const income = (s: ConquestState, p: number) =>
  Math.max(3, Math.floor(count(s, p) / 3)) +
  REGIONS.filter((r) => r.lands.every((l) => s.owner[l] === p)).reduce((n, r) => n + r.bonus, 0);
const isSet = (c: number[]) => c.length === 3 && [1, 3].includes(new Set(c).size);
function findSet(cards: number[]): number[] | null {
  for (let a = 0; a < cards.length; a++) for (let b = a + 1; b < cards.length; b++) for (let c = b + 1; c < cards.length; c++)
    if (isSet([cards[a], cards[b], cards[c]])) return [a, b, c];
  return null;
}
/** eigene, über eigenes Land verbundene Gebiete */
function connected(s: ConquestState, from: number): number[] {
  const seen = [from];
  for (const l of seen) for (const n of BORDERS[l]) if (s.owner[n] === s.owner[from] && !seen.includes(n)) seen.push(n);
  return seen.slice(1);
}
const roll = (n: number, rng: Rng) => range(n).map(() => rng.int(6) + 1).sort((a, b) => b - a);

function begin(s: ConquestState) {
  s.phase = 'place';
  s.left = income(s, s.turn);
  s.conquered = false;
  s.dice = null;
}
function endTurn(s: ConquestState, rng: Rng) {
  if (s.conquered) s.cards[s.turn].push(rng.int(3));
  do {
    s.turn++;
    if (s.turn === s.cards.length) {
      s.turn = 0;
      s.round++;
    }
  } while (!count(s, s.turn));
  if (s.round >= MAX_ROUNDS) {
    s.over = { winners: best(range(s.cards.length).map((p) => count(s, p))), reason: 'Round limit reached, most territories win' };
  } else begin(s);
}
function fight(s: ConquestState, from: number, to: number, rng: Rng) {
  const a = roll(Math.min(3, s.army[from] - 1), rng);
  const d = roll(Math.min(2, s.army[to]), rng);
  for (let i = 0; i < Math.min(a.length, d.length); i++) s.army[a[i] > d[i] ? to : from]--;
  s.dice = { from, to, a, d };
  return a.length;
}

export const conquest: GameEngine<ConquestState> = {
  id: 'conquest',
  min: 2,
  max: 6,
  bots: true,
  options: { goal: [80, 60, 100] },
  setup(n, o, rng) {
    const owner = Array(N).fill(0);
    shuffle(range(N), rng).forEach((l, i) => (owner[l] = i % n));
    const army = Array(N).fill(1);
    const start = [0, 0, 30, 26, 22, 20, 18][n];
    for (const p of range(n)) {
      const lands = range(N).filter((l) => owner[l] === p);
      for (let i = lands.length; i < start; i++) army[pick(lands, rng)]++;
    }
    const s: ConquestState = {
      owner, army, cards: range(n).map(() => []), sets: 0, turn: rng.int(n), phase: 'place', left: 0, conquered: false,
      occupy: null, dice: null, goal: Number(o.goal), round: 0, over: null, log: [],
    };
    begin(s);
    log(s, s.turn, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    const own = (v: unknown) => {
      const l = index(v, N);
      if (s.owner[l] !== seat) fail('This is not your territory');
      return l;
    };
    if (s.phase === 'place') {
      if (m?.t === 'trade') {
        const ids: number[] = Array.isArray(m.cards) ? [...new Set<number>(m.cards)] : [];
        const cards = ids.map((i) => s.cards[seat][index(i, s.cards[seat].length)]);
        if (!isSet(cards)) fail('Three equal or three different cards are needed');
        s.cards[seat] = s.cards[seat].filter((_, i) => !ids.includes(i));
        const bonus = setBonus(s.sets++);
        s.left += bonus;
        log(s, seat, 'trades cards for {{n}} armies', { n: bonus });
        return;
      }
      if (m?.t !== 'place') fail('Place your armies first');
      if (s.cards[seat].length >= 5) fail('Trade in cards first');
      const at = own(m.at);
      const n = index(m.n, s.left + 1);
      if (!n) fail();
      s.army[at] += n;
      s.left -= n;
      if (!s.left) s.phase = 'attack';
      return;
    }
    if (s.phase === 'occupy') {
      const { from, to, min, max } = s.occupy!;
      const n = index(m?.n, max + 1);
      if (n < min) fail();
      s.army[from] -= n;
      s.army[to] += n;
      s.occupy = null;
      s.phase = 'attack';
      return;
    }
    if (m?.t === 'end') {
      if (s.phase === 'attack') s.phase = 'move';
      else endTurn(s, rng);
      return;
    }
    const from = own(m?.from);
    const to = index(m?.to, N);
    if (s.phase === 'move') {
      if (m.t !== 'move' || !connected(s, from).includes(to)) fail();
      const n = index(m.n, s.army[from]);
      if (!n) fail();
      s.army[from] -= n;
      s.army[to] += n;
      endTurn(s, rng);
      return;
    }
    if (m.t !== 'attack' || s.owner[to] === seat || !BORDERS[from].includes(to)) fail();
    if (s.army[from] < 2) fail('At least two armies are needed to attack');
    const foe = s.owner[to];
    let used = fight(s, from, to, rng);
    if (m.all === true) while (s.army[to] > 0 && s.army[from] > 1) used = fight(s, from, to, rng);
    if (s.army[to] > 0) return;
    s.owner[to] = seat;
    s.conquered = true;
    log(s, seat, 'conquers {{land}} from {{other}}', { land: LANDS[to], other: foe });
    if (!count(s, foe)) {
      s.cards[seat].push(...s.cards[foe]);
      s.cards[foe] = [];
      log(s, foe, 'is out of the game');
    }
    const max = s.army[from] - 1;
    const min = Math.min(used, max);
    if (count(s, seat) * 100 >= s.goal * N) {
      s.army[from] -= min;
      s.army[to] = min;
      s.over = { winners: [seat], reason: s.goal === 100 ? 'Conquered the whole world' : 'Controls enough territories' };
      return;
    }
    if (min === max) {
      s.army[from] -= max;
      s.army[to] = max;
    } else {
      s.phase = 'occupy';
      s.occupy = { from, to, min, max };
    }
  },
  view: (s, seat) => ({
    hexes: HEXES, names: LANDS, regions: REGIONS, borders: BORDERS, sea: SEA,
    owner: s.owner, army: s.army, cards: seat === null ? [] : s.cards[seat], cardCounts: s.cards.map((c) => c.length),
    nextSet: setBonus(s.sets), turn: s.turn, phase: s.phase, left: s.left, occupy: s.occupy, dice: s.dice, goal: s.goal,
    needed: Math.ceil((s.goal * N) / 100), round: s.round, rounds: MAX_ROUNDS, lands: s.cards.map((_, p) => count(s, p)),
    income: s.cards.map((_, p) => (count(s, p) ? income(s, p) : 0)), log: s.log,
    reach: !s.over && s.phase === 'move' && seat === s.turn ? range(N).map((l) => (s.owner[l] === seat && s.army[l] > 1 ? connected(s, l) : [])) : null,
  }),
  result: (s) => (s.over ? { ...s.over, scores: s.cards.map((_, p) => count(s, p)) } : null),
  auto(s, seat, rng) {
    const foes = (l: number) => BORDERS[l].filter((n) => s.owner[n] !== seat);
    const mine = range(N).filter((l) => s.owner[l] === seat);
    if (s.phase === 'place') {
      const set = findSet(s.cards[seat]);
      if (set) return { t: 'trade', cards: set };
      const front = mine.filter((l) => foes(l).length);
      // dort verstärken, wo schon viel steht und schwache Nachbarn sind
      const v = front.map((l) => s.army[l] - Math.min(...foes(l).map((f) => s.army[f])) * 1.5);
      return { t: 'place', at: front[pick(best(v), rng)], n: s.left };
    }
    if (s.phase === 'occupy') return { n: foes(s.occupy!.from).length ? Math.max(s.occupy!.min, Math.ceil(s.occupy!.max * 0.7)) : s.occupy!.max };
    if (s.phase === 'attack') {
      const opts = mine.flatMap((from) => foes(from).map((to) => ({ from, to, v: s.army[from] - s.army[to] })));
      const good = opts.filter((o) => o.v >= 3 || (o.v >= 1 && s.army[o.from] > 8));
      if (!good.length) return { t: 'end' };
      const { from, to } = pick(good.filter((o) => o.v === Math.max(...good.map((g) => g.v))), rng);
      return { t: 'attack', from, to, all: s.army[from] - s.army[to] >= 3 };
    }
    // Truppen aus dem Hinterland an die Front
    const back = mine.filter((l) => !foes(l).length && s.army[l] > 1).sort((a, b) => s.army[b] - s.army[a])[0];
    if (back !== undefined) {
      const to = connected(s, back).find((l) => foes(l).length);
      if (to !== undefined) return { t: 'move', from: back, to, n: s.army[back] - 1 };
    }
    return { t: 'end' };
  },
};
