// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Lückenfüller": Der Browser rechnet vor (lib/arcade/gaps) und schickt seine Züge gebündelt.
import { GapsRun, gapPlace, newGapsRun } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface GapsState {
  seed: number;
  /** höchste Zahl gelegter Formen, 0 = bis nichts mehr passt */
  limit: number;
  seats: { run: GapsRun; done: boolean }[];
  log: LogEntry[];
}
const end = (s: GapsState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].run.score });
};
export const gaps: GameEngine<GapsState> = {
  id: 'gaps',
  min: 1,
  max: 8,
  bots: false,
  options: { limit: [0, 30, 60] },
  setup(n, o, rng) {
    const seed = rng.int(1_000_000_000);
    return { seed, limit: Number(o.limit), log: [], seats: range(n).map(() => ({ run: newGapsRun(seed), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const { run } = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > 100) fail();
    const skip = run.n - m.from;
    if (skip < 0) fail();
    const full = () => run.over || (s.limit > 0 && run.n >= s.limit);
    for (const x of m.q.slice(skip)) {
      if (!Array.isArray(x) || !x.every(Number.isInteger) || !gapPlace(run, s.seed, [x[0], x[1]])) fail();
      if (full()) break;
    }
    if (full()) end(s, seat);
  },
  view: (s) => ({ seed: s.seed, limit: s.limit, seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
