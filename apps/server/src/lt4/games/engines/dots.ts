// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Käsekästchen: Striche ziehen, wer ein Kästchen schließt, bekommt es und ist noch einmal dran.
import { best, fail, GameEngine, index, log, LogEntry, pick, range } from '../types';

export interface DotsState {
  n: number;
  /** Striche: erst alle waagerechten Reihe für Reihe, dann alle senkrechten; -1 = frei, sonst Platz */
  edges: number[];
  boxes: number[];
  turn: number;
  last: number | null;
  score: number[];
  log: LogEntry[];
}
/** Die vier Striche um Kästchen b */
export const dotsAround = (n: number, b: number): number[] => {
  const [x, y] = [b % n, Math.floor(b / n)];
  const h = (n + 1) * n;
  return [b, b + n, h + y * (n + 1) + x, h + y * (n + 1) + x + 1];
};
const boxesOf = (n: number, e: number) => range(n * n).filter((b) => dotsAround(n, b).includes(e));
const drawn = (s: { n: number; edges: number[] }, b: number) => dotsAround(s.n, b).filter((e) => s.edges[e] >= 0).length;
const free = (s: DotsState) => range(s.edges.length).filter((e) => s.edges[e] < 0);

export const dots: GameEngine<DotsState> = {
  id: 'dots',
  min: 2,
  max: 6,
  local: 'open',
  bots: true,
  options: { size: [5, 4, 7] },
  setup(players, o) {
    const n = Number(o.size);
    return { n, edges: Array(2 * n * (n + 1)).fill(-1), boxes: Array(n * n).fill(-1), turn: 0, last: null, score: Array(players).fill(0), log: [] };
  },
  active: (s) => (free(s).length ? [s.turn] : []),
  move(s, seat, m) {
    const e = index(m?.e, s.edges.length);
    if (s.edges[e] >= 0) fail('This line is already drawn');
    s.edges[e] = seat;
    s.last = e;
    const closed = boxesOf(s.n, e).filter((b) => drawn(s, b) === 4);
    closed.forEach((b) => (s.boxes[b] = seat));
    s.score[seat] += closed.length;
    if (closed.length) log(s, seat, closed.length > 1 ? 'closes two boxes' : 'closes a box');
    else s.turn = (s.turn + 1) % s.score.length;
  },
  view: (s) => ({ n: s.n, edges: s.edges, boxes: s.boxes, turn: s.turn, last: s.last, score: s.score, log: s.log }),
  result(s) {
    if (free(s).length) return null;
    return { winners: Math.max(...s.score) === Math.min(...s.score) ? [] : best(s.score), scores: s.score, reason: 'Most boxes win' };
  },
  auto(s, _seat, rng) {
    const open = free(s);
    const near = (e: number) => boxesOf(s.n, e).map((b) => drawn(s, b));
    const take = open.filter((e) => near(e).includes(3));
    if (take.length) return { e: pick(take, rng) };
    const safe = open.filter((e) => near(e).every((k) => k < 2));
    if (safe.length) return { e: pick(safe, rng) };
    // Etwas verschenken: den Strich, nach dem die wenigsten Kästchen zu holen sind
    const cost = (e: number) => {
      const t = { n: s.n, edges: [...s.edges] };
      t.edges[e] = 0;
      let got = 0;
      for (let go = true; go; ) {
        go = false;
        for (const b of range(s.n * s.n)) {
          if (drawn(t, b) !== 3) continue;
          t.edges[dotsAround(s.n, b).find((x) => t.edges[x] < 0)!] = 0;
          got++;
          go = true;
        }
      }
      return got;
    };
    const rated = open.map((e) => ({ e, c: cost(e) }));
    const low = Math.min(...rated.map((r) => r.c));
    return { e: pick(rated.filter((r) => r.c === low), rng).e };
  },
};
