// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Paare finden": verdeckte Karten aufdecken und Paare sammeln.
import { best, fail, GameEngine, index, LogEntry, log, pick, range, shuffle } from '../types';

export interface PairsState {
  cards: number[]; // Motiv 0 … Paare-1
  owner: number[]; // -1 = liegt noch
  open: number[];
  turn: number;
  score: number[];
  moves: number;
  /** gesehene Karten (nur für Computer-Mitspieler) */
  seen: number[];
  log: LogEntry[];
}
const done = (s: PairsState) => s.owner.every((o) => o >= 0);

export const pairs: GameEngine<PairsState> = {
  id: 'pairs',
  min: 1,
  max: 8,
  local: 'open',
  bots: true,
  options: { pairs: [18, 12, 24, 32] },
  setup: (n, o, rng) => {
    const k = Number(o.pairs);
    return {
      cards: shuffle([...range(k), ...range(k)], rng), owner: Array(k * 2).fill(-1), open: [],
      turn: rng.int(n), score: Array(n).fill(0), moves: 0, seen: [], log: [],
    };
  },
  active: (s) => (done(s) ? [] : [s.turn]),
  move(s, seat, m, rng) {
    const i = index(m?.card, s.cards.length);
    if (s.open.length === 2) s.open = [];
    if (s.owner[i] >= 0 || s.open.includes(i)) fail('This card is already open');
    s.open.push(i);
    // Der Computer merkt sich nicht alles
    if (!s.seen.includes(i) && rng.int(10) < 6) s.seen.push(i);
    if (s.open.length < 2) return;
    s.moves++;
    const [a, b] = s.open;
    if (s.cards[a] === s.cards[b]) {
      s.owner[a] = s.owner[b] = seat;
      s.score[seat]++;
      s.open = [];
      log(s, seat, 'finds a pair');
    } else s.turn = (seat + 1) % s.score.length;
  },
  view: (s) => ({
    cards: s.cards.map((c, i) => (s.owner[i] >= 0 || s.open.includes(i) ? c : null)),
    owner: s.owner, open: s.open, turn: s.turn, score: s.score, moves: s.moves, log: s.log,
  }),
  result: (s) =>
    done(s)
      ? { winners: s.score.length > 1 && best(s.score).length === s.score.length ? [] : best(s.score), scores: s.score, reason: 'All pairs found' }
      : null,
  botDelay: (s) => (s.open.length === 2 ? 2200 : 1000),
  auto(s, _seat, rng) {
    const first = s.open.length === 1 ? s.open[0] : null;
    const known = s.seen.filter((i) => s.owner[i] < 0 && i !== first);
    if (first !== null) {
      const match = known.find((i) => s.cards[i] === s.cards[first]);
      if (match !== undefined) return { card: match };
    } else {
      const a = known.find((i) => known.some((j) => j !== i && s.cards[j] === s.cards[i]));
      if (a !== undefined) return { card: a };
    }
    const free = range(s.cards.length).filter((i) => s.owner[i] < 0 && i !== first);
    const fresh = free.filter((i) => !known.includes(i));
    return { card: pick(fresh.length ? fresh : free, rng) };
  },
};
